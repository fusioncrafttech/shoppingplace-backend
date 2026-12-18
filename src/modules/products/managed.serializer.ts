import type { Agent, Category, Product, ProductRevision } from "@prisma/client";
import { labelOf, productLabel } from "../../domain/labels";
import { money } from "../../lib/http";

export type ManagedRecord = Product & {
  category: Category;
  agent: Agent | null;
  revision: ProductRevision | null;
};

export function toManagedProduct(product: ManagedRecord) {
  return {
    id: product.id,
    slug: product.slug,
    owner: product.sellerType === "AGENT" ? ("agent" as const) : ("platform" as const),
    agent: product.agent?.businessName,
    name: product.name,
    price: money(product.price),
    stock: product.stock,
    category: product.category.name,
    brand: product.brand,
    description: product.description,
    status: labelOf(productLabel, product.status),
    submittedAt: product.submittedAt?.toISOString(),
    reason: product.reason ?? undefined,
    revision: product.revision
      ? {
          name: product.revision.name,
          summary: product.revision.summary,
          price: money(product.revision.price),
        }
      : undefined,
  };
}
