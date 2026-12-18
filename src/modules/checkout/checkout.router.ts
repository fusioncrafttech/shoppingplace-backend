import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../lib/async-handler";
import { sendData } from "../../lib/http";
import { optionalAuth } from "../../middleware/authenticate";
import { validateBody } from "../../middleware/validate";
import { captureCheckout, lookupOrder, quoteCheckout } from "./checkout.service";

const itemsSchema = z.array(z.object({
  slug: z.string().trim().min(1),
  qty: z.number().int().positive(),
})).min(1);

const quoteSchema = z.object({
  code: z.string().trim().optional(),
  items: itemsSchema,
});

const paySchema = z.object({
  code: z.string().trim().optional(),
  capture: z.boolean(),
  items: itemsSchema,
  addressId: z.string().trim().optional(),
  name: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  email: z.string().trim().email().optional(),
  lines: z.string().trim().optional(),
});

export const checkoutRouter = Router();

checkoutRouter.get("/orders/:id", asyncHandler(async (req, res) => {
  const email = typeof req.query.email === "string" ? req.query.email : "";
  if (!email.includes("@")) {
    res.status(400).json({ error: { code: "VALIDATION", message: "Enter the email used at checkout." } });
    return;
  }
  sendData(res, await lookupOrder(req.params.id ?? "", email));
}));

checkoutRouter.post("/quote", validateBody(quoteSchema), asyncHandler(async (req, res) => {
  sendData(res, await quoteCheckout(req.body.items, req.body.code));
}));

checkoutRouter.post("/pay", optionalAuth, validateBody(paySchema), asyncHandler(async (req, res) => {
  sendData(
    res,
    await captureCheckout({
      userId: req.auth?.sub,
      items: req.body.items,
      code: req.body.code,
      capture: req.body.capture,
      address: {
        addressId: req.body.addressId,
        name: req.body.name,
        phone: req.body.phone,
        email: req.body.email,
        lines: req.body.lines,
      },
    }),
    201,
  );
}));
