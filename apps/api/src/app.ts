import express from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { env } from "./config/env";
import { logger } from "./lib/logger";
import { requestId } from "./middleware/requestId";
import { errorHandler, notFound } from "./middleware/errorHandler";
import { healthRouter } from "./modules/health/health.routes";
import { authRouter } from "./modules/auth/auth.routes";
import { accountsRouter } from "./modules/accounts/accounts.routes";
import { syncRouter } from "./modules/sync/sync.routes";
import { emailsRouter } from "./modules/emails/emails.routes";
import { gmailRouter } from "./modules/gmail/gmail.routes";
import { notificationsRouter } from "./modules/notifications/notifications.routes";
import { createPublicRouter } from "./modules/public/public.routes";

export function createApp() {
  const app = express();

  // Do not advertise the framework.
  app.disable("x-powered-by");

  // 1. Give every request an id before anything logs it.
  app.use(requestId);

  // 2. Structured request logs, reusing that same id.
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => (req as unknown as { id: string }).id,
      autoLogging: {
        ignore: (req) =>
          req.url === "/health" || req.url === "/health/ready",
      },
    }),
  );

  app.use(helmet());

  // No cookies are used (the app sends a bearer token), so no credentials needed.
  app.use(cors());

  app.use(express.json({ limit: "100kb" }));

  if (env.PUBLIC_SUPPORT_EMAIL) {
    app.use(createPublicRouter(env.PUBLIC_SUPPORT_EMAIL));
  }
  app.use(healthRouter);
  app.use(authRouter);
  app.use(accountsRouter);
  app.use(syncRouter);
  app.use(emailsRouter);
  app.use(gmailRouter);
  app.use(notificationsRouter);

  // Order matters: 404 for anything unmatched, then the single error funnel.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
