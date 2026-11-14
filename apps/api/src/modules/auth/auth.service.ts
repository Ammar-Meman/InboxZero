import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { AppError, conflict } from "../../lib/errors";
import type { LoginInput, RegisterInput } from "./auth.schemas";

const BCRYPT_ROUNDS = 12;

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
};

export function signAccessToken(userId: string): string {
  const options: SignOptions = {
    subject: userId,
    expiresIn: env.JWT_EXPIRES_IN as unknown as SignOptions["expiresIn"],
  };
  return jwt.sign({}, env.JWT_SECRET, options);
}

export async function register(input: RegisterInput): Promise<PublicUser> {
  if (!env.REGISTRATION_ENABLED) {
    throw new AppError(403, "REGISTRATION_DISABLED", "Registration is currently disabled");
  }

  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw conflict("EMAIL_TAKEN", "An account with this email already exists");
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  return prisma.user.create({
    data: { name: input.name, email: input.email, passwordHash },
    select: { id: true, name: true, email: true, createdAt: true },
  });
}

export async function login(
  input: LoginInput,
): Promise<{ accessToken: string; user: { id: string; name: string; email: string } }> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });

  // Same error for unknown email and wrong password: never reveal which.
  const passwordMatches = user ? await bcrypt.compare(input.password, user.passwordHash) : false;

  if (!user || !passwordMatches) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }

  return {
    accessToken: signAccessToken(user.id),
    user: { id: user.id, name: user.name, email: user.email },
  };
}
