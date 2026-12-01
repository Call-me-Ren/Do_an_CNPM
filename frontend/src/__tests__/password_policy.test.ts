import { beforeEach, describe, expect, it } from 'vitest';
import {
  getDemoPassword,
  isDemoPasswordExpired,
  updateDemoPassword,
} from '../shared/utils/passwordPolicy';

describe('passwordPolicy (Demo Mode)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('mặc định dùng admin123 và chưa hết hạn khi mới khởi tạo', () => {
    expect(getDemoPassword()).toBe('admin123');
    expect(isDemoPasswordExpired(90)).toBe(false);
  });

  it('báo hết hạn khi quá số ngày quy định', () => {
    const past = Date.now() - 91 * 86_400_000;
    localStorage.setItem('museum_admin_password_changed_at', String(past));
    expect(isDemoPasswordExpired(90)).toBe(true);
  });

  it('cập nhật mật khẩu mới và reset mốc thời gian đổi mật khẩu', () => {
    const past = Date.now() - 91 * 86_400_000;
    localStorage.setItem('museum_admin_password_changed_at', String(past));
    expect(isDemoPasswordExpired(90)).toBe(true);

    updateDemoPassword('newSecret2026');
    expect(getDemoPassword()).toBe('newSecret2026');
    expect(isDemoPasswordExpired(90)).toBe(false);
  });
});
