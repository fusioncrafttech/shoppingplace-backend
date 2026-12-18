import { ChildStatus, PayoutStatus } from "../../domain/statuses";
import { labelOf, payoutLabel, recoveryLabel } from "../../domain/labels";
import { dayStamp, money } from "../../lib/http";
import { prisma } from "../../lib/prisma";

export async function refreshPayoutEligibility() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const open = await prisma.payout.findMany({
    where: { status: { in: [PayoutStatus.ON_HOLD, PayoutStatus.BLOCKED, PayoutStatus.ELIGIBLE] } },
    include: { child: true },
  });

  for (const line of open) {
    if (line.status === PayoutStatus.SETTLED || line.status === PayoutStatus.VOID) continue;
    const blocked = line.child.status === ChildStatus.RETURN_IN_PROGRESS || line.child.status === ChildStatus.RETURNED;
    if (blocked && line.status !== PayoutStatus.BLOCKED) {
      await prisma.payout.update({
        where: { id: line.id },
        data: { status: PayoutStatus.BLOCKED, note: line.note ?? "Return in progress on the child order." },
      });
      continue;
    }
    if (!blocked && line.status === PayoutStatus.ON_HOLD && line.holdUntil.getTime() <= today.getTime()) {
      await prisma.payout.update({ where: { id: line.id }, data: { status: PayoutStatus.ELIGIBLE } });
    }
    if (!blocked && line.status === PayoutStatus.BLOCKED && line.child.status !== ChildStatus.RETURN_IN_PROGRESS) {
      const next = line.holdUntil.getTime() <= today.getTime() ? PayoutStatus.ELIGIBLE : PayoutStatus.ON_HOLD;
      await prisma.payout.update({ where: { id: line.id }, data: { status: next, note: null } });
    }
  }
}

export function toPayoutLine(line: {
  id: string;
  orderId: string;
  childId: string;
  captureDate: Date;
  holdUntil: Date;
  status: string;
  gross: { toNumber(): number } | number;
  discount: { toNumber(): number } | number;
  base: { toNumber(): number } | number;
  rate: { toNumber(): number } | number;
  commission: { toNumber(): number } | number;
  shippingShare: { toNumber(): number } | number;
  net: { toNumber(): number } | number;
  payoutDate: Date | null;
  mode: string | null;
  utr: string | null;
  note: string | null;
  agent: { businessName: string };
}) {
  return {
    id: line.id,
    agent: line.agent.businessName,
    orderId: line.orderId,
    childId: line.childId,
    captureDate: dayStamp(line.captureDate),
    holdUntil: dayStamp(line.holdUntil),
    status: labelOf(payoutLabel, line.status),
    gross: money(line.gross),
    discount: money(line.discount),
    base: money(line.base),
    rate: money(line.rate),
    commission: money(line.commission),
    shippingShare: money(line.shippingShare),
    net: money(line.net),
    payoutDate: line.payoutDate ? dayStamp(line.payoutDate) : undefined,
    mode: line.mode ?? undefined,
    utr: line.utr ?? undefined,
    note: line.note ?? undefined,
  };
}

export function toRecovery(row: {
  id: string;
  orderId: string;
  amount: { toNumber(): number } | number;
  status: string;
  reason: string;
  agent: { businessName: string };
}) {
  return {
    id: row.id,
    agent: row.agent.businessName,
    orderId: row.orderId,
    amount: money(row.amount),
    status: labelOf(recoveryLabel, row.status),
    reason: row.reason,
  };
}
