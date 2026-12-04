import "dotenv/config";
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().max(65535).default(4000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().default("30d"),
  REGISTRATION_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  TOKEN_ENCRYPTION_KEY: z
    .string()
    .min(1, "TOKEN_ENCRYPTION_KEY is required to store Gmail tokens"),
  GOOGLE_CLIENT_ID: z.string().min(1, "GOOGLE_CLIENT_ID is required"),
  GOOGLE_CLIENT_SECRET: z.string().min(1, "GOOGLE_CLIENT_SECRET is required"),
  GOOGLE_REDIRECT_URI: z.string().url("GOOGLE_REDIRECT_URI must be a full URL"),
  OAUTH_DONE_URL: z.string().url("OAUTH_DONE_URL must be a full URL"),
  PUBLIC_SUPPORT_EMAIL: z.preprocess(
    (value) => value === "" ? undefined : value,
    z.string().email().optional(),
  ),
  PUBSUB_TOPIC: z.string().optional(),
  WEBHOOK_SECRET: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  LOG_LEVEL: z.string().default("info"),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  const lines = parsed.error.issues.map(
    (i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`,
  );
  console.error(
    "\nInvalid environment configuration:\n" +
      lines.join("\n") +
      "\n\nCompare apps/api/.env with apps/api/.env.example\n",
  );
  process.exit(1);
}

export const env = Object.freeze(parsed.data);
export const isProd = env.NODE_ENV === "production";

/** The 32-byte AES key, decoded once at boot. Fails early if it is the wrong size. */
export const encryptionKey: Buffer = (() => {
  const key = Buffer.from(env.TOKEN_ENCRYPTION_KEY, "base64");
  if (key.length !== 32) {
    console.error(
      `\nTOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes (got ${key.length}).\n` +
        `Generate one with: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"\n`,
    );
    process.exit(1);
  }
  return key;
})();
