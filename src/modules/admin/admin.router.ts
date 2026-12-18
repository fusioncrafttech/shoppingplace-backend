import { Router } from "express";
import { z } from "zod";
import { Role } from "../../domain/statuses";
import { asyncHandler } from "../../lib/async-handler";
import { sendData } from "../../lib/http";
import { authenticate, requireRole } from "../../middleware/authenticate";
import { validateBody } from "../../middleware/validate";
import {
  adminLedger,
  adminOverview,
  agentQueue,
  completeReturn,
  createPlatformProduct,
  decideApplication,
  decideProduct,
  listAgents,
  listApplications,
  listManagedProducts,
  listOrders,
  listReviews,
  markShipped,
  noteSettlement,
  refundChild,
  resendSetupLink,
  saveSettings,
  setAgentStatus,
  setRateOverride,
  setReviewHidden,
  settlePayouts,
  setChildStatus,
  unpublishProduct,
} from "./admin.service";
import { getParent } from "../orders/fulfillment.service";

export const adminRouter = Router();
adminRouter.use(authenticate, requireRole(Role.ADMIN));

adminRouter.get("/overview", asyncHandler(async (req, res) => {
  const from = typeof req.query.from === "string" ? req.query.from : "2026-09-01";
  const to = typeof req.query.to === "string" ? req.query.to : "2026-12-31";
  sendData(res, await adminOverview(from, to));
}));

adminRouter.get("/applications", asyncHandler(async (req, res) => {
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  sendData(res, await listApplications(status));
}));

adminRouter.post("/applications/:id/decision", validateBody(z.object({
  decision: z.enum(["accept", "request", "reject"]),
  reason: z.string().trim().optional(),
})), asyncHandler(async (req, res) => {
  sendData(res, await decideApplication(req.params.id ?? "", req.body.decision, req.body.reason));
}));

adminRouter.get("/agents", asyncHandler(async (_req, res) => {
  sendData(res, await listAgents());
}));

adminRouter.post("/agents/:id/suspend", asyncHandler(async (req, res) => {
  sendData(res, await setAgentStatus(req.params.id ?? "", "SUSPENDED"));
}));

adminRouter.post("/agents/:id/restore", asyncHandler(async (req, res) => {
  sendData(res, await setAgentStatus(req.params.id ?? "", "ACTIVE"));
}));

adminRouter.patch("/agents/:id/rate", validateBody(z.object({
  rateOverride: z.number().min(0).max(100).nullable(),
})), asyncHandler(async (req, res) => {
  sendData(res, await setRateOverride(req.params.id ?? "", req.body.rateOverride));
}));

adminRouter.post("/agents/:id/setup-link", asyncHandler(async (req, res) => {
  sendData(res, await resendSetupLink(req.params.id ?? ""));
}));

adminRouter.get("/products", asyncHandler(async (req, res) => {
  const owner = req.query.owner === "platform" || req.query.owner === "agent" ? req.query.owner : undefined;
  sendData(res, await listManagedProducts(owner));
}));

adminRouter.get("/products/queue", asyncHandler(async (_req, res) => {
  sendData(res, await agentQueue());
}));

adminRouter.post("/products", validateBody(z.object({
  name: z.string().trim().min(2),
  price: z.number().positive(),
  stock: z.number().int().nonnegative(),
  category: z.string().trim().min(1),
  brand: z.string().trim().min(1),
  description: z.string().trim().min(1),
  publish: z.boolean(),
})), asyncHandler(async (req, res) => {
  sendData(res, await createPlatformProduct(req.body), 201);
}));

adminRouter.post("/products/:id/decision", validateBody(z.object({
  approve: z.boolean(),
  reason: z.string().trim().optional(),
})), asyncHandler(async (req, res) => {
  sendData(res, await decideProduct(req.params.id ?? "", req.body.approve, req.body.reason));
}));

adminRouter.post("/products/:id/unpublish", asyncHandler(async (req, res) => {
  sendData(res, await unpublishProduct(req.params.id ?? ""));
}));

adminRouter.get("/reviews", asyncHandler(async (_req, res) => {
  sendData(res, await listReviews());
}));

adminRouter.post("/reviews/:id/visibility", validateBody(z.object({ hidden: z.boolean() })), asyncHandler(async (req, res) => {
  sendData(res, await setReviewHidden(req.params.id ?? "", req.body.hidden));
}));

adminRouter.get("/orders", asyncHandler(async (req, res) => {
  sendData(res, await listOrders(typeof req.query.q === "string" ? req.query.q : undefined));
}));

adminRouter.get("/orders/:id", asyncHandler(async (req, res) => {
  sendData(res, await getParent(req.params.id ?? ""));
}));

adminRouter.post("/orders/children/:id/status", validateBody(z.object({
  status: z.enum(["CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"]),
})), asyncHandler(async (req, res) => {
  sendData(res, await setChildStatus(req.params.id ?? "", req.body.status));
}));

adminRouter.post("/orders/children/:id/ship", validateBody(z.object({
  courier: z.string().trim().min(2),
  tracking: z.string().trim().min(3),
  dispatchDate: z.string().trim().optional(),
})), asyncHandler(async (req, res) => {
  sendData(res, await markShipped(req.params.id ?? "", req.body));
}));

adminRouter.post("/orders/children/:id/refund", asyncHandler(async (req, res) => {
  sendData(res, await refundChild(req.params.id ?? ""));
}));

adminRouter.post("/orders/children/:id/returned", asyncHandler(async (req, res) => {
  sendData(res, await completeReturn(req.params.id ?? ""));
}));

adminRouter.get("/ledger", asyncHandler(async (req, res) => {
  sendData(res, await adminLedger(typeof req.query.status === "string" ? req.query.status : undefined));
}));

adminRouter.post("/ledger/settle", validateBody(z.object({
  payoutIds: z.array(z.string()).min(1),
  date: z.string().min(8),
  amount: z.number().positive(),
  mode: z.enum(["NEFT", "IMPS", "RTGS", "UPI"]),
  utr: z.string().trim().min(3),
  note: z.string().trim().optional(),
})), asyncHandler(async (req, res) => {
  sendData(res, await settlePayouts(req.body));
}));

adminRouter.post("/ledger/settlement", validateBody(z.object({
  orderId: z.string().min(1),
  date: z.string().min(8),
  reference: z.string().trim().min(2),
})), asyncHandler(async (req, res) => {
  sendData(res, await noteSettlement(req.body.orderId, req.body.date, req.body.reference));
}));

adminRouter.put("/settings", validateBody(z.object({
  brandName: z.string().trim().min(2),
  commissionPercent: z.number().min(0).max(100),
  holdDays: z.number().int(),
  priceThresholdPercent: z.number().min(0),
  coolingPeriodDays: z.number().int().min(0),
  showOutOfStock: z.boolean(),
  banners: z.array(z.object({
    id: z.string(),
    eyebrow: z.string(),
    title: z.string(),
    text: z.string(),
  })),
  featuredSlugs: z.array(z.string()),
  collections: z.array(z.object({
    id: z.string().min(1),
    eyebrow: z.string().trim().min(1),
    title: z.string().trim().min(1),
    slugs: z.array(z.string()),
  })).optional(),
})), asyncHandler(async (req, res) => {
  sendData(res, await saveSettings(req.body));
}));
