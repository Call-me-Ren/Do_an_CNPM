import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { signTempPasswordToken, signToken } from '../middleware/auth.js';
import { isPasswordExpired } from '../routes/auth.js';

const app = createApp();

describe('API (không cần DB)', () => {
  it('404 cho endpoint không tồn tại', async () => {
    const res = await request(app).get('/api/khong-co');
    expect(res.status).toBe(404);
  });

  it('login thiếu dữ liệu -> 400', async () => {
    const res = await request(app).post('/api/auth/login').send({});
    expect(res.status).toBe(400);
  });

  it('route admin không có token -> 401', async () => {
    const res = await request(app).get('/api/sessions/active');
    expect(res.status).toBe(401);
  });

  it('token sai -> 401', async () => {
    const res = await request(app).delete('/api/artifacts/X').set('Authorization', 'Bearer abc');
    expect(res.status).toBe(401);
  });

  it('token không phải ADMIN -> 403', async () => {
    const token = signToken({ sub: 1, email: 'a@b.c', name: 'x', role: 'USER' });
    const res = await request(app).get('/api/sessions/active').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it('/auth/me với token admin hợp lệ -> 200', async () => {
    const token = signToken({ sub: 1, email: 'a@b.c', name: 'Admin', role: 'ADMIN' });
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.username).toBe('Admin');
  });

  it('tạo hiện vật với body sai -> 400', async () => {
    const token = signToken({ sub: 1, email: 'a@b.c', name: 'Admin', role: 'ADMIN' });
    const res = await request(app).post('/api/artifacts').set('Authorization', `Bearer ${token}`).send({ id: 'X' });
    expect(res.status).toBe(400);
  });

  it('dịch thuật tự động /api/translate -> 200', async () => {
    const res = await request(app).post('/api/translate').send({
      text: 'Bảo tàng',
      from: 'vi',
      to: 'en',
    });
    expect(res.status).toBe(200);
    expect(res.body.translatedText).toBeDefined();
  });

  it('upload ảnh vượt quá 10MB -> 413', async () => {
    const token = signToken({ sub: 1, email: 'a@b.c', name: 'Admin', role: 'ADMIN' });
    const oversized = Buffer.alloc(10 * 1024 * 1024 + 1024, 0xff);
    const res = await request(app)
      .post('/api/uploads/image')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', oversized, { filename: 'too-large.png', contentType: 'image/png' });
    expect(res.status).toBe(413);
    expect(res.body.error).toContain('vượt quá dung lượng');
  });

  it('GET /api/health trả về đầy đủ cấu trúc checks (database, uploads, memory)', async () => {
    const res = await request(app).get('/api/health');
    expect([200, 503]).toContain(res.status);
    expect(typeof res.body.uptimeSec).toBe('number');
    expect(typeof res.body.timestamp).toBe('number');
    expect(res.body.checks).toBeDefined();
    expect(['up', 'down']).toContain(res.body.checks.database.status);
    expect(['up', 'down']).toContain(res.body.checks.uploads.status);
    expect(typeof res.body.checks.memory.rssMB).toBe('number');
    expect(typeof res.body.checks.memory.heapUsedMB).toBe('number');
  });

  it('tempToken hết hạn mật khẩu bị chặn 403 trên route admin', async () => {
    const tempToken = signTempPasswordToken({ sub: 1, email: 'a@b.c', name: 'Admin', role: 'ADMIN' });
    const res = await request(app).get('/api/sessions/active').set('Authorization', `Bearer ${tempToken}`);
    expect(res.status).toBe(403);
    expect(res.body.error).toContain('đổi mật khẩu');
  });

  it('isPasswordExpired kiểm tra đúng hạn 90 ngày', () => {
    expect(isPasswordExpired(null, 90)).toBe(true);
    expect(isPasswordExpired(new Date(), 90)).toBe(false);
    const oldDate = new Date(Date.now() - 91 * 86_400_000);
    expect(isPasswordExpired(oldDate, 90)).toBe(true);
    expect(isPasswordExpired(oldDate, 0)).toBe(false);
  });
});
