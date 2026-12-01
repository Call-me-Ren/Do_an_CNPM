import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAdminAuthStore } from '../../shared/stores/adminAuthStore';
import { http, apiEnabled, isNetworkError } from '../../shared/services/http';
import { ShieldCheck, Lock, User, AlertCircle, ArrowLeft, Clock, KeyRound } from 'lucide-react';
import {
  getLockRemainingMs,
  getAttemptsLeft,
  registerFailedAttempt,
  resetLoginLock,
} from '../../shared/utils/loginLock';
import {
  PASSWORD_MAX_AGE_DAYS,
  getDemoPassword,
  isDemoPasswordExpired,
  updateDemoPassword,
} from '../../shared/utils/passwordPolicy';

interface PendingPasswordChange {
  mode: 'backend' | 'demo';
  tempToken?: string;
  maxAgeDays: number;
}

export const AdminLoginView: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendingChange, setPendingChange] = useState<PendingPasswordChange | null>(null);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);
  const [lockRemainingSec, setLockRemainingSec] = useState<number>(() =>
    Math.ceil(getLockRemainingMs() / 1000)
  );
  const { login, isAuthenticated } = useAdminAuthStore();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (isAuthenticated()) {
      navigate('/admin', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    if (lockRemainingSec <= 0) return;
    const timer = setInterval(() => {
      const sec = Math.ceil(getLockRemainingMs() / 1000);
      setLockRemainingSec(sec);
      if (sec <= 0) {
        clearInterval(timer);
        setError(null);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [lockRemainingSec]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const remaining = getLockRemainingMs();
    if (remaining > 0) {
      setLockRemainingSec(Math.ceil(remaining / 1000));
      return;
    }

    // Đăng nhập qua back-end (JWT + khoá tài khoản phía server). Nếu không kết nối được -> chế độ demo.
    if (apiEnabled) {
      try {
        const res = await http.post<{
          mustChangePassword?: boolean;
          passwordMaxAgeDays?: number;
          tempToken?: string;
          token?: string;
          username: string;
          role: string;
        }>('/auth/login', {
          email: username.trim(),
          password,
        });
        resetLoginLock();
        if (res.data.mustChangePassword && res.data.tempToken) {
          setError(null);
          setCurrentPwd(password);
          setNewPwd('');
          setConfirmPwd('');
          setPendingChange({
            mode: 'backend',
            tempToken: res.data.tempToken,
            maxAgeDays: res.data.passwordMaxAgeDays ?? PASSWORD_MAX_AGE_DAYS,
          });
          return;
        }
        if (res.data.token) {
          login(res.data.token, res.data.username, res.data.role);
          navigate('/admin', { replace: true });
          return;
        }
      } catch (err) {
        if (!isNetworkError(err)) {
          const msg = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
          setError(msg || 'Đăng nhập thất bại. Vui lòng thử lại.');
          return;
        }
        // lỗi mạng: tiếp tục xuống đăng nhập demo bên dưới
      }
    }

    if (username.trim() === 'admin@museum.vn' && password === getDemoPassword()) {
      resetLoginLock();
      if (isDemoPasswordExpired()) {
        setError(null);
        setCurrentPwd(password);
        setNewPwd('');
        setConfirmPwd('');
        setPendingChange({
          mode: 'demo',
          maxAgeDays: PASSWORD_MAX_AGE_DAYS,
        });
        return;
      }
      login('mock-jwt-token-xyz-123', 'Quản Trị Viên', 'ADMIN');
      navigate('/admin', { replace: true });
    } else {
      const locked = registerFailedAttempt();
      if (locked) {
        const sec = Math.ceil(getLockRemainingMs() / 1000);
        setLockRemainingSec(sec);
        setError(`Bạn đã nhập sai quá 5 lần. Tài khoản bị tạm khóa trong ${Math.ceil(sec / 60)} phút.`);
      } else {
        const attemptsLeft = getAttemptsLeft();
        setError(`Tên đăng nhập hoặc mật khẩu không chính xác. Còn lại ${attemptsLeft} lần thử trước khi bị khóa tạm thời.`);
      }
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingChange) return;
    setError(null);

    if (newPwd.length < 6) {
      setError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPwd === currentPwd) {
      setError('Mật khẩu mới không được trùng với mật khẩu hiện tại.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setError('Xác nhận mật khẩu mới không khớp.');
      return;
    }

    if (pendingChange.mode === 'backend') {
      setChangingPwd(true);
      try {
        const res = await http.post<{ token: string; username: string; role: string }>(
          '/auth/change-password',
          { currentPassword: currentPwd, newPassword: newPwd },
          { headers: { Authorization: `Bearer ${pendingChange.tempToken}` } }
        );
        setPendingChange(null);
        login(res.data.token, res.data.username, res.data.role);
        navigate('/admin', { replace: true });
      } catch (err) {
        const msg = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
        setError(msg || 'Không thể đổi mật khẩu. Vui lòng thử lại.');
      } finally {
        setChangingPwd(false);
      }
      return;
    }

    if (currentPwd !== getDemoPassword()) {
      setError('Mật khẩu hiện tại không đúng.');
      return;
    }
    updateDemoPassword(newPwd);
    setPendingChange(null);
    login('mock-jwt-token-xyz-123', 'Quản Trị Viên', 'ADMIN');
    navigate('/admin', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Subtle Ambient Glow */}
      <div className="absolute -top-32 -right-32 w-96 h-96 bg-[#ca8a04]/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-white/5 rounded-full blur-3xl pointer-events-none" />

      {/* Return to Visitor Website Button */}
      <div className="w-full max-w-md mb-4 flex items-center relative z-10">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white px-3.5 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-900 border border-slate-800 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại trang tham quan bảo tàng</span>
        </Link>
      </div>

      <div className="relative z-10 bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-3xl p-8 max-w-md w-full shadow-2xl flex flex-col gap-6 text-white">
        <div className="text-center flex flex-col items-center">
          <div className="p-3.5 bg-white/10 border border-white/25 text-white rounded-2xl mb-3 shadow-inner">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">Cổng Quản Trị Hệ Thống</h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">Hệ thống Thuyết minh tự động đa ngôn ngữ</p>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs p-3.5 rounded-xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {pendingChange ? (
          <form onSubmit={handleChangePasswordSubmit} className="flex flex-col gap-4">
            <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs p-3.5 rounded-xl flex items-start gap-2.5">
              <KeyRound className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Mật khẩu của bạn đã quá hạn sử dụng ({pendingChange.maxAgeDays} ngày). Bạn bắt buộc phải đổi mật khẩu mới trước khi vào trang quản trị.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Mật khẩu hiện tại
              </label>
              <input
                type="password"
                value={currentPwd}
                onChange={(e) => setCurrentPwd(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#ca8a04]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Mật khẩu mới (tối thiểu 6 ký tự)
              </label>
              <input
                type="password"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#ca8a04]"
                minLength={6}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Xác nhận mật khẩu mới
              </label>
              <input
                type="password"
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#ca8a04]"
                minLength={6}
                required
              />
            </div>

            <button
              type="submit"
              disabled={changingPwd}
              className="w-full font-semibold py-3 rounded-xl transition shadow-lg mt-1 bg-[#ca8a04] hover:bg-[#eab308] text-stone-950 cursor-pointer disabled:opacity-50"
            >
              {changingPwd ? 'Đang cập nhật mật khẩu...' : 'Đổi mật khẩu & Vào Dashboard'}
            </button>

            <button
              type="button"
              onClick={() => {
                setPendingChange(null);
                setError(null);
                setPassword('');
              }}
              className="w-full text-xs text-slate-400 hover:text-white py-2 transition cursor-pointer"
            >
              Quay lại màn hình đăng nhập
            </button>
          </form>
        ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Email / Tên đăng nhập
            </label>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#ca8a04]"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Mật khẩu
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#ca8a04]"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={lockRemainingSec > 0}
            className={`w-full font-semibold py-3 rounded-xl transition shadow-lg mt-2 flex items-center justify-center gap-2 ${
              lockRemainingSec > 0
                ? 'bg-slate-700 text-slate-400 cursor-not-allowed shadow-none'
                : 'bg-[#ca8a04] hover:bg-[#eab308] text-stone-950 shadow-white/10 cursor-pointer'
            }`}
          >
            {lockRemainingSec > 0 ? (
              <>
                <Clock className="w-4 h-4 animate-spin" />
                <span>
                  Đang khóa tạm ({Math.floor(lockRemainingSec / 60)}:
                  {String(lockRemainingSec % 60).padStart(2, '0')})
                </span>
              </>
            ) : (
              <span>Đăng nhập vào Dashboard</span>
            )}
          </button>
        </form>
        )}
      </div>
    </div>
  );
};
