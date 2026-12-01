import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { MulterError } from 'multer';
import { ZodError, type ZodType, type ZodTypeDef } from 'zod';
import { env } from '../config/env.js';

export interface AuthPayload {
  sub: number;
  email: string;
  name: string;
  role: string;
  scope?: 'admin' | 'change_password';
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function signToken(p: AuthPayload): string {
  return jwt.sign({ ...p, scope: 'admin' }, env.jwtSecret, { expiresIn: env.jwtExpiresIn } as jwt.SignOptions);
}

export function signTempPasswordToken(p: AuthPayload): string {
  return jwt.sign({ ...p, scope: 'change_password' }, env.jwtSecret, { expiresIn: '15m' } as jwt.SignOptions);
}

function verifyBearer(req: Request): AuthPayload {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw new HttpError(401, 'Thiếu token xác thực');
  try {
    return jwt.verify(token, env.jwtSecret) as unknown as AuthPayload;
  } catch {
    throw new HttpError(401, 'Token không hợp lệ hoặc đã hết hạn');
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  try {
    const payload = verifyBearer(req);
    if (payload.role !== 'ADMIN') return next(new HttpError(403, 'Không đủ quyền'));
    if (payload.scope === 'change_password') {
      return next(new HttpError(403, 'Mật khẩu đã hết hạn, vui lòng đổi mật khẩu trước khi truy cập'));
    }
    (req as Request & { user?: AuthPayload }).user = payload;
    next();
  } catch (err) {
    next(err);
  }
}

export function requirePasswordChangeAuth(req: Request, _res: Response, next: NextFunction): void {
  try {
    const payload = verifyBearer(req);
    if (payload.role !== 'ADMIN') return next(new HttpError(403, 'Không đủ quyền'));
    (req as Request & { user?: AuthPayload }).user = payload;
    next();
  } catch (err) {
    next(err);
  }
}

export function validate<T>(schema: ZodType<T, ZodTypeDef, unknown>, data: unknown): T {
  return schema.parse(data);
}

export function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
  } else if (err instanceof ZodError) {
    res.status(400).json({ error: 'Dữ liệu không hợp lệ', details: err.issues });
  } else if (err instanceof MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'Tệp tải lên vượt quá dung lượng cho phép' });
      return;
    }
    res.status(400).json({ error: 'Lỗi tải tệp lên', details: err.message });
  } else {
    console.error('[error]', err);
    res.status(500).json({ error: 'Lỗi máy chủ nội bộ' });
  }
}
