import type { Agent, Category, Product, ProductImage, ProductSpec, Review } from "@prisma/client";
import { dayStamp, money } from "../../lib/http";

export type CatalogProductRecord = Product & {
  category: Category;
  agent: Agent | null;
  images: ProductImage[];
  specs: ProductSpec[];
  reviews: Review[];
};

export function toCatalogProduct(product: CatalogProductRecord, brandName: string) {
  return {
    slug: product.slug,
    name: product.name,
    price: money(product.price),
    stock: product.stock,
    brand: product.brand,
    category: product.category.name,
    seller:
      product.sellerType === "AGENT"
        ? { type: "agent" as const, name: product.agent?.businessName ?? "Agent" }
        : { type: "platform" as const, name: brandName },
    rating: money(product.rating),
    reviewCount: product.reviewCount,
    images: product.images.map((image) => ({ src: image.src, alt: image.alt })),
    tone: product.tone,
    description: product.description,
    specs: product.specs.map((spec) => ({ label: spec.label, value: spec.value })),
    reviews: product.reviews
      .filter((review) => !review.hidden)
      .map((review) => ({
        id: review.id,
        author: review.author,
        rating: review.rating,
        title: review.title,
        text: review.text,
        date: dayStamp(review.date),
      })),
    createdAt: dayStamp(product.createdAt),
    topSeller: product.topSeller,
  };
}

export const catalogInclude = {
  category: true,
  agent: true,
  images: { orderBy: { position: "asc" as const } },
  specs: { orderBy: { position: "asc" as const } },
  reviews: { orderBy: { date: "desc" as const } },
};
