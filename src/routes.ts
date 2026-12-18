import { Router } from "express";
import { asyncHandler } from "./lib/async-handler";
import { sendData } from "./lib/http";
import { prisma } from "./lib/prisma";
import { getSupabaseStatus } from "./lib/supabase";
import { accountRouter, reviewRouter } from "./modules/account/account.router";
import { adminRouter } from "./modules/admin/admin.router";
import { agentRouter } from "./modules/agent/agent.router";
import { applicationsRouter } from "./modules/applications/applications.router";
import { authRouter } from "./modules/auth/auth.router";
import { catalogRouter } from "./modules/catalog/catalog.router";
import { checkoutRouter } from "./modules/checkout/checkout.router";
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
apiRouter.use("/catalog", reviewRouter);
apiRouter.use("/store", storeRouter);
apiRouter.use("/pricing", pricingRouter);
apiRouter.use("/account", accountRouter);
apiRouter.use("/applications", applicationsRouter);
apiRouter.use("/checkout", checkoutRouter);
apiRouter.use("/agent", agentRouter);
apiRouter.use("/admin", adminRouter);
