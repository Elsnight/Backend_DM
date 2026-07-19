import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { prisma } from '../config/database';
import { redis } from '../config/redis';
import { AppError, UnauthorizedError, ForbiddenError } from './errors';
import { sendError } from './response';
import { logger } from '../config/logger';

export interface JwtPayload {
  sub: string;
  role: string;
  businessId?: string;
  iat: number;
  exp: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      throw new UnauthorizedError('TOKEN_MISSING', 'Authentication required');
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      throw new UnauthorizedError('TOKEN_INVALID', 'Invalid token format');
    }

    const token = parts[1];
    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, config.jwt.accessSecret) as JwtPayload;
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) {
        throw new UnauthorizedError('TOKEN_EXPIRED', 'Token has expired');
      }
      throw new UnauthorizedError('TOKEN_INVALID', 'Invalid or tampered token');
    }

    const cacheKey = `user:status:${decoded.sub}`;
    const cachedStatus = await redis.get(cacheKey);

    if (cachedStatus !== null) {
      if (cachedStatus !== 'ACTIVE') {
        throw new ForbiddenError('ACCOUNT_NOT_ACTIVE', 'Account is blocked');
      }
    } else {
      const user = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: { status: true },
      });

      if (!user) {
        throw new UnauthorizedError('TOKEN_INVALID', 'User no longer exists');
      }

      await redis.setex(cacheKey, config.cache.userStatusTtl, user.status);

      if (user.status !== 'ACTIVE') {
        throw new ForbiddenError('ACCOUNT_NOT_ACTIVE', 'Account is blocked');
      }
    }

    req.user = decoded;
    next();
  } catch (err) {
    if (err instanceof AppError) {
      return sendError(res, err.statusCode, err.code, err.message, err.details);
    }
    logger.error({ err }, 'Auth middleware error');
    return sendError(res, 500, 'INTERNAL_ERROR', 'Internal server error');
  }
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return sendError(res, 403, 'ROLE_NOT_ALLOWED', 'You do not have permission');
    }
    next();
  };
}

export function requireOwnership(getResourceOwnerId: (req: Request) => Promise<string | null>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ownerId = await getResourceOwnerId(req);
      if (!ownerId || ownerId !== req.user?.businessId) {
        return sendError(res, 403, 'RESOURCE_NOT_OWNED', 'You do not own this resource');
      }
      next();
    } catch (err) {
      if (err instanceof AppError) throw err;
      return sendError(res, 500, 'INTERNAL_ERROR', 'Internal server error');
    }
  };
}