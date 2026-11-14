import { z } from "zod";

export const RegisterSchema = z.object({
  name: z.string().trim().min(1, "name is required").max(80),
  email: z.string().trim().toLowerCase().email("must be a valid email"),
  password: z.string().min(10, "password must be at least 10 characters").max(200),
});

export const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email("must be a valid email"),
  password: z.string().min(1, "password is required"),
});

export type RegisterInput = z.infer<typeof RegisterSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
