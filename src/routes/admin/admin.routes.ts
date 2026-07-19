import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { sendSuccess } from '../../middleware/response';
import { prisma } from '../../config/database';
import { redis } from '../../config/redis';
import { NotFoundError } from '../../middleware/errors';

const router = Router();

router.patch(
  '/users/:userId/block',
  requireAuth,
  requireRole('ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.params;
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) throw new NotFoundError('User not found');

      await prisma.user.update({
        where: { id: userId },
        data: { status: 'BLOCKED' },
      });

      await redis.del(`user:status:${userId}`);

      return sendSuccess(res, { message: 'User blocked' });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/users/:userId/unblock',
  requireAuth,
  requireRole('ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.params;
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) throw new NotFoundError('User not found');

      await prisma.user.update({
        where: { id: userId },
        data: { status: 'ACTIVE' },
      });

      await redis.del(`user:status:${userId}`);

      return sendSuccess(res, { message: 'User unblocked' });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/businesses/:businessId/approve',
  requireAuth,
  requireRole('ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { businessId } = req.params;
      const business = await prisma.business.findUnique({
        where: { id: businessId },
      });
      if (!business) throw new NotFoundError('Business not found');

      await prisma.business.update({
        where: { id: businessId },
        data: { isApproved: true, isActive: true },
      });

      return sendSuccess(res, { message: 'Business approved' });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/businesses/:businessId/suspend',
  requireAuth,
  requireRole('ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { businessId } = req.params;
      const business = await prisma.business.findUnique({
        where: { id: businessId },
      });
      if (!business) throw new NotFoundError('Business not found');

      await prisma.business.update({
        where: { id: businessId },
        data: { isActive: false },
      });

      return sendSuccess(res, { message: 'Business suspended' });
    } catch (err) {
      next(err);
    }
  },
);

export default router;