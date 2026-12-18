import { AccountStatus, ChildStatus, PayoutStatus, ProductStatus, RecoveryStatus, Role } from "../../domain/statuses";
import { HttpError, money } from "../../lib/http";
import { publicId, roundPaise, slugify } from "../../lib/ids";
import { prisma } from "../../lib/prisma";
import { refreshPayoutEligibility, toPayoutLine, toRecovery } from "../ledger/ledger.service";
import { orderInclude, toChildOrder, toPackingSlip } from "../orders/order.serializer";
import { toManagedProduct } from "../products/managed.serializer";

async function agentFor(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { agent: true } });
  if (!user || user.role !== Role.AGENT || !user.agent) throw new HttpError(403, "This action is for agents.", "FORBIDDEN");
  if (user.agent.status !== AccountStatus.ACTIVE) {
    throw new HttpError(403, "This agent account cannot use the console.", "ACCOUNT_INACTIVE");
  }
  return user.agent;
}

export async function agentOverview(userId: string) {
  const agent = await agentFor(userId);
  await refreshPayoutEligibility();
  const [lines, recoveries, products] = await Promise.all([
    prisma.payout.findMany({ where: { agentId: agent.id } }),
    prisma.recovery.findMany({ where: { agentId: agent.id, status: RecoveryStatus.OPEN } }),
    prisma.product.findMany({ where: { agentId: agent.id } }),
  ]);
  const active = lines.filter((line) => line.status !== PayoutStatus.VOID);
  const due = lines
    .filter((line) => line.status === PayoutStatus.ON_HOLD || line.status === PayoutStatus.BLOCKED || line.status === PayoutStatus.ELIGIBLE)
    .reduce((total, line) => total + money(line.net), 0);
  const earliestHold = lines
    .filter((line) => line.status === PayoutStatus.ON_HOLD)
    .map((line) => line.holdUntil.toISOString().slice(0, 10))
    .sort()[0] ?? null;

  return {
    grossSales: roundPaise(active.reduce((total, line) => total + money(line.base), 0)),
    commissionDeducted: roundPaise(active.reduce((total, line) => total + money(line.commission), 0)),
    netStillDue: roundPaise(due),
    paidOut: roundPaise(lines.filter((line) => line.status === PayoutStatus.SETTLED).reduce((total, line) => total + money(line.net), 0)),
    openRecovery: roundPaise(recoveries.reduce((total, item) => total + money(item.amount), 0)),
    eligibleCount: lines.filter((line) => line.status === PayoutStatus.ELIGIBLE).length,
    earliestHold,
    products: {
      pending: products.filter((item) => item.status === ProductStatus.PENDING_APPROVAL).length,
      live: products.filter((item) => item.status === ProductStatus.LIVE).length,
      rejected: products.filter((item) => item.status === ProductStatus.REJECTED).length,
      revision: products.filter((item) => item.status === ProductStatus.REVISION_PENDING).length,
    },
  };
}

export async function listAgentProducts(userId: string) {
  const agent = await agentFor(userId);
  const products = await prisma.product.findMany({
    where: { agentId: agent.id },
    include: { category: true, agent: true, revision: true },
    orderBy: { createdAt: "desc" },
  });
  return products.map(toManagedProduct);
}

async function uniqueSlug(name: string) {
  const base = slugify(name);
  let slug = base;
  let n = 2;
  while (await prisma.product.findUnique({ where: { slug } })) {
    slug = `${base}-${n}`;
    n += 1;
  }
  return slug;
}

export async function createAgentProduct(
  userId: string,
  input: { name: string; price: number; stock: number; category: string; brand: string; description: string; submit: boolean },
) {
  const agent = await agentFor(userId);
  const category = await prisma.category.findUnique({ where: { name: input.category } });
  if (!category) throw new HttpError(400, "Choose a store category.", "INVALID_CATEGORY");
  const allowed = await prisma.agentCategory.findMany({ where: { agentId: agent.id } });
  if (!allowed.some((item) => item.category === input.category)) {
    throw new HttpError(403, "This category is not on the agent account.", "CATEGORY_LOCKED");
  }

  let id = publicId("PRD", 3);
  while (await prisma.product.findUnique({ where: { id } })) id = publicId("PRD", 3);

  const product = await prisma.product.create({
    data: {
      id,
      slug: await uniqueSlug(input.name),
      name: input.name.trim(),
      price: input.price,
      stock: input.stock,
      brand: input.brand.trim(),
      categoryId: category.id,
      sellerType: "AGENT",
      agentId: agent.id,
      description: input.description.trim(),
      status: input.submit ? ProductStatus.PENDING_APPROVAL : ProductStatus.DRAFT,
      listed: false,
      createdAt: new Date(),
      submittedAt: input.submit ? new Date() : null,
    },
    include: { category: true, agent: true, revision: true },
  });
  return toManagedProduct(product);
}

export async function submitAgentProduct(userId: string, productId: string) {
  const agent = await agentFor(userId);
  const product = await prisma.product.findFirst({
    where: { id: productId, agentId: agent.id },
    include: { category: true, agent: true, revision: true },
  });
  if (!product) throw new HttpError(404, "Product not found.", "NOT_FOUND");
  if (product.status !== ProductStatus.DRAFT && product.status !== ProductStatus.REJECTED) {
    throw new HttpError(409, "Only a draft or rejected product can be submitted.", "NOT_SUBMITTABLE");
  }
  const updated = await prisma.product.update({
    where: { id: product.id },
    data: { status: ProductStatus.PENDING_APPROVAL, reason: null, submittedAt: new Date(), listed: false },
    include: { category: true, agent: true, revision: true },
  });
  return toManagedProduct(updated);
}

export async function updateAgentListing(
  userId: string,
  productId: string,
  input: { stock?: number; price?: number; name?: string },
) {
  const agent = await agentFor(userId);
  const settings = await prisma.storeSettings.findUnique({ where: { id: "default" } });
  const threshold = settings ? money(settings.priceThresholdPercent) : 15;
  const product = await prisma.product.findFirst({
    where: { id: productId, agentId: agent.id },
    include: { category: true, agent: true, revision: true },
  });
  if (!product) throw new HttpError(404, "Product not found.", "NOT_FOUND");
  if (product.status !== ProductStatus.LIVE && product.status !== ProductStatus.REVISION_PENDING) {
    throw new HttpError(409, "Only a live listing can be updated this way.", "NOT_LIVE");
  }

  const nextStock = input.stock ?? product.stock;
  const nextPrice = input.price ?? money(product.price);
  const nextName = input.name?.trim() || product.name;
  const currentPrice = money(product.price);
  const change = currentPrice === 0 ? 100 : (Math.abs(nextPrice - currentPrice) / currentPrice) * 100;
  const material = nextName !== product.name || change > threshold;

  if (!material) {
    const updated = await prisma.product.update({
      where: { id: product.id },
      data: { stock: nextStock, price: nextPrice },
      include: { category: true, agent: true, revision: true },
    });
    return toManagedProduct(updated);
  }

  const summary =
    nextName !== product.name
      ? "Title change. Shoppers still see the approved title."
      : `Price move from ${currentPrice} to ${nextPrice} is above the ${threshold}% threshold.`;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.product.update({ where: { id: product.id }, data: { stock: nextStock, status: ProductStatus.REVISION_PENDING } });
    await tx.productRevision.upsert({
      where: { productId: product.id },
      create: { productId: product.id, name: nextName, summary, price: nextPrice },
      update: { name: nextName, summary, price: nextPrice },
    });
    return tx.product.findUniqueOrThrow({
      where: { id: product.id },
      include: { category: true, agent: true, revision: true },
    });
  });
  return toManagedProduct(updated);
}

export async function listAgentOrders(userId: string) {
  const agent = await agentFor(userId);
  const children = await prisma.childOrder.findMany({
    where: { agentId: agent.id },
    include: { lines: true, payout: true },
    orderBy: { parent: { placedAt: "desc" } },
  });
  return children.map(toChildOrder);
}

export async function packingSlip(userId: string, childId: string) {
  const agent = await agentFor(userId);
  const child = await prisma.childOrder.findFirst({
    where: { id: childId, agentId: agent.id },
    include: { lines: true, payout: true },
  });
  if (!child) throw new HttpError(404, "Order not found.", "NOT_FOUND");
  return toPackingSlip(child);
}

async function ownedChild(userId: string, childId: string) {
  const agent = await agentFor(userId);
  const child = await prisma.childOrder.findFirst({
    where: { id: childId, agentId: agent.id },
    include: orderInclude.children.include,
  });
  if (!child) throw new HttpError(404, "Order not found.", "NOT_FOUND");
  return child;
}

export async function markPacked(userId: string, childId: string) {
  const child = await ownedChild(userId, childId);
  if (child.status !== ChildStatus.CONFIRMED) throw new HttpError(409, "Only a confirmed order can be packed.", "BAD_STATUS");
  const updated = await prisma.childOrder.update({
    where: { id: child.id },
    data: { status: ChildStatus.PACKED },
    include: { lines: true, payout: true },
  });
  return toChildOrder(updated);
}

export async function saveShipment(
  userId: string,
  childId: string,
  input: { courier: string; tracking: string; dispatchDate: string },
) {
  const child = await ownedChild(userId, childId);
  if (child.status !== ChildStatus.PACKED && child.status !== ChildStatus.SHIPPED && child.status !== ChildStatus.DELIVERED) {
    throw new HttpError(409, "Pack the order before recording a shipment.", "BAD_STATUS");
  }
  const updated = await prisma.childOrder.update({
    where: { id: child.id },
    data: {
      status: ChildStatus.SHIPPED,
      courier: input.courier.trim(),
      tracking: input.tracking.trim(),
      dispatchDate: new Date(input.dispatchDate),
    },
    include: { lines: true, payout: true },
  });
  return toChildOrder(updated);
}

export async function cancelAgentOrder(userId: string, childId: string) {
  const child = await ownedChild(userId, childId);
  if (child.status !== ChildStatus.CONFIRMED && child.status !== ChildStatus.PACKED) {
    throw new HttpError(409, "Cancel is available only before shipment.", "BAD_STATUS");
  }
  const { refundChild } = await import("../orders/fulfillment.service");
  return refundChild(child.id);
}

export async function agentLedger(userId: string) {
  const agent = await agentFor(userId);
  await refreshPayoutEligibility();
  const [lines, recoveries] = await Promise.all([
    prisma.payout.findMany({ where: { agentId: agent.id }, include: { agent: true }, orderBy: { captureDate: "desc" } }),
    prisma.recovery.findMany({ where: { agentId: agent.id }, include: { agent: true }, orderBy: { id: "desc" } }),
  ]);
  return { lines: lines.map(toPayoutLine), recoveries: recoveries.map(toRecovery) };
}

export async function getAgentProfile(userId: string) {
  const agent = await agentFor(userId);
  const settings = await prisma.storeSettings.findUnique({ where: { id: "default" } });
  return {
    id: agent.id,
    businessName: agent.businessName,
    contact: agent.contact,
    mobile: agent.mobile,
    email: agent.email,
    city: agent.city,
    state: agent.state,
    gstin: agent.gstin ?? "",
    status: agent.status,
    rate: agent.rateOverride == null ? money(settings?.commissionPercent ?? 12) : money(agent.rateOverride),
    payoutMode: agent.payoutMode,
    accountName: agent.accountName ?? "",
    accountNumber: agent.accountNumber ?? "",
    bankName: agent.bankName ?? "",
    ifsc: agent.ifsc ?? "",
    upiId: agent.upiId ?? "",
  };
}

export async function updateAgentProfile(
  userId: string,
  input: {
    contact: string;
    mobile: string;
    email: string;
    gstin?: string;
    payout:
      | { mode: "BANK"; accountName: string; accountNumber: string; ifsc: string; bankName: string }
      | { mode: "UPI"; upiId: string };
  },
) {
  const agent = await agentFor(userId);
  const payout =
    input.payout.mode === "BANK"
      ? {
          payoutMode: "BANK",
          accountName: input.payout.accountName.trim(),
          accountNumber: input.payout.accountNumber.trim(),
          ifsc: input.payout.ifsc.trim().toUpperCase(),
          bankName: input.payout.bankName.trim(),
          upiId: null,
          payoutDetail: `XXXX ${input.payout.accountNumber.replace(/\s/g, "").slice(-4)} · ${input.payout.accountName.trim()}`,
        }
      : {
          payoutMode: "UPI",
          accountName: null,
          accountNumber: null,
          ifsc: null,
          bankName: null,
          upiId: input.payout.upiId.trim(),
          payoutDetail: input.payout.upiId.trim(),
        };

  await prisma.agent.update({
    where: { id: agent.id },
    data: {
      contact: input.contact.trim(),
      mobile: input.mobile.trim(),
      email: input.email.toLowerCase(),
      gstin: input.gstin?.trim() || null,
      ...payout,
    },
  });
  return getAgentProfile(userId);
}
