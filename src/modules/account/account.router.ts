import { Router } from "express";
import { z } from "zod";
import { Role } from "../../domain/statuses";
import { asyncHandler } from "../../lib/async-handler";
import { sendData } from "../../lib/http";
import { authenticate, requireRole } from "../../middleware/authenticate";
import { validateBody } from "../../middleware/validate";
import {
  addAddress,
  addReview,
  getAccount,
  getCustomerOrder,
  listCustomerOrders,
  removeAddress,
  updateProfile,
} from "./account.service";

const profileSchema = z.object({
  name: z.string().trim().min(2),
  email: z.string().trim().email(),
  phone: z.string().trim().min(8),
});

const addressSchema = z.object({
  label: z.string().trim().min(1).default("New"),
  name: z.string().trim().min(2),
  phone: z.string().trim().min(8),
  lines: z.string().trim().min(6),
});

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(2),
  text: z.string().trim().min(4),
});

export const accountRouter = Router();

accountRouter.use(authenticate, requireRole(Role.CUSTOMER));

accountRouter.get("/", asyncHandler(async (req, res) => {
  sendData(res, await getAccount(req.auth!.sub));
}));

accountRouter.patch("/profile", validateBody(profileSchema), asyncHandler(async (req, res) => {
  sendData(res, await updateProfile(req.auth!.sub, req.body));
}));

accountRouter.post("/addresses", validateBody(addressSchema), asyncHandler(async (req, res) => {
  sendData(res, await addAddress(req.auth!.sub, req.body), 201);
}));

accountRouter.delete("/addresses/:id", asyncHandler(async (req, res) => {
  sendData(res, await removeAddress(req.auth!.sub, req.params.id ?? ""));
}));

accountRouter.get("/orders", asyncHandler(async (req, res) => {
  sendData(res, await listCustomerOrders(req.auth!.sub));
}));

accountRouter.get("/orders/:id", asyncHandler(async (req, res) => {
  sendData(res, await getCustomerOrder(req.auth!.sub, req.params.id ?? ""));
}));

export const reviewRouter = Router();

reviewRouter.post(
  "/products/:slug/reviews",
  authenticate,
  requireRole(Role.CUSTOMER),
  validateBody(reviewSchema),
  asyncHandler(async (req, res) => {
    sendData(res, await addReview(req.auth!.sub, req.params.slug ?? "", req.body), 201);
  }),
);
