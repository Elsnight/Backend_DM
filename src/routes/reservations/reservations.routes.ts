import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { sendSuccess } from '../../middleware/response';
import * as reservationsService from './reservations.service';
import { createReservationSchema } from './reservations.schema';
import { ZodError } from 'zod';
import { sendError } from '../../middleware/response';

const router = Router();

function validate(schema: typeof createReservationSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const details = err.errors.map((e) => ({ path: e.path.join('.'), message: e.message }));
        return sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed', details);
      }
      next(err);
    }
  };
}

router.post(
  '/',
  requireAuth,
  requireRole('CONSUMER'),
  validate(createReservationSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reservation = await reservationsService.createReservation(req.user!.sub, req.body as any);
      return sendSuccess(res, reservation, 201);
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/mine',
  requireAuth,
  requireRole('CONSUMER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reservations = await reservationsService.getMyReservations(req.user!.sub);
      return sendSuccess(res, reservations);
    } catch (err) {
      next(err);
    }
  },
);

export default router;