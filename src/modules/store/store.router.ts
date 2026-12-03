import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler";
import { sendData } from "../../lib/http";
import { storeHome } from "./store.service";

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
