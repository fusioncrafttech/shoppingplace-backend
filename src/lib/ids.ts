import { randomBytes } from "crypto";

export function publicId(prefix: string, size = 5) {
  const max = 10 ** size;
  const value = Number.parseInt(randomBytes(4).toString("hex"), 16) % max;
  return `${prefix}-${String(value).padStart(size, "0")}`;
}

export function slugify(value: string) {
  const slug = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || `item-${randomBytes(3).toString("hex")}`;
}

export function roundPaise(amount: number) {
  return Math.round(amount * 100) / 100;
}

export function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function dayOnly(date = new Date()) {
  return date.toISOString().slice(0, 10);
}
