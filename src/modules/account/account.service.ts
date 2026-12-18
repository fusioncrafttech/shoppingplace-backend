import { Role } from "../../domain/statuses";
import { HttpError } from "../../lib/http";
import { prisma } from "../../lib/prisma";
import { orderInclude, toParentOrder } from "../orders/order.serializer";

async function customerFor(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { customer: true } });
  if (!user || user.role !== Role.CUSTOMER || !user.customer) {
    throw new HttpError(403, "This account action is for customers.", "FORBIDDEN");
  }
  return { user, customer: user.customer };
}

export async function getAccount(userId: string) {
  const { user, customer } = await customerFor(userId);
  const addresses = await prisma.address.findMany({ where: { customerId: customer.id }, orderBy: { createdAt: "asc" } });
  return {
    profile: { name: user.name, email: user.email, phone: user.phone ?? "" },
    addresses: addresses.map((address) => ({
      id: address.id,
      label: address.label,
      name: address.name,
      phone: address.phone,
      lines: address.lines,
    })),
  };
}

export async function updateProfile(userId: string, input: { name: string; email: string; phone: string }) {
  const { user } = await customerFor(userId);
  const email = input.email.toLowerCase();
  if (email !== user.email) {
    const taken = await prisma.user.findUnique({ where: { email } });
    if (taken) throw new HttpError(409, "That email is already registered.", "EMAIL_TAKEN");
  }
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { name: input.name.trim(), email, phone: input.phone.trim() },
  });
  return { name: updated.name, email: updated.email, phone: updated.phone ?? "" };
}

export async function addAddress(userId: string, input: { label: string; name: string; phone: string; lines: string }) {
  const { customer } = await customerFor(userId);
  const address = await prisma.address.create({
    data: {
      customerId: customer.id,
      label: input.label.trim() || "New",
      name: input.name.trim(),
      phone: input.phone.trim(),
      lines: input.lines.trim(),
    },
  });
  return { id: address.id, label: address.label, name: address.name, phone: address.phone, lines: address.lines };
}

export async function removeAddress(userId: string, addressId: string) {
  const { customer } = await customerFor(userId);
  const address = await prisma.address.findFirst({ where: { id: addressId, customerId: customer.id } });
  if (!address) throw new HttpError(404, "Address not found.", "NOT_FOUND");
  await prisma.address.delete({ where: { id: address.id } });
  return { id: address.id };
}

export async function listCustomerOrders(userId: string) {
  const { user, customer } = await customerFor(userId);
  const orders = await prisma.parentOrder.findMany({
    where: {
      captureState: "CAPTURED",
      OR: [{ customerId: customer.id }, { customerEmail: user.email }],
    },
    include: orderInclude,
    orderBy: { placedAt: "desc" },
  });
  return orders.map(toParentOrder);
}

export async function getCustomerOrder(userId: string, orderId: string) {
  const { user, customer } = await customerFor(userId);
  const order = await prisma.parentOrder.findFirst({
    where: {
      id: orderId,
      OR: [{ customerId: customer.id }, { customerEmail: user.email }],
    },
    include: orderInclude,
  });
  if (!order) throw new HttpError(404, "Order not found.", "NOT_FOUND");
  return toParentOrder(order);
}

export async function addReview(
  userId: string,
  slug: string,
  input: { rating: number; title: string; text: string },
) {
  const { user, customer } = await customerFor(userId);
  const product = await prisma.product.findFirst({ where: { slug, listed: true } });
  if (!product) throw new HttpError(404, "Product not found.", "NOT_FOUND");

  const purchased = await prisma.orderLine.findFirst({
    where: {
      productId: product.id,
      child: {
        parent: {
          captureState: "CAPTURED",
          OR: [{ customerId: customer.id }, { customerEmail: user.email }],
        },
      },
    },
  });
  if (!purchased) throw new HttpError(403, "Reviews are open after a captured purchase of this product.", "REVIEW_LOCKED");

  const review = await prisma.review.create({
    data: {
      id: `REV-${Date.now()}`,
      productId: product.id,
      author: user.name,
      rating: input.rating,
      title: input.title.trim(),
      text: input.text.trim(),
      date: new Date(),
    },
  });

  const visible = await prisma.review.findMany({ where: { productId: product.id, hidden: false } });
  const rating = visible.length === 0 ? 0 : visible.reduce((total, item) => total + item.rating, 0) / visible.length;
  await prisma.product.update({
    where: { id: product.id },
    data: { rating, reviewCount: visible.length },
  });

  return {
    id: review.id,
    author: review.author,
    rating: review.rating,
    title: review.title,
    text: review.text,
    date: review.date.toISOString().slice(0, 10),
  };
}
