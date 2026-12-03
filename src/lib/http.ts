import type { Response } from "express";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "ERROR",
    public details?: unknown,
  ) {
    super(message);
  }
}

export function sendData<T>(res: Response, data: T, status = 200) {
  res.status(status).json({ data });
}

export function money(value: { toNumber(): number } | number | null | undefined) {
  if (value == null) return 0;
  return typeof value === "number" ? value : value.toNumber();
}

export function dayStamp(value: Date) {
  return value.toISOString().slice(0, 10);
}
