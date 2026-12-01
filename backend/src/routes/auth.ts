import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { env } from '../config/env.js';
import {
  asyncHandler,
  HttpError,
  requireAdmin,
  requirePasswordChangeAuth,
  signTempPasswordToken,
  signToken,
  validate,
  type AuthPayload,
} from '../middleware/auth.js';
import {
  findAdminByEmail,
  recordLoginFailure,
  resetLoginFailures,
  updateAdminPassword,
} from '../repositories/adminRepo.js';

const MAX_ATTEMPTS = 5;
const LOCK_MS = 60_000;

export function isPasswordExpired(passwordChangedAt: Date | string | null | undefined, maxAgeDays: number): boolean {
  if (maxAgeDays <= 0) return false;
  if (!passwordChangedAt) return true;
  const changedMs = new Date(passwordChangedAt).getTime();
  if (Number.isNaN(changedMs)) return true;
  return Date.now() - changedMs >= maxAgeDays * 86_400_000;
}

const loginSchema = z.object({ email: z.string().min(1).max(200), password: z.string().min(1).max(200) });
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(6, 'Mật khẩu mới phải có ít nhất 6 ký tự').max(200),
});

export const authRouter = Router();

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = validate(loginSchema, req.body);
    const admin = await findAdminByEmail(email.trim());
    if (admin?.LockedUntil && new Date(admin.LockedUntil).getTime() > Date.now()) {
      const sec = Math.ceil((new Date(admin.LockedUntil).getTime() - Date.now()) / 1000);
      throw new HttpError(429, `Tài khoản bị khoá tạm thời, thử lại sau ${sec}s`);
    }
    const ok = admin ? await bcrypt.compare(password, admin.PasswordHash) : false;
    if (!admin || !ok) {
      if (admin) await recordLoginFailure(admin.Id, MAX_ATTEMPTS, LOCK_MS);
      throw new HttpError(401, 'Email hoặc mật khẩu không đúng');
    }
    await resetLoginFailures(admin.Id);
    const payload: AuthPayload = { sub: admin.Id, email: admin.Email, name: admin.DisplayName, role: admin.Role };
    if (isPasswordExpired(admin.PasswordChangedAt, env.passwordMaxAgeDays)) {
      res.json({
        mustChangePassword: true,
        passwordMaxAgeDays: env.passwordMaxAgeDays,
        tempToken: signTempPasswordToken(payload),
        username: admin.DisplayName,
        role: admin.Role,
      });
      return;
    }
    res.json({ mustChangePassword: false, token: signToken(payload), username: admin.DisplayName, role: admin.Role });
  })
);

authRouter.post(
  '/change-password',
  requirePasswordChangeAuth,
  asyncHandler(async (req, res) => {
    const u = (req as typeof req & { user?: AuthPayload }).user!;
    const { currentPassword, newPassword } = validate(changePasswordSchema, req.body);
    if (currentPassword === newPassword) {
      throw new HttpError(400, 'Mật khẩu mới không được trùng với mật khẩu hiện tại');
    }
    const admin = await findAdminByEmail(u.email);
    if (!admin) throw new HttpError(404, 'Không tìm thấy tài khoản quản trị');
    const ok = await bcrypt.compare(currentPassword, admin.PasswordHash);
    if (!ok) {
      throw new HttpError(401, 'Mật khẩu hiện tại không đúng');
    }
    const newHash = await bcrypt.hash(newPassword, 10);
    await updateAdminPassword(admin.Id, newHash);
    const payload: AuthPayload = { sub: admin.Id, email: admin.Email, name: admin.DisplayName, role: admin.Role };
    res.json({ token: signToken(payload), username: admin.DisplayName, role: admin.Role });
  })
);

authRouter.get('/me', requireAdmin, (req, res) => {
  const u = (req as typeof req & { user?: AuthPayload }).user!;
  res.json({ email: u.email, username: u.name, role: u.role });
});
