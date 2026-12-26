import { z } from "zod";

const optional = z
  .string()
  .optional()
  .transform((value) => value || undefined);

export const env = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    DATABASE_URL: z.string().default("file:.data/kindred.db"),
    DATABASE_AUTH_TOKEN: optional,
    UPLOAD_DIR: z.string().default(".data/uploads"),
    MODEL_DIR: z.string().default(".data/models"),
    APP_URL: z.url().default("http://localhost:3000"),
    ADMIN_EMAIL: optional,
    ADMIN_PASSWORD: optional,
    SMTP_URL: optional,
    MAIL_FROM: z.string().default("Kindred <no-reply@example.com>"),
    TRUST_PROXY: z.stringbool().default(false),
  })
  .parse(process.env);
