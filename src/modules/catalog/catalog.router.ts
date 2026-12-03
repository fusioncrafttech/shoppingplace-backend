import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler";
import { sendData } from "../../lib/http";
import { getProduct, listCategories, listProducts } from "./catalog.service";

export const catalogRouter = Router();

catalogRouter.get(
  "/categories",
  asyncHandler(async (_req, res) => {
    sendData(res, await listCategories());
  }),
);

catalogRouter.get(
  "/products",
  asyncHandler(async (req, res) => {
    const minRating = req.query.minRating == null || req.query.minRating === "" ? undefined : Number(req.query.minRating);
    const minPrice = req.query.minPrice == null || req.query.minPrice === "" ? undefined : Number(req.query.minPrice);
    const maxPrice = req.query.maxPrice == null || req.query.maxPrice === "" ? undefined : Number(req.query.maxPrice);
    sendData(
      res,
      await listProducts({
        q: typeof req.query.q === "string" ? req.query.q : undefined,
        category: typeof req.query.category === "string" ? req.query.category : undefined,
        brand: typeof req.query.brand === "string" ? req.query.brand : undefined,
        seller: typeof req.query.seller === "string" ? req.query.seller : undefined,
        minRating: minRating != null && !Number.isNaN(minRating) ? minRating : undefined,
        minPrice: minPrice != null && !Number.isNaN(minPrice) ? minPrice : undefined,
        maxPrice: maxPrice != null && !Number.isNaN(maxPrice) ? maxPrice : undefined,
        sort: typeof req.query.sort === "string" ? req.query.sort : undefined,
      }),
    );
  }),
);

catalogRouter.get(
  "/products/:slug",
  asyncHandler(async (req, res) => {
    const slug = req.params.slug;
    if (!slug) {
      res.status(404).json({ error: { code: "NOT_FOUND", message: "Product not found." } });
      return;
    }
    sendData(res, await getProduct(slug));
  }),
);
