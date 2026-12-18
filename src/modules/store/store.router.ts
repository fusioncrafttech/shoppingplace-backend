import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../lib/async-handler";
import { sendData } from "../../lib/http";
import { validateBody } from "../../middleware/validate";
import { storeHome, subscribeNewsletter } from "./store.service";

export const storeRouter = Router();

storeRouter.get(
  "/home",
  asyncHandler(async (_req, res) => {
    sendData(res, await storeHome());
  }),
);

storeRouter.get(
  "/settings",
  asyncHandler(async (_req, res) => {
    const home = await storeHome();
    sendData(res, {
      brandName: home.brandName,
      commissionPercent: home.commissionPercent,
      holdDays: home.holdDays,
      priceThresholdPercent: home.priceThresholdPercent,
      coolingPeriodDays: home.coolingPeriodDays,
      showOutOfStock: home.showOutOfStock,
      banners: home.banners,
      featuredSlugs: home.featured.map((product) => product.slug),
      collections: home.collections.map((collection) => ({
        id: collection.id,
        eyebrow: collection.eyebrow,
        title: collection.title,
        slugs: collection.products.map((product) => product.slug),
      })),
    });
  }),
);

storeRouter.post(
  "/newsletter",
  validateBody(z.object({ email: z.string().trim().email() })),
  asyncHandler(async (req, res) => {
    const result = await subscribeNewsletter(req.body.email);
    sendData(res, result, result.alreadySubscribed ? 200 : 201);
  }),
);
