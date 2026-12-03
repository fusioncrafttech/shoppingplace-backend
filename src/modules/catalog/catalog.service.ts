import { HttpError } from "../../lib/http";
import { prisma } from "../../lib/prisma";
import { catalogInclude, toCatalogProduct, type CatalogProductRecord } from "./catalog.serializer";

export type CatalogQuery = {
  q?: string;
  category?: string;
  brand?: string;
  seller?: string;
  minRating?: number;
  minPrice?: number;
  maxPrice?: number;
  sort?: string;
};

const sorts = new Set(["relevance", "price-asc", "price-desc", "newest", "rating"]);

export async function listCategories() {
  const categories = await prisma.category.findMany({ orderBy: { name: "asc" } });
  return categories.map((category) => ({
    name: category.name,
    blurb: category.blurb,
    image: category.image,
    tint: category.tint,
  }));
}

export async function listProducts(query: CatalogQuery) {
  const settings = await prisma.storeSettings.findUnique({ where: { id: "default" } });
  const brandName = settings?.brandName ?? "ShoppingPlace";
  const showOutOfStock = settings?.showOutOfStock ?? true;
  const products = (await prisma.product.findMany({
    where: { listed: true },
    include: catalogInclude,
  })) as CatalogProductRecord[];

  const needle = query.q?.trim().toLowerCase() ?? "";
  const category = query.category && query.category !== "All" ? query.category : "All";
  const brand = query.brand && query.brand !== "All" ? query.brand : "All";
  const seller = query.seller && query.seller !== "All" ? query.seller : "All";
  const minRating = query.minRating ?? 0;
  const sort = query.sort && sorts.has(query.sort) ? query.sort : "relevance";

  const visible = products.filter((product) => {
    if (!showOutOfStock && product.stock < 1) return false;
    if (category !== "All" && product.category.name !== category) return false;
    if (brand !== "All" && product.brand !== brand) return false;
    const sellerName = product.sellerType === "AGENT" ? product.agent?.businessName : "Platform";
    if (seller === "Platform" && product.sellerType !== "PLATFORM") return false;
    if (seller !== "All" && seller !== "Platform" && sellerName !== seller) return false;
    if (Number(product.rating) < minRating) return false;
    const price = Number(product.price);
    if (query.minPrice != null && price < query.minPrice) return false;
    if (query.maxPrice != null && price > query.maxPrice) return false;
    if (!needle) return true;
    return [product.name, product.brand, product.category.name].some((value) => value.toLowerCase().includes(needle));
  });

  const sorted = [...visible];
  if (sort === "price-asc") sorted.sort((a, b) => Number(a.price) - Number(b.price));
  if (sort === "price-desc") sorted.sort((a, b) => Number(b.price) - Number(a.price));
  if (sort === "newest") sorted.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  if (sort === "rating") sorted.sort((a, b) => Number(b.rating) - Number(a.rating));
  if (sort === "relevance" && needle) {
    sorted.sort(
      (a, b) => Number(b.name.toLowerCase().startsWith(needle)) - Number(a.name.toLowerCase().startsWith(needle)),
    );
  }

  const brands = [...new Set(products.map((product) => product.brand))].sort();
  const sellers = [
    "Platform",
    ...new Set(
      products.filter((product) => product.sellerType === "AGENT" && product.agent).map((product) => product.agent!.businessName),
    ),
  ];

  return {
    products: sorted.map((product) => toCatalogProduct(product, brandName)),
    total: sorted.length,
    filters: {
      categories: [...new Set(products.map((product) => product.category.name))].sort(),
      brands,
      sellers,
    },
  };
}

export async function getProduct(slug: string) {
  const settings = await prisma.storeSettings.findUnique({ where: { id: "default" } });
  const product = (await prisma.product.findFirst({
    where: { slug, listed: true },
    include: catalogInclude,
  })) as CatalogProductRecord | null;
  if (!product) throw new HttpError(404, "Product not found.", "NOT_FOUND");
  if (!settings?.showOutOfStock && product.stock < 1) {
    throw new HttpError(404, "Product not found.", "NOT_FOUND");
  }
  return toCatalogProduct(product, settings?.brandName ?? "ShoppingPlace");
}
