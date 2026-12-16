import { Router, type Response } from 'express';
import { authenticate, authorize, type AuthRequest } from '../middleware/auth.js';
import { asyncHandler, validate } from '../middleware/error.js';
import { errors } from '../utils/errors.js';
import * as response from '../utils/response.js';
import * as gym from '../services/gym.service.js';
import * as photos from '../services/photo.service.js';
import {
  createMemberSchema,
  updateMemberSchema,
  recordPaymentSchema,
  createTrainerSchema,
  resetPasswordSchema,
  checkInSchema,
  createExpenseSchema,
  photoSchema,
  updateTrainerSchema,
} from '../validators/gym.validator.js';

const router = Router();
router.use(authenticate);

const staff = authorize('admin', 'manager');
const actorOf = (req: AuthRequest): gym.Actor => ({ id: req.user!.id, label: `${req.user!.fullName} (${req.user!.role})`, gymId: req.user!.gymId });
const gymOf = (req: AuthRequest): string => req.user!.gymId;
const idParam = (req: AuthRequest): string => {
  const id = req.params.id;
  if (!id) throw errors.badRequest('Missing id');
  return String(id);
};
const ok = (res: Response, data: unknown, message?: string, status = 200) =>
  res.status(status).json(response.success(data, message));

// Member self-service (digital card)
router.get('/me', authorize('member'), asyncHandler(async (req: AuthRequest, res) => ok(res, await gym.getMyCard(gymOf(req), req.user!.id))));

router.post('/me/photo', authorize('member', 'trainer'), validate(photoSchema), asyncHandler(async (req: AuthRequest, res) => {
  await photos.addOwnPhoto(req.user!.id, req.body.photo, actorOf(req));
  ok(res, null, 'Photo saved', 201);
}));

// Only the admin may change a member's or trainer's details and photo.
router.put('/people/:id/photo', authorize('admin'), validate(photoSchema), asyncHandler(async (req: AuthRequest, res) => {
  await photos.setPhoto(idParam(req), req.body.photo, actorOf(req));
  ok(res, null, 'Photo saved');
}));
router.get('/trainers/:id', authorize('admin'), asyncHandler(async (req: AuthRequest, res) => ok(res, await gym.getTrainer(gymOf(req), idParam(req)))));
router.patch('/trainers/:id', authorize('admin'), validate(updateTrainerSchema), asyncHandler(async (req: AuthRequest, res) =>
  ok(res, await gym.updateTrainer(idParam(req), req.body, actorOf(req)), 'Trainer updated')));

// Admin / front desk
router.get('/dashboard', staff, asyncHandler(async (req: AuthRequest, res) => ok(res, await gym.getDashboard(gymOf(req)))));

router.get('/members', staff, asyncHandler(async (req: AuthRequest, res) => {
  const { search, feeStatus, trainerId } = req.query as Record<string, string | undefined>;
  ok(res, await gym.listMembers(gymOf(req), { search, feeStatus, trainerId }));
}));
router.post('/members', staff, validate(createMemberSchema), asyncHandler(async (req: AuthRequest, res) =>
  ok(res, await gym.createMember(req.body, actorOf(req)), 'Member admitted', 201)));
router.get('/members/:id', staff, asyncHandler(async (req: AuthRequest, res) => ok(res, await gym.getMember(gymOf(req), idParam(req)))));
router.patch('/members/:id', authorize('admin'), validate(updateMemberSchema), asyncHandler(async (req: AuthRequest, res) =>
  ok(res, await gym.updateMember(idParam(req), req.body, actorOf(req)), 'Member updated')));
router.post('/members/:id/payments', staff, validate(recordPaymentSchema), asyncHandler(async (req: AuthRequest, res) => {
  const result = await gym.recordPayment(idParam(req), req.body, actorOf(req));
  ok(res, result, 'Payment recorded', 201);
}));

router.post('/members/:id/reset-password', staff, validate(resetPasswordSchema), asyncHandler(async (req: AuthRequest, res) => {
  await gym.resetMemberPassword(idParam(req), req.body.password, actorOf(req));
  ok(res, null, 'Password reset');
}));
router.get('/payments/:id/receipt', staff, asyncHandler(async (req: AuthRequest, res) => ok(res, await gym.getReceipt(gymOf(req), idParam(req)))));

router.post('/checkin', staff, validate(checkInSchema), asyncHandler(async (req: AuthRequest, res) =>
  ok(res, await gym.checkInMember(req.body.code, actorOf(req)))));
router.get('/checkin/today', staff, asyncHandler(async (req: AuthRequest, res) => ok(res, await gym.listTodayAttendance(gymOf(req)))));

router.get('/expenses', authorize('admin'), asyncHandler(async (req: AuthRequest, res) => ok(res, await gym.listExpenses(gymOf(req)))));
router.post('/expenses', authorize('admin'), validate(createExpenseSchema), asyncHandler(async (req: AuthRequest, res) =>
  ok(res, await gym.createExpense(req.body, actorOf(req)), 'Expense recorded', 201)));
router.delete('/expenses/:id', authorize('admin'), asyncHandler(async (req: AuthRequest, res) => {
  await gym.deleteExpense(idParam(req), actorOf(req));
  ok(res, null, 'Expense deleted');
}));

router.get('/payments', staff, asyncHandler(async (req: AuthRequest, res) => ok(res, await gym.listPayments(gymOf(req), { limit: 1000 }))));

router.get('/trainers', staff, asyncHandler(async (req: AuthRequest, res) => ok(res, await gym.listTrainers(gymOf(req)))));
router.post('/trainers', authorize('admin'), validate(createTrainerSchema), asyncHandler(async (req: AuthRequest, res) =>
  ok(res, await gym.createTrainer(req.body, actorOf(req)), 'Trainer added', 201)));

router.get('/reminders', staff, asyncHandler(async (req: AuthRequest, res) => ok(res, await gym.listReminders(gymOf(req)))));
router.post('/reminders/:id/sent', staff, asyncHandler(async (req: AuthRequest, res) => {
  await gym.logReminder(idParam(req), actorOf(req));
  ok(res, null, 'Reminder logged');
}));

export default router;
