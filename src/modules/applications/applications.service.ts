import { ApplicationStatus } from "../../domain/statuses";
import { applicationLabel, labelOf } from "../../domain/labels";
import { HttpError } from "../../lib/http";
import { publicId } from "../../lib/ids";
import { prisma } from "../../lib/prisma";

const openStatuses = [ApplicationStatus.SUBMITTED, ApplicationStatus.INFORMATION_REQUESTED];

function toApplication(row: {
  id: string;
  businessName: string;
  contact: string;
  mobile: string;
  email: string;
  city: string;
  state: string;
  description: string;
  gstin: string | null;
  status: string;
  submittedAt: Date;
  reason: string | null;
  categories: { category: string }[];
}) {
  return {
    id: row.id,
    businessName: row.businessName,
    contact: row.contact,
    mobile: row.mobile,
    email: row.email,
    city: row.city,
    state: row.state,
    categories: row.categories.map((item) => item.category),
    description: row.description,
    gstin: row.gstin ?? undefined,
    status: labelOf(applicationLabel, row.status),
    submittedAt: row.submittedAt.toISOString(),
    reason: row.reason ?? undefined,
  };
}

export async function submitApplication(input: {
  businessName: string;
  contact: string;
  mobile: string;
  email: string;
  city: string;
  state: string;
  categories: string[];
  description: string;
  gstin?: string;
  confirmed: boolean;
}) {
  if (!input.confirmed) throw new HttpError(400, "Confirm that the information is accurate.", "CONFIRMATION_REQUIRED");
  const email = input.email.toLowerCase();
  const open = await prisma.agentApplication.findFirst({
    where: { email, status: { in: [...openStatuses] } },
  });
  if (open) {
    throw new HttpError(409, "This email already has an open application. Wait for a decision, or use the request already on file.", "APPLICATION_OPEN");
  }

  const categories = await prisma.category.findMany({ where: { name: { in: input.categories } } });
  if (categories.length !== new Set(input.categories).size) {
    throw new HttpError(400, "Choose categories from the store list.", "INVALID_CATEGORY");
  }

  let id = publicId("APP", 4);
  while (await prisma.agentApplication.findUnique({ where: { id } })) id = publicId("APP", 4);

  const created = await prisma.agentApplication.create({
    data: {
      id,
      businessName: input.businessName.trim(),
      contact: input.contact.trim(),
      mobile: input.mobile.trim(),
      email,
      city: input.city.trim(),
      state: input.state.trim(),
      description: input.description.trim(),
      gstin: input.gstin?.trim() || null,
      status: ApplicationStatus.SUBMITTED,
      submittedAt: new Date(),
      categories: { create: input.categories.map((category) => ({ category })) },
    },
    include: { categories: true },
  });

  return toApplication(created);
}

export async function getApplication(id: string, email: string) {
  const application = await prisma.agentApplication.findUnique({ where: { id }, include: { categories: true } });
  if (!application || application.email !== email.trim().toLowerCase()) {
    throw new HttpError(404, "Application not found.", "NOT_FOUND");
  }
  return toApplication(application);
}

export async function updateApplication(
  id: string,
  input: {
    email: string;
    businessName: string;
    contact: string;
    mobile: string;
    city: string;
    state: string;
    categories: string[];
    description: string;
    gstin?: string;
  },
) {
  const application = await prisma.agentApplication.findUnique({ where: { id }, include: { categories: true } });
  if (!application) throw new HttpError(404, "Application not found.", "NOT_FOUND");
  if (application.email !== input.email.toLowerCase()) {
    throw new HttpError(403, "Use the email on the application.", "FORBIDDEN");
  }
  if (application.status !== ApplicationStatus.INFORMATION_REQUESTED) {
    throw new HttpError(409, "Only an application waiting on information can be updated.", "NOT_EDITABLE");
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.applicationCategory.deleteMany({ where: { applicationId: id } });
    return tx.agentApplication.update({
      where: { id },
      data: {
        businessName: input.businessName.trim(),
        contact: input.contact.trim(),
        mobile: input.mobile.trim(),
        city: input.city.trim(),
        state: input.state.trim(),
        description: input.description.trim(),
        gstin: input.gstin?.trim() || null,
        status: ApplicationStatus.SUBMITTED,
        submittedAt: new Date(),
        categories: { create: input.categories.map((category) => ({ category })) },
      },
      include: { categories: true },
    });
  });

  return toApplication(updated);
}

export { toApplication };
