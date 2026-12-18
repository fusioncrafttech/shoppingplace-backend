import { Router } from "express";
import { z } from "zod";
import { Role } from "../../domain/statuses";
import { asyncHandler } from "../../lib/async-handler";
import { sendData } from "../../lib/http";
import { authenticate, requireRole } from "../../middleware/authenticate";
import { validateBody } from "../../middleware/validate";
import {
  agentLedger,
  agentOverview,
  cancelAgentOrder,
  createAgentProduct,
  getAgentProfile,
  listAgentOrders,
  listAgentProducts,
  markPacked,
  packingSlip,
  saveShipment,
  submitAgentProduct,
  updateAgentListing,
  updateAgentProfile,
} from "./agent.service";

const productSchema = z.object({
  name: z.string().trim().min(2),
  price: z.number().positive(),
  stock: z.number().int().nonnegative(),
  category: z.string().trim().min(1),
  brand: z.string().trim().min(1),
  description: z.string().trim().min(4),
  submit: z.boolean(),
});

const listingSchema = z.object({
  stock: z.number().int().nonnegative().optional(),
  price: z.number().positive().optional(),
  name: z.string().trim().min(2).optional(),
});

const shipmentSchema = z.object({
  courier: z.string().trim().min(2),
  tracking: z.string().trim().min(3),
  dispatchDate: z.string().trim().min(8),
});

const profileSchema = z.object({
  contact: z.string().trim().min(2),
  mobile: z.string().trim().min(8),
  email: z.string().trim().email(),
  gstin: z.string().trim().optional(),
  payout: z.discriminatedUnion("mode", [
    z.object({
      mode: z.literal("BANK"),
      accountName: z.string().trim().min(1),
      accountNumber: z.string().trim().min(4),
      ifsc: z.string().trim().min(4),
      bankName: z.string().trim().min(1),
    }),
    z.object({
      mode: z.literal("UPI"),
      upiId: z.string().trim().refine((value) => value.includes("@"), "Enter a UPI ID."),
    }),
  ]),
});

export const agentRouter = Router();
agentRouter.use(authenticate, requireRole(Role.AGENT));

agentRouter.get("/overview", asyncHandler(async (req, res) => {
  sendData(res, await agentOverview(req.auth!.sub));
}));
agentRouter.get("/products", asyncHandler(async (req, res) => {
  sendData(res, await listAgentProducts(req.auth!.sub));
}));
agentRouter.post("/products", validateBody(productSchema), asyncHandler(async (req, res) => {
  sendData(res, await createAgentProduct(req.auth!.sub, req.body), 201);
}));
agentRouter.post("/products/:id/submit", asyncHandler(async (req, res) => {
  sendData(res, await submitAgentProduct(req.auth!.sub, req.params.id ?? ""));
}));
agentRouter.patch("/products/:id", validateBody(listingSchema), asyncHandler(async (req, res) => {
  sendData(res, await updateAgentListing(req.auth!.sub, req.params.id ?? "", req.body));
}));
agentRouter.get("/orders", asyncHandler(async (req, res) => {
  sendData(res, await listAgentOrders(req.auth!.sub));
}));
agentRouter.get("/orders/:id/packing-slip", asyncHandler(async (req, res) => {
  sendData(res, await packingSlip(req.auth!.sub, req.params.id ?? ""));
}));
agentRouter.post("/orders/:id/pack", asyncHandler(async (req, res) => {
  sendData(res, await markPacked(req.auth!.sub, req.params.id ?? ""));
}));
agentRouter.post("/orders/:id/ship", validateBody(shipmentSchema), asyncHandler(async (req, res) => {
  sendData(res, await saveShipment(req.auth!.sub, req.params.id ?? "", req.body));
}));
agentRouter.post("/orders/:id/cancel", asyncHandler(async (req, res) => {
  sendData(res, await cancelAgentOrder(req.auth!.sub, req.params.id ?? ""));
}));
agentRouter.get("/ledger", asyncHandler(async (req, res) => {
  sendData(res, await agentLedger(req.auth!.sub));
}));
agentRouter.get("/profile", asyncHandler(async (req, res) => {
  sendData(res, await getAgentProfile(req.auth!.sub));
}));
agentRouter.patch("/profile", validateBody(profileSchema), asyncHandler(async (req, res) => {
  sendData(res, await updateAgentProfile(req.auth!.sub, req.body));
}));
