export const applicationLabel: Record<string, string> = {
  SUBMITTED: "Submitted",
  INFORMATION_REQUESTED: "Information requested",
  ACCEPTED_PENDING_ACTIVATION: "Accepted — pending activation",
  REJECTED: "Rejected",
};

export const accountLabel: Record<string, string> = {
  PENDING_ACTIVATION: "Pending activation",
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
};

export const productLabel: Record<string, string> = {
  DRAFT: "Draft",
  PENDING_APPROVAL: "Pending approval",
  LIVE: "Live",
  REJECTED: "Rejected",
  REVISION_PENDING: "Revision pending",
  UNPUBLISHED: "Unpublished",
};

export const parentLabel: Record<string, string> = {
  UNPAID: "Unpaid",
  PAID: "Paid",
  PARTIALLY_REFUNDED: "Partially refunded",
  REFUNDED: "Refunded",
  EXPIRED: "Expired",
};

export const childLabel: Record<string, string> = {
  CONFIRMED: "Confirmed",
  PACKED: "Packed",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURN_IN_PROGRESS: "Return in progress",
  RETURNED: "Returned",
};

export const payoutLabel: Record<string, string> = {
  ON_HOLD: "On hold",
  BLOCKED: "Blocked",
  ELIGIBLE: "Eligible",
  SETTLED: "Settled",
  VOID: "Void",
};

export const recoveryLabel: Record<string, string> = {
  OPEN: "Open",
  CLEARED: "Cleared",
};

export const captureLabel: Record<string, string> = {
  CAPTURED: "Captured",
  FAILED: "Failed",
  UNPAID: "Unpaid",
};

export function labelOf(map: Record<string, string>, value: string) {
  return map[value] ?? value;
}
