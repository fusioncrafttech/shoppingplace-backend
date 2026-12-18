import type { ChildOrder, OrderLine, ParentOrder, Payout } from "@prisma/client";
import { captureLabel, childLabel, labelOf, parentLabel } from "../../domain/labels";
import { dayStamp, money } from "../../lib/http";

type ChildRecord = ChildOrder & {
  lines: OrderLine[];
  payout: Payout | null;
};

type ParentRecord = ParentOrder & {
  children: ChildRecord[];
};

export function toParentOrder(order: ParentRecord) {
  return {
    id: order.id,
    placedAt: order.placedAt.toISOString(),
    customer: {
      name: order.customerName,
      email: order.customerEmail,
      phone: order.customerPhone,
    },
    status: labelOf(parentLabel, order.status),
    paymentId: order.paymentId ?? undefined,
    captureState: labelOf(captureLabel, order.captureState),
    promo: order.promo ?? undefined,
    merchandise: money(order.merchandise),
    discount: money(order.discount),
    shipping: money(order.shipping),
    total: money(order.total),
    refunded: money(order.refunded),
    razorpayFee: order.razorpayFee == null ? undefined : money(order.razorpayFee),
    razorpaySettlement:
      order.settlementDate && order.settlementReference
        ? { date: dayStamp(order.settlementDate), reference: order.settlementReference }
        : undefined,
    children: order.children.map(toChildOrder),
  };
}

export function toChildOrder(child: ChildRecord) {
  return {
    id: child.id,
    parentId: child.parentId,
    seller: child.seller,
    sellerType: child.sellerType === "AGENT" ? ("agent" as const) : ("platform" as const),
    status: labelOf(childLabel, child.status),
    shippingShare: money(child.shippingShare),
    shipTo: { name: child.shipName, phone: child.shipPhone, address: child.shipAddress },
    courier: child.courier ?? undefined,
    tracking: child.tracking ?? undefined,
    dispatchDate: child.dispatchDate ? dayStamp(child.dispatchDate) : undefined,
    payoutId: child.payout?.id,
    lines: child.lines.map((line) => ({
      name: line.name,
      qty: line.qty,
      gross: money(line.gross),
      discount: money(line.discount),
      base: money(line.base),
      refundedBase: money(line.refundedBase),
      commission: line.commission == null ? undefined : money(line.commission),
      lineNet: line.lineNet == null ? undefined : money(line.lineNet),
    })),
  };
}

export function toPackingSlip(child: ChildRecord) {
  return {
    id: child.id,
    parentId: child.parentId,
    shipTo: { name: child.shipName, phone: child.shipPhone, address: child.shipAddress },
    lines: child.lines.map((line) => ({ name: line.name, qty: line.qty })),
  };
}

export const orderInclude = {
  children: {
    include: {
      lines: true,
      payout: true,
    },
  },
} as const;
