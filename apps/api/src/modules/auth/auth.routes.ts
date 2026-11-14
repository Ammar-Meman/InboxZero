import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/errors";
import { authenticate, type AuthedRequest } from "../../middleware/auth";
import { LoginSchema, RegisterSchema } from "./auth.schemas";
import { login, register } from "./auth.service";

export const authRouter = Router();

authRouter.post("/auth/register", async (req, res) => {
  const input = RegisterSchema.parse(req.body);
  const user = await register(input);
  res.status(201).json({ user });
});

authRouter.post("/auth/login", async (req, res) => {
  const input = LoginSchema.parse(req.body);
  const result = await login(input);
  res.json(result);
});

authRouter.get("/me", authenticate, async (req, res) => {
  const { id } = (req as AuthedRequest).user;

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, createdAt: true },
  });

  if (!user) {
    throw new AppError(401, "UNAUTHORIZED", "User no longer exists");
  }

  res.json(user);
});
