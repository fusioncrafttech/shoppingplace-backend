import { HttpError, money } from "../../lib/http";
import { prisma } from "../../lib/prisma";
import { catalogInclude, toCatalogProduct, type CatalogProductRecord } from "../catalog/catalog.serializer";

export async function storeHome() {
  const settings = await prisma.storeSettings.findUnique({
    where: { id: "default" },
    include: {
      banners: { orderBy: { position: "asc" } },
      featured: { orderBy: { position: "asc" }, include: { product: { include: catalogInclude } } },
      collections: {
        orderBy: { position: "asc" },
        include: {
          items: { orderBy: { position: "asc" }, include: { product: { include: catalogInclude } } },
        },
      },
    },
  });
  if (!settings) throw new HttpError(500, "Store settings are not configured.", "SETTINGS_MISSING");

  const brandName = settings.brandName;
  return {
    brandName,
    commissionPercent: money(settings.commissionPercent),
    holdDays: settings.holdDays,
    priceThresholdPercent: money(settings.priceThresholdPercent),
    coolingPeriodDays: settings.coolingPeriodDays,
    showOutOfStock: settings.showOutOfStock,
    banners: settings.banners.map((banner) => ({
      id: banner.id,
      eyebrow: banner.eyebrow,
      title: banner.title,
      text: banner.text,
      cta: banner.cta,
      href: banner.href,
      image: banner.image,
      imageAlt: banner.imageAlt,
    })),
    featured: settings.featured
      .filter((item) => item.product.listed)
      .map((item) => toCatalogProduct(item.product as CatalogProductRecord, brandName)),
    collections: settings.collections.map((collection) => ({
      id: collection.id,
      eyebrow: collection.eyebrow,
      title: collection.title,
      products: collection.items
        .filter((item) => item.product.listed)
        .map((item) => toCatalogProduct(item.product as CatalogProductRecord, brandName)),
    })),
    categories: await categories(),
  };
}

export async function subscribeNewsletter(email: string) {
  const normalized = email.trim().toLowerCase();
  const existing = await prisma.newsletterSubscriber.findUnique({ where: { email: normalized } });
  if (existing) return { email: existing.email, alreadySubscribed: true };
  const created = await prisma.newsletterSubscriber.create({ data: { email: normalized } });
  return { email: created.email, alreadySubscribed: false };
}

async function categories() {
  const rows = await prisma.category.findMany({ orderBy: { name: "asc" } });
  return rows.map((category) => ({
    name: category.name,
    blurb: category.blurb,
    image: category.image,
    tint: category.tint,
  }));
}
