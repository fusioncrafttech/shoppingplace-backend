import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { HttpError } from "../lib/http";

export type AuthToken = {
  sub: string;
  role: string;
  email: string;
};

declare global {
  namespace Express {
    interface Request {
      auth?: AuthToken;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.header("authorization");
  if (!header?.startsWith("Bearer ")) {
    next(new HttpError(401, "Sign in to continue.", "UNAUTHENTICATED"));
    return;
  }

  try {
    const payload = jwt.verify(header.slice("Bearer ".length), env.JWT_SECRET);
    if (typeof payload === "string" || typeof payload.sub !== "string" || typeof payload.role !== "string") {
      next(new HttpError(401, "Sign in to continue.", "UNAUTHENTICATED"));
      return;
    }
    req.auth = {
      sub: payload.sub,
      role: payload.role,
      email: typeof payload.email === "string" ? payload.email : "",
    };
    next();
  } catch {
    next(new HttpError(401, "Sign in to continue.", "UNAUTHENTICATED"));
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.header("authorization");
  if (!header?.startsWith("Bearer ")) {
    next();
    return;
  }
  authenticate(req, _res, next);
}

export function requireRole(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      next(new HttpError(401, "Sign in to continue.", "UNAUTHENTICATED"));
      return;
    }
    if (!roles.includes(req.auth.role)) {
      next(new HttpError(403, "You do not have access to this.", "FORBIDDEN"));
      return;
    }
    next();
  };
}
