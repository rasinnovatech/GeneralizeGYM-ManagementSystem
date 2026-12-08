import type { NextFunction, Request, Response } from 'express';
import { errors } from '../utils/errors.js';

/** Optional features stay off unless their env variable is exactly "true". */
export const requireFlag = (name: 'ENABLE_SIMULATOR' | 'ALLOW_ONLINE_PURCHASE') =>
  (_req: Request, _res: Response, next: NextFunction): void => {
    next(process.env[name] === 'true' ? undefined : errors.forbidden('This feature is disabled'));
  };
