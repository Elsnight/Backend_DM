import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[a-zA-Z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one digit'),
  name: z.string().min(1, 'Name is required').max(100),
  phone: z.string().optional(),
  roleId: z.number().int().positive().optional(),
});

export const loginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export interface RegisterInput extends z.infer<typeof registerSchema> {}
export interface LoginInput extends z.infer<typeof loginSchema> {}
export interface RefreshInput extends z.infer<typeof refreshSchema> {}