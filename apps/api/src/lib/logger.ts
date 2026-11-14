import pino from "pino";
import { env, isProd } from "../config/env";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (isProd ? "info" : "debug"),
  base: { service: "inboxzero-api", env: env.NODE_ENV },
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "password",
      "*.password",
      "accessToken",
      "refreshToken",
      "encryptedRefreshToken",
    ],
    censor: "[redacted]",
  },
});
