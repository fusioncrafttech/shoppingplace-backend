export const Role = {
  CUSTOMER: "CUSTOMER",
  AGENT: "AGENT",
  ADMIN: "ADMIN",
} as const;

export type Role = (typeof Role)[keyof typeof Role];

export const SellerType = {
  PLATFORM: "PLATFORM",
  AGENT: "AGENT",
} as const;

export const ApplicationStatus = {
  SUBMITTED: "SUBMITTED",
  INFORMATION_REQUESTED: "INFORMATION_REQUESTED",
  ACCEPTED_PENDING_ACTIVATION: "ACCEPTED_PENDING_ACTIVATION",
  REJECTED: "REJECTED",
} as const;

export const AccountStatus = {
  PENDING_ACTIVATION: "PENDING_ACTIVATION",
  ACTIVE: "ACTIVE",
  SUSPENDED: "SUSPENDED",
} as const;

export const ProductStatus = {
  DRAFT: "DRAFT",
  PENDING_APPROVAL: "PENDING_APPROVAL",
  LIVE: "LIVE",
  REJECTED: "REJECTED",
  REVISION_PENDING: "REVISION_PENDING",
  UNPUBLISHED: "UNPUBLISHED",
} as const;

export const ParentStatus = {
  UNPAID: "UNPAID",
  PAID: "PAID",
  PARTIALLY_REFUNDED: "PARTIALLY_REFUNDED",
  REFUNDED: "REFUNDED",
  EXPIRED: "EXPIRED",
} as const;

export const ChildStatus = {
  CONFIRMED: "CONFIRMED",
  PACKED: "PACKED",
  SHIPPED: "SHIPPED",
  DELIVERED: "DELIVERED",
  CANCELLED: "CANCELLED",
  RETURN_IN_PROGRESS: "RETURN_IN_PROGRESS",
  RETURNED: "RETURNED",
} as const;

export const CaptureState = {
  CAPTURED: "CAPTURED",
  FAILED: "FAILED",
  UNPAID: "UNPAID",
} as const;

export const PayoutStatus = {
  ON_HOLD: "ON_HOLD",
  BLOCKED: "BLOCKED",
  ELIGIBLE: "ELIGIBLE",
  SETTLED: "SETTLED",
  VOID: "VOID",
} as const;

export const PayoutMode = {
  BANK: "BANK",
  UPI: "UPI",
} as const;

export const SettlementRail = {
  NEFT: "NEFT",
  IMPS: "IMPS",
  RTGS: "RTGS",
  UPI: "UPI",
} as const;

export const RecoveryStatus = {
  OPEN: "OPEN",
  CLEARED: "CLEARED",
} as const;

export const PromoKind = {
  PLATFORM_FLAT: "PLATFORM_FLAT",
  AGENT_PERCENT: "AGENT_PERCENT",
} as const;

export function publicRole(role: string) {
  return role.toLowerCase();
}
