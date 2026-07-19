import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { sendSuccess } from '../../middleware/response';
import { prisma } from '../../config/database';
import { NotFoundError, BadRequestError } from '../../middleware/errors';
import { getQueue } from '../../workers/notifications.worker';
import crypto from 'crypto';

const router = Router();

router.post(
  '/confirm',
  requireAuth,
  requireRole('CONSUMER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { reservationId, method } = req.body;

      if (!reservationId || !method) {
        throw new BadRequestError('reservationId and method are required');
      }

      const reservation = await prisma.reservation.findUnique({
        where: { id: reservationId },
        include: {
          payments: {
            where: { status: 'APPROVED' },
            take: 1,
          },
        },
      });

      if (!reservation) throw new NotFoundError('Reservation not found');

      if (reservation.payments.length > 0) {
        throw new BadRequestError('Reservation already has an approved payment');
      }

      if (reservation.userId !== req.user!.sub) {
        throw new BadRequestError('Reservation does not belong to you');
      }

      const payment = await prisma.payment.create({
        data: {
          reservationId,
          amount: reservation.totalAmount,
          method,
          status: 'APPROVED',
          gatewayRef: crypto.randomUUID(),
        },
      });

      const updated = await prisma.reservation.update({
        where: { id: reservationId },
        data: { status: 'READY_FOR_PICKUP' },
      });

      const notificationsQueue = getQueue();
      await notificationsQueue.add(
        'pickup-code-notification',
        {
          userId: req.user!.sub,
          reservationId,
          pickupCode: reservation.pickupCode,
          email: req.user!.sub,
        },
        {
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
        },
      );

      return sendSuccess(res, {
        payment,
        reservation: updated,
        notificationEnqueued: true,
      });
    } catch (err) {
      next(err);
    }
  },
);

export default router;