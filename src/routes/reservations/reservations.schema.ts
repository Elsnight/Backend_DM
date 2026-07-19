import { z } from 'zod';

export const createReservationSchema = z.object({
  branchId: z.string().uuid(),
  items: z
    .array(
      z.object({
        foodOfferId: z.string().uuid(),
        quantity: z.number().int().positive(),
      }),
    )
    .min(1, 'At least one item is required'),
  notes: z.string().max(500).optional(),
});

export interface CreateReservationInput extends z.infer<typeof createReservationSchema> {}