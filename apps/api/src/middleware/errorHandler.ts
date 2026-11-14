import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { AppError } from "../lib/errors";
import { logger } from "../lib/logger";
import { isProd } from "../config/env";

export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: `No route for ${req.method} ${req.path}`,
      requestId: req.id,
    },
  });
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (res.headersSent) return;

  if (err instanceof AppError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details === undefined ? {} : { details: err.details }),
        requestId: req.id,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_FAILED",
        message: "Request validation failed",
        details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        requestId: req.id,
      },
    });
    return;
  }

  const maybeBodyError = err as { type?: string };
  if (maybeBodyError?.type === "entity.parse.failed") {
    res.status(400).json({
      error: { code: "VALIDATION_FAILED", message: "Malformed JSON body", requestId: req.id },
    });
    return;
  }

  logger.error({ err, requestId: req.id }, "unhandled error");
  res.status(500).json({
    error: {
      code: "INTERNAL",
      message: isProd ? "Something went wrong" : String((err as Error)?.message ?? err),
      requestId: req.id,
    },
  });
};
