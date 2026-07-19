import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { sendSuccess, sendError } from '../../middleware/response';
import { prisma } from '../../config/database';
import { NotFoundError } from '../../middleware/errors';

const router = Router();

// Lazy loading: profile does NOT include favorite businesses by default.
// The profile endpoint returns only basic user info. Favorites are loaded
// on demand via a separate endpoint. This avoids fetching related data
// that the caller may not need, reducing unnecessary DB load.
router.get(
  '/profile',
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await prisma.user.findUnique({
        where: { id: req.user!.sub },
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          role: { select: { name: true } },
          createdAt: true,
        },
      });

      if (!user) throw new NotFoundError('User not found');
      return sendSuccess(res, user);
    } catch (err) {
      next(err);
    }
  },
);

// Eager loading: this endpoint explicitly fetches favorites with the related
// Business records in a single query. Since the caller navigated to a page
// titled "My Favorites", we know they need the full business data. Eager
// loading avoids lazy N+1 queries and returns everything in one round trip.
router.get(
  '/favorites',
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const favorites = await prisma.favorite.findMany({
        where: { userId: req.user!.sub },
        include: {
          business: {
            select: {
              id: true,
              name: true,
              slug: true,
              address: true,
              phone: true,
              isActive: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const data = favorites.map((f) => ({
        ...f.business,
        favoritedAt: f.createdAt,
      }));

      return sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

export default router;