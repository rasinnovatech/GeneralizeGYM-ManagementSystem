import type { NextFunction, Request, Response } from 'express';
import { errors } from '../utils/errors.js';
import { verifyPlatformToken, type PlatformUser } from '../services/platform.service.js';

export interface PlatformRequest extends Request {
  platformUser?: PlatformUser;
}

/** Reads only the `platform_token` cookie, which the gym app's `authenticate` never looks at. */
export function authenticatePlatform(req: PlatformRequest, _res: Response, next: NextFunction): void {
  try {
    const token = req.cookies?.platform_token;
    if (!token || typeof token !== 'string') throw errors.unauthorized('Authentication required');
    req.platformUser = verifyPlatformToken(token);
    next();
  } catch (err) {
    next(err instanceof Error && err.name.includes('Token') ? errors.unauthorized('Session expired') : err);
  }
}
