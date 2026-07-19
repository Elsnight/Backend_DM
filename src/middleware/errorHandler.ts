import { Request, Response, NextFunction } from 'express';
import { AppError } from './errors';
import { sendError } from './response';
import { ZodError } from 'zod';
import { logger } from '../config/logger';

export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    const details = err.errors.map((e) => ({
      path: e.path.join('.'),
      message: e.message,
    }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed', details);
  }

  logger.error({ err, reqId: req.headers['x-request-id'] }, 'Unhandled error');
  return sendError(res, 500, 'INTERNAL_ERROR', 'Internal server error');
}