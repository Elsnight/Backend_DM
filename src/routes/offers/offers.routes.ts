import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { sendSuccess } from '../../middleware/response';
import * as offersService from './offers.service';
import {
  createOfferSchema,
  updateOfferSchema,
  updateStatusSchema,
  listOffersQuerySchema,
} from './offers.schema';
import { ZodError } from 'zod';
import { sendError } from '../../middleware/response';
import { prisma } from '../../config/database';

const router = Router();

function validate(schema: typeof createOfferSchema | typeof updateOfferSchema | typeof updateStatusSchema) {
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

function validateQuery(schema: typeof listOffersQuerySchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.query = schema.parse(req.query) as any;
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

async function getOfferBranchOwnerId(req: Request): Promise<string | null> {
  const offer = await prisma.foodOffer.findUnique({
    where: { id: req.params.id },
    include: { branch: { select: { businessId: true } } },
  });
  return offer?.branch.businessId || null;
}

router.post(
  '/',
  requireAuth,
  requireRole('MERCHANT'),
  validate(createOfferSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const offer = await offersService.createOffer(req.body as any);
      return sendSuccess(res, offer, 201);
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/',
  validateQuery(listOffersQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await offersService.listOffers(req.query as any);
      return sendSuccess(res, result.data, 200, result.meta);
    } catch (err) {
      next(err);
    }
  },
);

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const offer = await offersService.getOffer(req.params.id);
    return sendSuccess(res, offer);
  } catch (err) {
    next(err);
  }
});

router.put(
  '/:id',
  requireAuth,
  requireRole('MERCHANT'),
  validate(updateOfferSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ownerId = await getOfferBranchOwnerId(req);
      if (ownerId !== req.user?.businessId) {
        return sendError(res, 403, 'RESOURCE_NOT_OWNED', 'You do not own this resource');
      }

      const offer = await offersService.updateOffer(req.params.id, req.body as any);
      return sendSuccess(res, offer);
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/:id/status',
  requireAuth,
  requireRole('MERCHANT'),
  validate(updateStatusSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ownerId = await getOfferBranchOwnerId(req);
      if (ownerId !== req.user?.businessId) {
        return sendError(res, 403, 'RESOURCE_NOT_OWNED', 'You do not own this resource');
      }

      const offer = await offersService.updateOfferStatus(req.params.id, req.body.status);
      return sendSuccess(res, offer);
    } catch (err) {
      next(err);
    }
  },
);

router.delete(
  '/:id',
  requireAuth,
  requireRole('MERCHANT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ownerId = await getOfferBranchOwnerId(req);
      if (ownerId !== req.user?.businessId) {
        return sendError(res, 403, 'RESOURCE_NOT_OWNED', 'You do not own this resource');
      }

      await offersService.deleteOffer(req.params.id);
      return sendSuccess(res, { message: 'Offer deleted (soft)' });
    } catch (err) {
      next(err);
    }
  },
);

export default router;