import { priceCart, type CartInput, type PromoRule } from "../../domain/pricing";
import {
  AccountStatus,
  CaptureState,
  ChildStatus,
  ParentStatus,
  PayoutStatus,
  PromoKind,
  Role,
  SellerType,
} from "../../domain/statuses";
import { HttpError, money } from "../../lib/http";
import { addDays, publicId, roundPaise } from "../../lib/ids";
import { prisma } from "../../lib/prisma";
import { orderInclude, toParentOrder } from "../orders/order.serializer";

type CheckoutItem = { slug: string; qty: number };

type AddressInput = {
  addressId?: string;
  name?: string;
  phone?: string;
  lines?: string;
  email?: string;
};

async function loadPromo(code?: string) {
  const normalized = code?.trim().toUpperCase() ?? "";
  if (!normalized) return { promo: null as PromoRule | null, unknownCode: false, code: undefined as string | undefined };
  const row = await prisma.promoCode.findUnique({ where: { code: normalized } });
  if (!row || !row.active) return { promo: null, unknownCode: true, code: normalized };
  if (row.kind !== PromoKind.PLATFORM_FLAT && row.kind !== PromoKind.AGENT_PERCENT) {
    throw new HttpError(500, "Promo is misconfigured.", "PROMO_CONFIG");
  }
  return {
    promo: {
      code: row.code,
      kind: row.kind,
      flatAmount: row.flatAmount == null ? null : money(row.flatAmount),
      percent: row.percent == null ? null : money(row.percent),
      minMerchandise: row.minMerchandise == null ? null : money(row.minMerchandise),
      agentName: row.agentName,
      label: row.label,
    } satisfies PromoRule,
    unknownCode: false,
    code: row.code,
  };
}

async function resolveCart(items: CheckoutItem[]) {
  const settings = await prisma.storeSettings.findUnique({ where: { id: "default" } });
  const brandName = settings?.brandName ?? "ShoppingPlace";
  const slugs = items.map((item) => item.slug);
  const products = await prisma.product.findMany({
    where: { slug: { in: slugs } },
    include: { agent: true },
  });

  const cart: Array<CartInput & { productId: string; slug: string; agentId: string | null }> = [];
  for (const item of items) {
    const product = products.find((row) => row.slug === item.slug);
    if (!product || !product.listed) throw new HttpError(409, `${item.slug} is not available.`, "UNAVAILABLE");
    if (product.sellerType === SellerType.AGENT && product.agent?.status !== AccountStatus.ACTIVE) {
      throw new HttpError(409, `${product.name} is not available.`, "UNAVAILABLE");
    }
    if (product.stock < item.qty) throw new HttpError(409, `${product.name} does not have enough stock.`, "OUT_OF_STOCK");
    cart.push({
      productId: product.id,
      slug: product.slug,
      agentId: product.agentId,
      name: product.name,
      seller: product.sellerType === SellerType.AGENT ? product.agent?.businessName ?? "Agent" : brandName,
      sellerType: product.sellerType === SellerType.AGENT ? "agent" : "platform",
      qty: item.qty,
      unit: money(product.price),
    });
  }
  return { cart, settings, brandName };
}

async function resolveShipTo(userId: string | undefined, input: AddressInput) {
  if (userId && input.addressId) {
    const user = await prisma.user.findUnique({ where: { id: userId }, include: { customer: true } });
    if (!user?.customer) throw new HttpError(403, "Sign in as a customer to use a saved address.", "FORBIDDEN");
    const address = await prisma.address.findFirst({ where: { id: input.addressId, customerId: user.customer.id } });
    if (!address) throw new HttpError(404, "Address not found.", "NOT_FOUND");
    return {
      customerId: user.customer.id,
      name: address.name,
      phone: address.phone,
      email: user.email,
      lines: address.lines,
    };
  }

  if (!input.name?.trim() || !input.phone?.trim() || !input.lines?.trim() || !input.email?.trim()) {
    throw new HttpError(400, "Choose a delivery address before paying.", "ADDRESS_REQUIRED");
  }

  let customerId: string | null = null;
  if (userId) {
    const user = await prisma.user.findUnique({ where: { id: userId }, include: { customer: true } });
    if (user?.role === Role.CUSTOMER) customerId = user.customer?.id ?? null;
  }

  return {
    customerId,
    name: input.name.trim(),
    phone: input.phone.trim(),
    email: input.email.trim().toLowerCase(),
    lines: input.lines.trim(),
  };
}

function allocateShipping(shipping: number, weights: number[]) {
  if (shipping <= 0 || weights.length === 0) return weights.map(() => 0);
  const paise = Math.round(shipping * 100);
  const sum = weights.reduce((total, weight) => total + weight, 0);
  if (sum <= 0) return weights.map(() => 0);
  const raw = weights.map((weight) => (paise * weight) / sum);
  const floors = raw.map((value) => Math.floor(value));
  let left = paise - floors.reduce((total, value) => total + value, 0);
  const order = raw
    .map((value, index) => ({ index, frac: value - Math.floor(value) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);
  const shares = [...floors];
  let cursor = 0;
  while (left > 0) {
    const slot = order[cursor % order.length];
    if (!slot) break;
    shares[slot.index] = (shares[slot.index] ?? 0) + 1;
    left -= 1;
    cursor += 1;
  }
  return shares.map((value) => value / 100);
}

export async function quoteCheckout(items: CheckoutItem[], code?: string) {
  const { cart } = await resolveCart(items);
  const promo = await loadPromo(code);
  return priceCart(cart, promo.promo, promo.unknownCode);
}

export async function captureCheckout(input: {
  userId?: string;
  items: CheckoutItem[];
  code?: string;
  capture: boolean;
  address: AddressInput;
}) {
  if (!input.capture) {
    throw new HttpError(402, "Payment was not captured. Your cart is unchanged, and no order was created.", "PAYMENT_FAILED");
  }

  const shipTo = await resolveShipTo(input.userId, input.address);
  const { cart, settings } = await resolveCart(input.items);
  const promo = await loadPromo(input.code);
  const priced = priceCart(cart, promo.promo, promo.unknownCode);
  if (priced.promoError) throw new HttpError(400, priced.promoError, "PROMO_INVALID");

  const holdDays = settings?.holdDays ?? 7;
  const defaultRate = settings ? money(settings.commissionPercent) : 12;
  const placedAt = new Date();

  let orderId = publicId("SP");
  while (await prisma.parentOrder.findUnique({ where: { id: orderId } })) orderId = publicId("SP");

  const groups = priced.groups.map((group) => {
    const lines = group.lines.map((line) => {
      const source = cart.find((item) => item.name === line.name && item.seller === line.seller);
      if (!source) throw new HttpError(500, "Cart line could not be matched.", "CART_MISMATCH");
      return { ...line, productId: source.productId, agentId: source.agentId, slug: source.slug };
    });
    return { ...group, lines, agentId: lines[0]?.agentId ?? null };
  });

  const shippingShares = allocateShipping(
    priced.shipping,
    groups.map((group) => group.lines.reduce((total, line) => total + line.base, 0)),
  );

  const created = await prisma.$transaction(async (tx) => {
    for (const line of cart) {
      const updated = await tx.product.updateMany({
        where: { id: line.productId, stock: { gte: line.qty }, listed: true },
        data: { stock: { decrement: line.qty } },
      });
      if (updated.count !== 1) throw new HttpError(409, `${line.name} does not have enough stock.`, "OUT_OF_STOCK");
    }

    await tx.parentOrder.create({
      data: {
        id: orderId,
        customerId: shipTo.customerId,
        placedAt,
        customerName: shipTo.name,
        customerEmail: shipTo.email,
        customerPhone: shipTo.phone,
        status: ParentStatus.PAID,
        paymentId: `pay_${orderId.replace("-", "")}`,
        captureState: CaptureState.CAPTURED,
        promo: priced.promoLabel ? promo.code : null,
        merchandise: priced.merchandise,
        discount: priced.discount,
        shipping: priced.shipping,
        total: priced.total,
        razorpayFee: roundPaise(priced.total * 0.02),
      },
    });

    for (const [index, group] of groups.entries()) {
      const childId = `${orderId}-${group.sellerType === "platform" ? "P" : "A"}${index + 1}`;
      const shippingShare = shippingShares[index] ?? 0;
      let agentRate = defaultRate;
      if (group.agentId) {
        const agent = await tx.agent.findUnique({ where: { id: group.agentId } });
        if (agent?.rateOverride != null) agentRate = money(agent.rateOverride);
      }

      const lineRows = group.lines.map((line) => {
        const commission = group.sellerType === "agent" ? roundPaise((line.base * agentRate) / 100) : null;
        const lineNet = commission == null ? null : roundPaise(line.base - commission);
        return { ...line, commission, lineNet };
      });

      await tx.childOrder.create({
        data: {
          id: childId,
          parentId: orderId,
          agentId: group.agentId,
          seller: group.seller,
          sellerType: group.sellerType === "agent" ? SellerType.AGENT : SellerType.PLATFORM,
          status: ChildStatus.CONFIRMED,
          shippingShare,
          shipName: shipTo.name,
          shipPhone: shipTo.phone,
          shipAddress: shipTo.lines,
          lines: {
            create: lineRows.map((line) => ({
              productId: line.productId,
              name: line.name,
              qty: line.qty,
              gross: line.gross,
              discount: line.discount,
              base: line.base,
              commission: line.commission,
              lineNet: line.lineNet,
            })),
          },
        },
      });

      if (group.sellerType === "agent" && group.agentId) {
        const gross = roundPaise(lineRows.reduce((total, line) => total + line.gross, 0));
        const discount = roundPaise(lineRows.reduce((total, line) => total + line.discount, 0));
        const base = roundPaise(lineRows.reduce((total, line) => total + line.base, 0));
        const commission = roundPaise(lineRows.reduce((total, line) => total + (line.commission ?? 0), 0));
        const net = roundPaise(base - commission + shippingShare);
        await tx.payout.create({
          data: {
            id: publicId("PAY"),
            agentId: group.agentId,
            childId,
            orderId,
            captureDate: placedAt,
            holdUntil: addDays(placedAt, holdDays),
            status: PayoutStatus.ON_HOLD,
            gross,
            discount,
            base,
            rate: agentRate,
            commission,
            shippingShare,
            net,
          },
        });
      }
    }

    return tx.parentOrder.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude });
  });

  return toParentOrder(created);
}

export async function lookupOrder(id: string, email: string) {
  const order = await prisma.parentOrder.findUnique({ where: { id }, include: orderInclude });
  if (!order || order.customerEmail !== email.trim().toLowerCase() || order.captureState !== CaptureState.CAPTURED) {
    throw new HttpError(404, "Order not found.", "NOT_FOUND");
  }
  return toParentOrder(order);
}
