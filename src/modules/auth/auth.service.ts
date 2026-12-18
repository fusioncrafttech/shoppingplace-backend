import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../../config/env";
import { AccountStatus, PayoutMode, Role, publicRole } from "../../domain/statuses";
import { HttpError } from "../../lib/http";
import { prisma } from "../../lib/prisma";

const tokenOptions = { expiresIn: env.JWT_EXPIRES_IN } as jwt.SignOptions;

export function hashActivationToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function newActivationToken() {
  return randomBytes(24).toString("hex");
}

function signUser(user: { id: string; role: string; email: string }) {
  return jwt.sign({ sub: user.id, role: user.role, email: user.email }, env.JWT_SECRET, tokenOptions);
}

async function publicUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { customer: true, agent: true },
  });
  if (!user) throw new HttpError(401, "Sign in to continue.", "UNAUTHENTICATED");
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    role: publicRole(user.role),
    customerId: user.customer?.id ?? null,
    agentId: user.agent?.id ?? null,
    businessName: user.agent?.businessName ?? null,
    accountStatus: user.agent?.status ?? null,
  };
}

export async function registerCustomer(input: { name: string; email: string; password: string; phone?: string }) {
  const email = input.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new HttpError(409, "That email is already registered.", "EMAIL_TAKEN");

  const passwordHash = await bcrypt.hash(input.password, 10);
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      name: input.name.trim(),
      phone: input.phone?.trim() || null,
      role: Role.CUSTOMER,
      customer: { create: {} },
    },
  });

  return { token: signUser(user), user: await publicUser(user.id) };
}

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) throw new HttpError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) throw new HttpError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
  if (user.role === Role.AGENT) {
    const agent = await prisma.agent.findUnique({ where: { userId: user.id } });
    if (!agent || agent.status === AccountStatus.SUSPENDED) {
      throw new HttpError(403, "This agent account is suspended.", "ACCOUNT_SUSPENDED");
    }
    if (agent.status !== AccountStatus.ACTIVE) {
      throw new HttpError(403, "Activate the account from the setup link before signing in.", "PENDING_ACTIVATION");
    }
  }
  return { token: signUser(user), user: await publicUser(user.id) };
}

export async function currentUser(userId: string) {
  return publicUser(userId);
}

function maskedAccount(accountNumber: string) {
  const digits = accountNumber.replace(/\s/g, "");
  const tail = digits.slice(-4);
  return `XXXX ${tail}`;
}

export async function activateAgent(input: {
  token: string;
  password: string;
  contact: string;
  mobile: string;
  email: string;
  acceptTerms: boolean;
  payout:
    | { mode: "BANK"; accountName: string; accountNumber: string; ifsc: string; bankName: string }
    | { mode: "UPI"; upiId: string };
}) {
  if (!input.acceptTerms) {
    throw new HttpError(400, "Accept the vendor terms to activate the account.", "TERMS_REQUIRED");
  }

  const tokenHash = hashActivationToken(input.token.trim());
  const activation = await prisma.activationToken.findUnique({
    where: { tokenHash },
    include: { agent: true },
  });
  if (!activation || activation.usedAt) {
    throw new HttpError(400, "This setup link is invalid or has already been used.", "INVALID_TOKEN");
  }
  if (activation.expiresAt.getTime() < Date.now()) {
    throw new HttpError(400, "This setup link has expired.", "TOKEN_EXPIRED");
  }
  if (activation.agent.userId) {
    throw new HttpError(409, "This account is already activated.", "ALREADY_ACTIVE");
  }

  const email = input.email.toLowerCase();
  const taken = await prisma.user.findUnique({ where: { email } });
  if (taken) throw new HttpError(409, "That email is already registered.", "EMAIL_TAKEN");

  const payout =
    input.payout.mode === "BANK"
      ? {
          payoutMode: PayoutMode.BANK,
          accountName: input.payout.accountName.trim(),
          accountNumber: input.payout.accountNumber.trim(),
          ifsc: input.payout.ifsc.trim().toUpperCase(),
          bankName: input.payout.bankName.trim(),
          upiId: null,
          payoutDetail: `${maskedAccount(input.payout.accountNumber)} · ${input.payout.accountName.trim()}`,
        }
      : {
          payoutMode: PayoutMode.UPI,
          accountName: null,
          accountNumber: null,
          ifsc: null,
          bankName: null,
          upiId: input.payout.upiId.trim(),
          payoutDetail: input.payout.upiId.trim(),
        };

  const passwordHash = await bcrypt.hash(input.password, 10);
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        email,
        passwordHash,
        name: input.contact.trim(),
        phone: input.mobile.trim(),
        role: Role.AGENT,
      },
    });
    await tx.agent.update({
      where: { id: activation.agentId },
      data: {
        userId: created.id,
        contact: input.contact.trim(),
        mobile: input.mobile.trim(),
        email,
        status: AccountStatus.ACTIVE,
        termsAcceptedAt: new Date(),
        ...payout,
      },
    });
    await tx.activationToken.update({
      where: { id: activation.id },
      data: { usedAt: new Date() },
    });
    return created;
  });

  return { token: signUser(user), user: await publicUser(user.id) };
}
