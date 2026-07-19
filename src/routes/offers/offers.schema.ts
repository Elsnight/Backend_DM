import { z } from 'zod';

export const createOfferSchema = z.object({
  productId: z.string().uuid(),
  branchId: z.string().uuid(),
  offerPrice: z.number().positive().multipleOf(0.01),
  originalPrice: z.number().positive().multipleOf(0.01),
  initialStock: z.number().int().positive(),
  description: z.string().max(500).optional(),
  pickupStart: z.string(),
  pickupEnd: z.string(),
  expiresAt: z.string(),
});

export const updateOfferSchema = z.object({
  offerPrice: z.number().positive().multipleOf(0.01).optional(),
  originalPrice: z.number().positive().multipleOf(0.01).optional(),
  initialStock: z.number().int().positive().optional(),
  availableStock: z.number().int().min(0).optional(),
  description: z.string().max(500).optional(),
  pickupStart: z.string().optional(),
  pickupEnd: z.string().optional(),
  expiresAt: z.string().optional(),
});

export const updateStatusSchema = z.object({
  status: z.enum(['AVAILABLE', 'SOLD_OUT', 'PAUSED', 'EXPIRED']),
});

export const listOffersQuerySchema = z.object({
  categoryId: z.coerce.number().int().positive().optional(),
  branchId: z.string().uuid().optional(),
  status: z.enum(['AVAILABLE', 'SOLD_OUT', 'PAUSED', 'EXPIRED']).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(20),
});

export interface CreateOfferInput extends z.infer<typeof createOfferSchema> {}
export interface UpdateOfferInput extends z.infer<typeof updateOfferSchema> {}
export interface ListOffersQuery extends z.infer<typeof listOffersQuerySchema> {}