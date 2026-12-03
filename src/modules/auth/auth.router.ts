import { Router } from "express";
import rateLimit from "express-rate-limit";
import { asyncHandler } from "../../lib/async-handler";
import { sendData } from "../../lib/http";
import { authenticate } from "../../middleware/authenticate";
import { validateBody } from "../../middleware/validate";
import { activateSchema, loginSchema, registerSchema } from "./auth.schema";
import { activateAgent, currentUser, login, registerCustomer } from "./auth.service";

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many attempts. Try again shortly." } },
});

export const authRouter = Router();

authRouter.post(
  "/register",
  authLimiter,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    sendData(res, await registerCustomer(req.body), 201);
  }),
);

authRouter.post(
  "/login",
  authLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    sendData(res, await login(req.body.email, req.body.password));
  }),
);

authRouter.post(
  "/activate",
  authLimiter,
  validateBody(activateSchema),
  asyncHandler(async (req, res) => {
    sendData(res, await activateAgent(req.body));
  }),
);

authRouter.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    sendData(res, await currentUser(req.auth!.sub));
  }),
);
