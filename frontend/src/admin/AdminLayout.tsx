import React, { useState, useEffect } from 'react';
import { Outlet, Link, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { useAdminAuthStore } from '../shared/stores/adminAuthStore';
import { analyticsService } from '../shared/services/analytics';
import {
  LayoutDashboard,
  Package,
  Music,
  Map,
  BarChart3,
  Calendar,
  LogOut,
  ShieldAlert,
  Menu,
  X,
  ArrowLeft
} from 'lucide-react';

export const AdminLayout: React.FC = () => {
  const { username, logout, isAuthenticated } = useAdminAuthStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    analyticsService.removeCurrentSession();
  }, [location.pathname]);

  useEffect(() => {
    const onSyncError = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      setSyncError(detail || 'Không thể đồng bộ dữ liệu lên máy chủ');
    };
    window.addEventListener('museum:sync-error', onSyncError);
    return () => window.removeEventListener('museum:sync-error', onSyncError);
  }, []);

  if (!isAuthenticated()) {
    return <Navigate to="/admin/login" replace />;
  }

  const handleLogout = () => {
    logout();
    navigate('/admin/login', { replace: true });
  };

  const menuItems = [
    { path: '/admin', label: 'Dashboard Trực Quan', icon: LayoutDashboard },
    { path: '/admin/artifacts', label: 'Quản Lý Hiện Vật & QR', icon: Package },
    { path: '/admin/audio', label: 'Tệp Âm Thanh & Sub', icon: Music },
    { path: '/admin/maps', label: 'Sơ Đồ Khu Vực', icon: Map },
    { path: '/admin/sessions', label: 'Quản Lý Phiên', icon: Calendar },
    { path: '/admin/analytics', label: 'Báo Cáo Thống Kê', icon: BarChart3 },
  ];

  const currentMenuItem = menuItems.find((item) => item.path === location.pathname);

  return (
    <div className="h-screen w-full max-w-full overflow-hidden bg-slate-900 text-slate-100 flex flex-col md:flex-row">
      {/* Mobile Top Header (Visible only on mobile screens < md) */}
      <header className="md:hidden bg-slate-950 border-b border-slate-800 px-4 py-3 flex items-center justify-between shrink-0 z-30">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 bg-[#ca8a04] rounded-lg text-stone-950 font-bold">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div>
            <div className="font-extrabold text-white text-xs leading-none">ADMIN PORTAL</div>
            <div className="text-[10px] text-white font-semibold truncate mt-0.5 max-w-[160px]">
              {currentMenuItem?.label || 'Bảo Tàng Thông Minh'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-lg bg-[#ca8a04]/15 text-[#eab308] hover:bg-[#ca8a04]/25 border border-white/25"
            title="Menu Quản Trị"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-40"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar: Fixed on Desktop, Slide-over Drawer on Mobile */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-50 w-72 md:w-64 h-full bg-slate-950 border-r border-slate-800 flex flex-col justify-between shrink-0 select-none transition-transform duration-300 ease-in-out ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Top Branding & Navigation Items */}
        <div className="p-5 flex flex-col gap-5 overflow-y-auto flex-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-[#ca8a04] rounded-xl text-stone-950 font-bold shadow-md shadow-white/10">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <div className="font-extrabold text-white text-base leading-none">ADMIN PORTAL</div>
                <div className="text-[10px] text-white font-semibold tracking-wider uppercase mt-1">
                  Bảo Tàng Thông Minh
                </div>
              </div>
            </div>

            {/* Mobile Close Button inside Drawer */}
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Return to Main Visitor Site Link */}
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-900 border border-slate-800 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Xem trang web chính</span>
          </Link>

          {/* Navigation Links */}
          <nav className="flex flex-col gap-1.5">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                    isActive
                      ? 'bg-[#ca8a04] text-stone-950 font-bold shadow-md shadow-white/10'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Permanently Pinned Bottom Logout & Account Bar */}
        <div className="p-4 border-t border-slate-800/90 bg-slate-950 shrink-0 flex flex-col gap-3">
          <div className="flex items-center gap-3 px-1">
            <div className="w-8 h-8 rounded-full bg-[#ca8a04]/20 text-[#eab308] flex items-center justify-center font-bold text-xs shrink-0">
              AD
            </div>
            <div className="text-xs min-w-0 flex-1">
              <div className="font-bold text-white truncate">{username || 'Quản Trị Viên'}</div>
              <div className="text-[10px] text-slate-500 truncate">Quản Trị Viên Hệ Thống</div>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
            title="Đăng xuất quản trị viên"
          >
            <LogOut className="w-4 h-4" />
            <span>Đăng xuất Quản trị viên</span>
          </button>
        </div>
      </aside>

      {/* Main Admin Area - Scrollable Independently */}
      <div className="flex-1 h-screen overflow-y-auto flex flex-col min-w-0 bg-slate-950/40">
        <header className="hidden md:flex sticky top-0 z-30 bg-slate-900/85 backdrop-blur-xl px-6 py-3.5 border-b border-slate-800/80 items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 text-sm">
            <span className="text-slate-500 font-medium">Quản trị</span>
            <span className="text-slate-700">/</span>
            <span className="text-white font-bold tracking-tight">
              {currentMenuItem?.label || 'Hệ Thống'}
            </span>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 flex-1 pb-16 md:pb-8 max-w-[1440px] w-full mx-auto">
          {syncError && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-3 text-xs text-red-200">
              <span>{syncError}</span>
              <button
                type="button"
                onClick={() => setSyncError(null)}
                className="p-1 text-red-300 hover:text-white"
                aria-label="Đóng thông báo lỗi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
};
