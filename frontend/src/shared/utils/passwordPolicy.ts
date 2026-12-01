const KEY_DEMO_PASSWORD = 'museum_admin_demo_password';
const KEY_DEMO_CHANGED_AT = 'museum_admin_password_changed_at';

const envMaxAge = Number(import.meta.env?.VITE_PASSWORD_MAX_AGE_DAYS);
export const PASSWORD_MAX_AGE_DAYS =
  Number.isFinite(envMaxAge) && envMaxAge > 0 ? envMaxAge : 90;

export function getDemoPassword(): string {
  if (typeof window === 'undefined') return 'admin123';
  return localStorage.getItem(KEY_DEMO_PASSWORD) || 'admin123';
}

export function getDemoPasswordChangedAt(): number {
  if (typeof window === 'undefined') return Date.now();
  const raw = localStorage.getItem(KEY_DEMO_CHANGED_AT);
  const parsed = raw ? Number(raw) : NaN;
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  const now = Date.now();
  localStorage.setItem(KEY_DEMO_CHANGED_AT, String(now));
  return now;
}

export function isDemoPasswordExpired(
  maxAgeDays: number = PASSWORD_MAX_AGE_DAYS,
  nowMs: number = Date.now()
): boolean {
  if (maxAgeDays <= 0) return false;
  const changedAt = getDemoPasswordChangedAt();
  return nowMs - changedAt >= maxAgeDays * 86_400_000;
}

export function updateDemoPassword(newPassword: string, nowMs: number = Date.now()): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(KEY_DEMO_PASSWORD, newPassword);
  localStorage.setItem(KEY_DEMO_CHANGED_AT, String(nowMs));
}
