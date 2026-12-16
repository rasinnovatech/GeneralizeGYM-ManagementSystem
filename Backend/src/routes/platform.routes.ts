/** Super admin API (our team). Mounted at /api/platform. */
import { Router, Response, CookieOptions } from 'express';
import { asyncHandler, validate } from '../middleware/error.js';
import { authenticatePlatform, PlatformRequest } from '../middleware/platform-auth.js';
import { loginRateLimiter } from '../middleware/rate-limit.js';
import { env } from '../config/env.js';
import * as response from '../utils/response.js';
import * as platform from '../services/platform.service.js';
import {
  createGymSchema, platformLoginSchema, updateGymSchema,
  type CreateGymInput, type UpdateGymInput,
} from '../validators/platform.validator.js';

const router = Router();

const COOKIE: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
};

const gymId = (req: PlatformRequest): string => String(req.params.id);

router.post('/login', loginRateLimiter, validate(platformLoginSchema), asyncHandler(async (req: PlatformRequest, res: Response) => {
  const { email, password } = req.body as { email: string; password: string };
  const { token, user } = await platform.platformLogin(email, password);
  res.cookie('platform_token', token, { ...COOKIE, maxAge: platform.PLATFORM_COOKIE_MAX_AGE_MS });
  res.json(response.success({ user }, 'Login successful'));
}));

router.post('/logout', (_req, res) => {
  res.clearCookie('platform_token', { ...COOKIE, maxAge: 0 });
  res.json(response.success(null, 'Logged out'));
});

router.use(authenticatePlatform);

router.get('/me', (req: PlatformRequest, res) => {
  res.json(response.success({ user: req.platformUser }));
});

router.get('/gyms', asyncHandler(async (_req: PlatformRequest, res: Response) => {
  res.json(response.success(await platform.listGyms()));
}));

router.post('/gyms', validate(createGymSchema), asyncHandler(async (req: PlatformRequest, res: Response) => {
  const result = await platform.createGym(req.body as CreateGymInput, req.platformUser!);
  res.status(201).json(response.success(result, 'Gym created'));
}));

router.patch('/gyms/:id', validate(updateGymSchema), asyncHandler(async (req: PlatformRequest, res: Response) => {
  await platform.updateGym(gymId(req), req.body as UpdateGymInput, req.platformUser!);
  res.json(response.success(null, 'Gym updated'));
}));

router.post('/gyms/:id/deactivate', asyncHandler(async (req: PlatformRequest, res: Response) => {
  await platform.setGymStatus(gymId(req), 'suspended', req.platformUser!);
  res.json(response.success(null, 'Gym deactivated'));
}));

router.post('/gyms/:id/reactivate', asyncHandler(async (req: PlatformRequest, res: Response) => {
  await platform.setGymStatus(gymId(req), 'active', req.platformUser!);
  res.json(response.success(null, 'Gym reactivated'));
}));

router.post('/gyms/:id/key', asyncHandler(async (req: PlatformRequest, res: Response) => {
  res.json(response.success(await platform.regenerateAdminKey(gymId(req), req.platformUser!), 'New key issued'));
}));

router.delete('/gyms/:id', asyncHandler(async (req: PlatformRequest, res: Response) => {
  await platform.deleteGym(gymId(req), req.platformUser!);
  res.json(response.success(null, 'Gym deleted'));
}));

export default router;
