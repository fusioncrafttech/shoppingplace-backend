import { Router } from "express";
import { asyncHandler } from "./lib/async-handler";
import { sendData } from "./lib/http";
import { prisma } from "./lib/prisma";
import { getSupabaseStatus } from "./lib/supabase";
import { authRouter } from "./modules/auth/auth.router";
import { catalogRouter } from "./modules/catalog/catalog.router";
import { pricingRouter } from "./modules/pricing/pricing.router";
import { storeRouter } from "./modules/store/store.router";

export const apiRouter = Router();

apiRouter.get(
  "/health",
  asyncHandler(async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    const supabase = await getSupabaseStatus();
    sendData(res, { status: "ok", service: "shoppingplace-backend", supabase });
  }),
);

apiRouter.use("/auth", authRouter);
apiRouter.use("/catalog", catalogRouter);
apiRouter.use("/store", storeRouter);
apiRouter.use("/pricing", pricingRouter);
