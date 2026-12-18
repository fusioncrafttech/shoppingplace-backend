import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../lib/async-handler";
import { sendData } from "../../lib/http";
import { validateBody } from "../../middleware/validate";
import { getApplication, submitApplication, updateApplication } from "./applications.service";

const applicationSchema = z.object({
  businessName: z.string().trim().min(2),
  contact: z.string().trim().min(2),
  mobile: z.string().trim().min(8),
  email: z.string().trim().email(),
  city: z.string().trim().min(2),
  state: z.string().trim().min(2),
  categories: z.array(z.string().trim().min(1)).min(1),
  description: z.string().trim().min(12),
  gstin: z.string().trim().optional(),
  confirmed: z.literal(true),
});

const updateSchema = applicationSchema.omit({ confirmed: true });

export const applicationsRouter = Router();

applicationsRouter.post("/", validateBody(applicationSchema), asyncHandler(async (req, res) => {
  sendData(res, await submitApplication(req.body), 201);
}));

applicationsRouter.get("/:id", asyncHandler(async (req, res) => {
  const email = typeof req.query.email === "string" ? req.query.email : "";
  if (!email.includes("@")) {
    res.status(400).json({ error: { code: "VALIDATION", message: "Enter the email on the application." } });
    return;
  }
  sendData(res, await getApplication(req.params.id ?? "", email));
}));

applicationsRouter.patch("/:id", validateBody(updateSchema), asyncHandler(async (req, res) => {
  sendData(res, await updateApplication(req.params.id ?? "", req.body));
}));
