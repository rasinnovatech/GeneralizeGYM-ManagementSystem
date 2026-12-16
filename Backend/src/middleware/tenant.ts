import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { errors } from '../utils/errors.js';
import { DEFAULT_GYM_ID } from '../utils/tenant.js';

/**
 * The older screens and APIs (`/api/ops`, `/api/ai`, ID-document review) were built before
 * gyms existed and are not separated by gym. Until they are, only the original gym may use
 * them, so a newer gym can never read another gym's data through them.
 * Requests with no valid session pass through, and the route's own `authenticate` rejects them.
 */
export function defaultGymOnly(req: Request, _res: Response, next: NextFunction): void {
  const token = req.cookies?.access_token;
  if (typeof token !== 'string' || token.trim() === '') return next();
  let gymId: string | undefined;
  try {
    gymId = (jwt.verify(token, env.JWT_ACCESS_SECRET) as { gymId?: string }).gymId;
  } catch {
    return next();
  }
  if ((gymId ?? DEFAULT_GYM_ID) !== DEFAULT_GYM_ID) {
    return next(errors.forbidden('This feature is not available for your gym yet.'));
  }
  next();
}
