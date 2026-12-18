import "dotenv/config";
import { z } from "zod";

const unquoted = (value: unknown) =>
  typeof value === "string" ? value.trim().replace(/^["']|["']$/g, "") : value;

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: z.preprocess(unquoted, z.string().min(1)),
  JWT_SECRET: z.preprocess(unquoted, z.string().min(16)),
  JWT_EXPIRES_IN: z.string().min(1).default("7d"),
  CORS_ORIGIN: z.preprocess(unquoted, z.string().min(1).default("http://localhost:3000")),
  NEXT_PUBLIC_SUPABASE_URL: z.preprocess(unquoted, z.string().url()),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.preprocess(unquoted, z.string().min(1)),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n");
  throw new Error(`Invalid environment:\n${issues}`);
}

export const env = parsed.data;

export const corsOrigins = env.CORS_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean);
