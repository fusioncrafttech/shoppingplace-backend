import { hashActivationToken, newActivationToken } from "../auth/auth.service";
import {
  AccountStatus,
  ApplicationStatus,
  ParentStatus,
  PayoutStatus,
  ProductStatus,
  RecoveryStatus,
  SellerType,
} from "../../domain/statuses";
import { accountLabel, labelOf } from "../../domain/labels";
import { HttpError, money } from "../../lib/http";
import { publicId, roundPaise, slugify } from "../../lib/ids";
import { prisma } from "../../lib/prisma";
import { toApplication } from "../applications/applications.service";
import { refreshPayoutEligibility, toPayoutLine, toRecovery } from "../ledger/ledger.service";
import { completeReturn, getParent, markShipped, refundChild, setChildStatus } from "../orders/fulfillment.service";
import { orderInclude, toParentOrder } from "../orders/order.serializer";
import { toManagedProduct } from "../products/managed.serializer";

function toAgentAccount(agent: {
  id: string;
  businessName: string;
  contact: string;
  mobile: string;
  email: string;
  city: string;
  state: string;
  status: string;
  gstin: string | null;
  rateOverride: { toNumber(): number } | number | null;
  payoutMode: string;
  payoutDetail: string;
  bankName: string | null;
  ifsc: string | null;
  categories: { category: string }[];
}) {
  return {
    id: agent.id,
    businessName: agent.businessName,
    contact: agent.contact,
    mobile: agent.mobile,
    email: agent.email,
    city: agent.city,
    state: agent.state,
    status: labelOf(accountLabel, agent.status),
    gstin: agent.gstin ?? undefined,
    rateOverride: agent.rateOverride == null ? undefined : money(agent.rateOverride),
    payout: {
      mode: agent.payoutMode === "UPI" ? "UPI" : "Bank",
      detail: agent.payoutDetail,
      bankName: agent.bankName ?? undefined,
      ifsc: agent.ifsc ?? undefined,
    },
    categories: agent.categories.map((item) => item.category),
  };
}

export async function adminOverview(from: string, to: string) {
  await refreshPayoutEligibility();
  const [orders, payouts, recoveries, agents] = await Promise.all([
    prisma.parentOrder.findMany({ include: orderInclude, orderBy: { placedAt: "desc" } }),
    prisma.payout.findMany({ include: { agent: true } }),
    prisma.recovery.findMany(),
    prisma.agent.findMany(),
  ]);

  const inRange = (iso: string) => {
    const day = iso.slice(0, 10);
    return day >= from && day <= to;
  };

  const ranged = orders.filter((order) => inRange(order.placedAt.toISOString()));
  const counted = ranged.filter((order) =>
    order.status === ParentStatus.PAID || order.status === ParentStatus.PARTIALLY_REFUNDED || order.status === ParentStatus.REFUNDED,
  );

  let gmv = 0;
  let refundedBases = 0;
  let directRevenue = 0;
  counted.forEach((order) => {
    order.children.forEach((child) => {
      child.lines.forEach((line) => {
        gmv += money(line.base);
        refundedBases += money(line.refundedBase);
        if (child.sellerType === SellerType.PLATFORM) directRevenue += money(line.base) - money(line.refundedBase);
      });
      if (child.sellerType === SellerType.PLATFORM && child.status !== "CANCELLED" && child.status !== "RETURNED") {
        directRevenue += money(child.shippingShare);
      }
    });
  });

  const rangedPayouts = payouts.filter((line) => inRange(line.captureDate.toISOString()));
  const openRecovery = recoveries
    .filter((item) => item.status === RecoveryStatus.OPEN)
    .reduce((total, item) => total + money(item.amount), 0);

  return {
    figures: {
      gmv: roundPaise(gmv),
      netGmv: roundPaise(gmv - refundedBases),
      directRevenue: roundPaise(directRevenue),
      commissionEarned: roundPaise(
        rangedPayouts.filter((line) => line.status !== PayoutStatus.VOID).reduce((total, line) => total + money(line.commission), 0),
      ),
      payoutLiability: roundPaise(
        payouts
          .filter((line) => line.status === PayoutStatus.ON_HOLD || line.status === PayoutStatus.BLOCKED || line.status === PayoutStatus.ELIGIBLE)
          .reduce((total, line) => total + money(line.net), 0) - openRecovery,
      ),
      paidOut: roundPaise(payouts.filter((line) => line.status === PayoutStatus.SETTLED).reduce((total, line) => total + money(line.net), 0)),
      orders: counted.length,
      activeAgents: agents.filter((agent) => agent.status === AccountStatus.ACTIVE).length,
    },
    orders: ranged.map(toParentOrder),
  };
}

export async function listApplications(status?: string) {
  const rows = await prisma.agentApplication.findMany({
    where: status ? { status } : undefined,
    include: { categories: true },
    orderBy: { submittedAt: "desc" },
  });
  return rows.map(toApplication);
}

export async function decideApplication(id: string, decision: "accept" | "request" | "reject", reason?: string) {
  const application = await prisma.agentApplication.findUnique({ where: { id }, include: { categories: true } });
  if (!application) throw new HttpError(404, "Application not found.", "NOT_FOUND");
  if (application.status !== ApplicationStatus.SUBMITTED && application.status !== ApplicationStatus.INFORMATION_REQUESTED) {
    throw new HttpError(409, "This application already has a decision.", "ALREADY_DECIDED");
  }
  if ((decision === "request" || decision === "reject") && !reason?.trim()) {
    throw new HttpError(400, "A reason is required to reject or request information.", "REASON_REQUIRED");
  }

  if (decision !== "accept") {
    const updated = await prisma.agentApplication.update({
      where: { id },
      data: {
        status: decision === "reject" ? ApplicationStatus.REJECTED : ApplicationStatus.INFORMATION_REQUESTED,
        reason: reason!.trim(),
      },
      include: { categories: true },
    });
    return { application: toApplication(updated) };
  }

  const token = newActivationToken();
  let agentId = publicId("AGT", 3);
  while (await prisma.agent.findUnique({ where: { id: agentId } })) agentId = publicId("AGT", 3);

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.agentApplication.update({
      where: { id },
      data: { status: ApplicationStatus.ACCEPTED_PENDING_ACTIVATION, reason: null },
      include: { categories: true },
    });
    const agent = await tx.agent.create({
      data: {
        id: agentId,
        applicationId: application.id,
        businessName: application.businessName,
        contact: application.contact,
        mobile: application.mobile,
        email: application.email,
        city: application.city,
        state: application.state,
        gstin: application.gstin,
        status: AccountStatus.PENDING_ACTIVATION,
        payoutDetail: "Not on file yet",
        categories: { create: application.categories.map((item) => ({ category: item.category })) },
        activation: {
          create: {
            tokenHash: hashActivationToken(token),
            expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
          },
        },
      },
      include: { categories: true },
    });
    return { application: toApplication(updated), agent: toAgentAccount(agent), setupToken: token, expiresInHours: 72 };
  });

  return result;
}

export async function listAgents() {
  const agents = await prisma.agent.findMany({ include: { categories: true }, orderBy: { createdAt: "desc" } });
  return agents.map(toAgentAccount);
}

export async function setAgentStatus(id: string, status: "ACTIVE" | "SUSPENDED") {
  const agent = await prisma.agent.findUnique({ where: { id } });
  if (!agent) throw new HttpError(404, "Agent not found.", "NOT_FOUND");
  if (agent.status === AccountStatus.PENDING_ACTIVATION) {
    throw new HttpError(409, "Activate the account before changing this status.", "PENDING_ACTIVATION");
  }
  await prisma.$transaction(async (tx) => {
    await tx.agent.update({ where: { id }, data: { status } });
    if (status === AccountStatus.SUSPENDED) {
      await tx.product.updateMany({ where: { agentId: id, listed: true }, data: { listed: false } });
    } else {
      await tx.product.updateMany({
        where: { agentId: id, status: { in: [ProductStatus.LIVE, ProductStatus.REVISION_PENDING] } },
        data: { listed: true },
      });
    }
  });
  const updated = await prisma.agent.findUniqueOrThrow({ where: { id }, include: { categories: true } });
  return toAgentAccount(updated);
}

export async function setRateOverride(id: string, rateOverride: number | null) {
  const agent = await prisma.agent.findUnique({ where: { id } });
  if (!agent) throw new HttpError(404, "Agent not found.", "NOT_FOUND");
  const updated = await prisma.agent.update({
    where: { id },
    data: { rateOverride },
    include: { categories: true },
  });
  return toAgentAccount(updated);
}

export async function resendSetupLink(id: string) {
  const agent = await prisma.agent.findUnique({ where: { id }, include: { activation: true } });
  if (!agent) throw new HttpError(404, "Agent not found.", "NOT_FOUND");
  if (agent.status !== AccountStatus.PENDING_ACTIVATION) {
    throw new HttpError(409, "A setup link is only for an account waiting on activation.", "NOT_PENDING");
  }
  const token = newActivationToken();
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
  if (agent.activation) {
    await prisma.activationToken.update({
      where: { id: agent.activation.id },
      data: { tokenHash: hashActivationToken(token), expiresAt, usedAt: null },
    });
  } else {
    await prisma.activationToken.create({
      data: { agentId: agent.id, tokenHash: hashActivationToken(token), expiresAt },
    });
  }
  return { agentId: agent.id, email: agent.email, setupToken: token, expiresInHours: 72 };
}

export async function listManagedProducts(owner?: "platform" | "agent") {
  const products = await prisma.product.findMany({
    where: owner === "platform" ? { sellerType: SellerType.PLATFORM } : owner === "agent" ? { sellerType: SellerType.AGENT } : undefined,
    include: { category: true, agent: true, revision: true },
    orderBy: { createdAt: "desc" },
  });
  return products.map(toManagedProduct);
}

export async function agentQueue() {
  const products = await prisma.product.findMany({
    where: {
      sellerType: SellerType.AGENT,
      status: { in: [ProductStatus.PENDING_APPROVAL, ProductStatus.REVISION_PENDING] },
    },
    include: { category: true, agent: true, revision: true },
    orderBy: { submittedAt: "desc" },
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

export async function createPlatformProduct(input: {
  name: string;
  price: number;
  stock: number;
  category: string;
  brand: string;
  description: string;
  publish: boolean;
}) {
  const category = await prisma.category.findUnique({ where: { name: input.category } });
  if (!category) throw new HttpError(400, "Choose a store category.", "INVALID_CATEGORY");
  let id = publicId("PRD", 3);
  while (await prisma.product.findUnique({ where: { id } })) id = publicId("PRD", 3);
  const product = await prisma.product.create({
    data: {
      id,
      slug: await uniqueSlug(input.name),
      name: input.name.trim(),
      price: input.price,
      stock: input.stock,
      brand: input.brand.trim() || "ShoppingPlace",
      categoryId: category.id,
      sellerType: SellerType.PLATFORM,
      description: input.description.trim(),
      status: input.publish ? ProductStatus.LIVE : ProductStatus.DRAFT,
      listed: input.publish,
      createdAt: new Date(),
    },
    include: { category: true, agent: true, revision: true },
  });
  return toManagedProduct(product);
}

export async function decideProduct(id: string, approve: boolean, reason?: string) {
  const product = await prisma.product.findUnique({
    where: { id },
    include: { category: true, agent: true, revision: true },
  });
  if (!product) throw new HttpError(404, "Product not found.", "NOT_FOUND");
  if (product.status !== ProductStatus.PENDING_APPROVAL && product.status !== ProductStatus.REVISION_PENDING) {
    throw new HttpError(409, "This product is not waiting for review.", "NOT_IN_QUEUE");
  }
  if (!approve && !reason?.trim()) throw new HttpError(400, "Rejection needs a reason.", "REASON_REQUIRED");

  if (approve && product.revision) {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: {
          name: product.revision!.name,
          price: product.revision!.price,
          status: ProductStatus.LIVE,
          listed: true,
          reason: null,
        },
      });
      await tx.productRevision.delete({ where: { productId: id } });
      return tx.product.findUniqueOrThrow({ where: { id }, include: { category: true, agent: true, revision: true } });
    });
    return toManagedProduct(updated);
  }

  if (approve) {
    const updated = await prisma.product.update({
      where: { id },
      data: { status: ProductStatus.LIVE, listed: true, reason: null },
      include: { category: true, agent: true, revision: true },
    });
    return toManagedProduct(updated);
  }

  if (product.revision) {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: { status: ProductStatus.LIVE, listed: true, reason: reason!.trim() },
      });
      await tx.productRevision.delete({ where: { productId: id } });
      return tx.product.findUniqueOrThrow({ where: { id }, include: { category: true, agent: true, revision: true } });
    });
    return toManagedProduct(updated);
  }

  const updated = await prisma.product.update({
    where: { id },
    data: { status: ProductStatus.REJECTED, listed: false, reason: reason!.trim() },
    include: { category: true, agent: true, revision: true },
  });
  return toManagedProduct(updated);
}

export async function unpublishProduct(id: string) {
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) throw new HttpError(404, "Product not found.", "NOT_FOUND");
  const updated = await prisma.product.update({
    where: { id },
    data: { status: ProductStatus.UNPUBLISHED, listed: false },
    include: { category: true, agent: true, revision: true },
  });
  return toManagedProduct(updated);
}

export async function listReviews() {
  const reviews = await prisma.review.findMany({
    include: { product: true },
    orderBy: { date: "desc" },
  });
  return reviews.map((review) => ({
    id: review.id,
    product: review.product.name,
    author: review.author,
    rating: review.rating,
    title: review.title,
    text: review.text,
    date: review.date.toISOString().slice(0, 10),
    hidden: review.hidden,
  }));
}

export async function setReviewHidden(id: string, hidden: boolean) {
  const review = await prisma.review.update({ where: { id }, data: { hidden } });
  const visible = await prisma.review.findMany({ where: { productId: review.productId, hidden: false } });
  const rating = visible.length === 0 ? 0 : visible.reduce((total, item) => total + item.rating, 0) / visible.length;
  await prisma.product.update({
    where: { id: review.productId },
    data: { rating, reviewCount: visible.length },
  });
  return { id: review.id, hidden: review.hidden };
}

export async function listOrders(query?: string) {
  const orders = await prisma.parentOrder.findMany({ include: orderInclude, orderBy: { placedAt: "desc" } });
  const needle = query?.trim().toLowerCase() ?? "";
  const visible = needle
    ? orders.filter((order) =>
        [order.id, order.customerName, order.paymentId ?? "", ...order.children.map((child) => child.seller)]
          .join(" ")
          .toLowerCase()
          .includes(needle),
      )
    : orders;
  return visible.map(toParentOrder);
}

export async function adminLedger(status?: string) {
  await refreshPayoutEligibility();
  const [lines, recoveries] = await Promise.all([
    prisma.payout.findMany({
      where: status && status !== "ALL" ? { status } : undefined,
      include: { agent: true },
      orderBy: { captureDate: "desc" },
    }),
    prisma.recovery.findMany({ include: { agent: true } }),
  ]);
  return { lines: lines.map(toPayoutLine), recoveries: recoveries.map(toRecovery) };
}

export async function settlePayouts(input: {
  payoutIds: string[];
  date: string;
  amount: number;
  mode: string;
  utr: string;
  note?: string;
}) {
  await refreshPayoutEligibility();
  const lines = await prisma.payout.findMany({
    where: { id: { in: input.payoutIds } },
    include: { agent: true },
  });
  if (lines.length === 0 || lines.length !== input.payoutIds.length) {
    throw new HttpError(400, "Select eligible lines for one agent.", "INVALID_SELECTION");
  }
  const agentId = lines[0]?.agentId;
  if (!agentId || lines.some((line) => line.agentId !== agentId || line.status !== PayoutStatus.ELIGIBLE)) {
    throw new HttpError(400, "Select eligible lines for one agent.", "INVALID_SELECTION");
  }
  const agent = lines[0]!.agent;
  if (!agent.gstin) throw new HttpError(400, "A GSTIN is required on the agent profile before a payout can be marked settled.", "GSTIN_REQUIRED");

  const recoveries = await prisma.recovery.findMany({ where: { agentId, status: RecoveryStatus.OPEN } });
  const selectedNet = roundPaise(lines.reduce((total, line) => total + money(line.net), 0));
  const recoverySum = roundPaise(recoveries.reduce((total, item) => total + money(item.amount), 0));
  const due = Math.max(0, roundPaise(selectedNet - recoverySum));
  if (!input.amount || input.amount <= 0 || input.amount - due > 0.001) {
    throw new HttpError(400, "Amount has to be greater than zero and no more than the amount due.", "AMOUNT_INVALID");
  }
  if (Math.abs(input.amount - due) > 0.05) {
    throw new HttpError(400, "Enter the full amount due, or leave a line unchecked so the rest stays Eligible.", "AMOUNT_MISMATCH");
  }

  await prisma.$transaction(async (tx) => {
    await tx.payout.updateMany({
      where: { id: { in: input.payoutIds } },
      data: {
        status: PayoutStatus.SETTLED,
        payoutDate: new Date(input.date),
        mode: input.mode,
        utr: input.utr.trim(),
        note: input.note?.trim() || `Transfer ${input.amount} after recovery of ${recoverySum}.`,
      },
    });
    await tx.recovery.updateMany({
      where: { agentId, status: RecoveryStatus.OPEN },
      data: { status: RecoveryStatus.CLEARED },
    });
  });

  return adminLedger("ELIGIBLE");
}

export async function noteSettlement(orderId: string, date: string, reference: string) {
  const order = await prisma.parentOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new HttpError(404, "Order not found.", "NOT_FOUND");
  await prisma.parentOrder.update({
    where: { id: orderId },
    data: { settlementDate: new Date(date), settlementReference: reference.trim() },
  });
  return getParent(orderId);
}

export async function saveSettings(input: {
  brandName: string;
  commissionPercent: number;
  holdDays: number;
  priceThresholdPercent: number;
  coolingPeriodDays: number;
  showOutOfStock: boolean;
  banners: Array<{ id: string; eyebrow: string; title: string; text: string; cta?: string; href?: string; image?: string; imageAlt?: string }>;
  featuredSlugs: string[];
  collections?: Array<{ id: string; eyebrow: string; title: string; slugs: string[] }>;
}) {
  if (![5, 6, 7].includes(input.holdDays)) throw new HttpError(400, "Hold length must be 5, 6, or 7 days.", "INVALID_HOLD");
  const collectionSlugs = (input.collections ?? []).flatMap((collection) => collection.slugs);
  const products = await prisma.product.findMany({
    where: { slug: { in: [...new Set([...input.featuredSlugs, ...collectionSlugs])] } },
  });
  await prisma.$transaction(async (tx) => {
    await tx.storeSettings.update({
      where: { id: "default" },
      data: {
        brandName: input.brandName.trim(),
        commissionPercent: input.commissionPercent,
        holdDays: input.holdDays,
        priceThresholdPercent: input.priceThresholdPercent,
        coolingPeriodDays: input.coolingPeriodDays,
        showOutOfStock: input.showOutOfStock,
      },
    });
    for (const banner of input.banners) {
      await tx.banner.update({
        where: { id: banner.id },
        data: { eyebrow: banner.eyebrow, title: banner.title, text: banner.text },
      });
    }
    await tx.featuredProduct.deleteMany({ where: { settingsId: "default" } });
    const ordered = input.featuredSlugs
      .map((slug) => products.find((product) => product.slug === slug))
      .filter((product): product is NonNullable<typeof product> => Boolean(product));
    await tx.featuredProduct.createMany({
      data: ordered.map((product, position) => ({ settingsId: "default", productId: product.id, position })),
    });
    for (const collection of input.collections ?? []) {
      const existing = await tx.collection.findFirst({ where: { id: collection.id, settingsId: "default" } });
      if (!existing) continue;
      await tx.collection.update({
        where: { id: collection.id },
        data: { eyebrow: collection.eyebrow.trim(), title: collection.title.trim() },
      });
      await tx.collectionItem.deleteMany({ where: { collectionId: collection.id } });
      const items = collection.slugs
        .map((slug) => products.find((product) => product.slug === slug))
        .filter((product): product is NonNullable<typeof product> => Boolean(product));
      if (items.length > 0) {
        await tx.collectionItem.createMany({
          data: items.map((product, position) => ({ collectionId: collection.id, productId: product.id, position })),
        });
      }
    }
  });
  const { storeHome } = await import("../store/store.service");
  return storeHome();
}

export { refundChild, markShipped, setChildStatus, completeReturn, listOrders as searchOrders };
