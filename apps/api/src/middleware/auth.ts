import type { Request, RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { AppError } from "../lib/errors";

export type AuthedRequest = Request & { user: { id: string } };

export const authenticate: RequestHandler = (req, _res, next) => {
  const header = req.header("authorization") ?? "";
  const [scheme, token] = header.split(" ");

  if (!token || scheme?.toLowerCase() !== "bearer") {
    next(new AppError(401, "UNAUTHORIZED", "Missing bearer token"));
    return;
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (typeof payload === "string" || !payload.sub) {
      throw new Error("invalid payload");
    }
    (req as AuthedRequest).user = { id: payload.sub };
    next();
  } catch {
    next(new AppError(401, "UNAUTHORIZED", "Invalid or expired token"));
  }
};
