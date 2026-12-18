import { ChildStatus, ParentStatus, PayoutStatus, RecoveryStatus } from "../../domain/statuses";
import { HttpError, money } from "../../lib/http";
import { publicId, roundPaise } from "../../lib/ids";
import { prisma } from "../../lib/prisma";
import { orderInclude, toChildOrder, toParentOrder } from "./order.serializer";

const shippedLike: string[] = [ChildStatus.SHIPPED, ChildStatus.DELIVERED, ChildStatus.RETURN_IN_PROGRESS, ChildStatus.RETURNED];

async function refreshParent(parentId: string) {
  const parent = await prisma.parentOrder.findUniqueOrThrow({
    where: { id: parentId },
    include: { children: { include: { lines: true } } },
  });
  const refunded = roundPaise(money(parent.refunded));
  const total = money(parent.total);
  let status: string = parent.status;
  if (refunded <= 0) status = ParentStatus.PAID;
  else if (refunded + 0.001 >= total) status = ParentStatus.REFUNDED;
  else status = ParentStatus.PARTIALLY_REFUNDED;
  await prisma.parentOrder.update({ where: { id: parentId }, data: { status } });
}

export async function refundChild(childId: string) {
  const child = await prisma.childOrder.findUnique({
    where: { id: childId },
    include: { lines: true, payout: true, parent: true },
  });
  if (!child) throw new HttpError(404, "Order not found.", "NOT_FOUND");
  if (child.status === ChildStatus.CANCELLED || child.status === ChildStatus.RETURNED) {
    throw new HttpError(409, "This seller order is already closed.", "BAD_STATUS");
  }

  const afterShip = shippedLike.includes(child.status);
  if (afterShip) {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.childOrder.update({ where: { id: child.id }, data: { status: ChildStatus.RETURN_IN_PROGRESS } });
      if (child.payout && child.payout.status !== PayoutStatus.SETTLED && child.payout.status !== PayoutStatus.VOID) {
        await tx.payout.update({
          where: { id: child.payout.id },
          data: { status: PayoutStatus.BLOCKED, note: "Return in progress on the child order." },
        });
      }
      return tx.childOrder.findUniqueOrThrow({ where: { id: child.id }, include: { lines: true, payout: true } });
    });
    return toChildOrder(updated);
  }

  const refundAmount = roundPaise(child.lines.reduce((total, line) => total + money(line.base), 0) + money(child.shippingShare));
  const updated = await prisma.$transaction(async (tx) => {
    for (const line of child.lines) {
      if (line.productId) {
        await tx.product.update({ where: { id: line.productId }, data: { stock: { increment: line.qty } } });
      }
      await tx.orderLine.update({
        where: { id: line.id },
        data: { refundedBase: line.base, commission: line.commission == null ? null : 0, lineNet: line.lineNet == null ? null : 0 },
      });
    }
    await tx.childOrder.update({
      where: { id: child.id },
      data: { status: ChildStatus.CANCELLED, shippingShare: 0 },
    });
    if (child.payout) {
      await tx.payout.update({
        where: { id: child.payout.id },
        data: {
          status: PayoutStatus.VOID,
          commission: 0,
          shippingShare: 0,
          net: 0,
          note: "Cancelled before shipment. Customer refunded. Commission set to zero.",
        },
      });
    }
    await tx.parentOrder.update({
      where: { id: child.parentId },
      data: { refunded: { increment: refundAmount } },
    });
    return tx.childOrder.findUniqueOrThrow({ where: { id: child.id }, include: { lines: true, payout: true } });
  });
  await refreshParent(child.parentId);
  return toChildOrder(updated);
}

export async function completeReturn(childId: string) {
  const child = await prisma.childOrder.findUnique({
    where: { id: childId },
    include: { lines: true, payout: true },
  });
  if (!child) throw new HttpError(404, "Order not found.", "NOT_FOUND");
  if (child.status !== ChildStatus.RETURN_IN_PROGRESS) {
    throw new HttpError(409, "Open a return before marking it returned.", "BAD_STATUS");
  }

  const refundAmount = roundPaise(child.lines.reduce((total, line) => total + money(line.base) - money(line.refundedBase), 0));
  const updated = await prisma.$transaction(async (tx) => {
    for (const line of child.lines) {
      if (line.productId) {
        await tx.product.update({ where: { id: line.productId }, data: { stock: { increment: line.qty } } });
      }
      await tx.orderLine.update({
        where: { id: line.id },
        data: { refundedBase: line.base },
      });
    }
    await tx.childOrder.update({ where: { id: child.id }, data: { status: ChildStatus.RETURNED } });
    if (child.payout?.status === PayoutStatus.SETTLED && child.agentId) {
      await tx.recovery.create({
        data: {
          id: publicId("REC", 3),
          agentId: child.agentId,
          orderId: child.parentId,
          amount: child.payout.net,
          status: RecoveryStatus.OPEN,
          reason: `Refund issued after payout ${child.payout.id} was settled.`,
        },
      });
    } else if (child.payout && child.payout.status !== PayoutStatus.VOID) {
      await tx.payout.update({
        where: { id: child.payout.id },
        data: { status: PayoutStatus.VOID, commission: 0, net: 0, note: "Returned. Payout voided." },
      });
    }
    await tx.parentOrder.update({
      where: { id: child.parentId },
      data: { refunded: { increment: refundAmount } },
    });
    return tx.childOrder.findUniqueOrThrow({ where: { id: child.id }, include: { lines: true, payout: true } });
  });
  await refreshParent(child.parentId);
  return toChildOrder(updated);
}

export async function setChildStatus(childId: string, status: string) {
  const allowed: string[] = [ChildStatus.CONFIRMED, ChildStatus.PACKED, ChildStatus.SHIPPED, ChildStatus.DELIVERED];
  if (!allowed.includes(status)) throw new HttpError(400, "Choose a fulfillment status.", "BAD_STATUS");
  const child = await prisma.childOrder.findUnique({ where: { id: childId } });
  if (!child) throw new HttpError(404, "Order not found.", "NOT_FOUND");
  if (child.status === ChildStatus.CANCELLED || child.status === ChildStatus.RETURNED) {
    throw new HttpError(409, "This seller order is closed.", "BAD_STATUS");
  }
  const updated = await prisma.childOrder.update({
    where: { id: childId },
    data: { status },
    include: { lines: true, payout: true },
  });
  return toChildOrder(updated);
}

export async function markShipped(childId: string, input: { courier: string; tracking: string; dispatchDate?: string }) {
  const child = await prisma.childOrder.findUnique({ where: { id: childId } });
  if (!child) throw new HttpError(404, "Order not found.", "NOT_FOUND");
  const updated = await prisma.childOrder.update({
    where: { id: childId },
    data: {
      status: ChildStatus.SHIPPED,
      courier: input.courier.trim(),
      tracking: input.tracking.trim(),
      dispatchDate: input.dispatchDate ? new Date(input.dispatchDate) : new Date(),
    },
    include: { lines: true, payout: true },
  });
  return toChildOrder(updated);
}

export async function getParent(orderId: string) {
  const order = await prisma.parentOrder.findUnique({ where: { id: orderId }, include: orderInclude });
  if (!order) throw new HttpError(404, "Order not found.", "NOT_FOUND");
  return toParentOrder(order);
}
