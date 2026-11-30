import React, { useState, useEffect, useCallback } from 'react';
import { getFloorName } from '../../shared/utils/floorHelper';
import {
  Users,
  Headphones,
  FileAudio,
  Activity,
  Layers,
  Radio,
  Smartphone,
  Monitor,
  Tablet,
  Server,
  Database,
  HardDrive,
  RefreshCw,
  Cpu
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid
} from 'recharts';
import { analyticsService, ActiveSession, ListenEvent } from '../../shared/services/analytics';
import { museumApi } from '../../shared/services/api';
import { checkSystemHealth, formatUptime, SystemHealthReport } from '../../shared/services/health';
import { Artifact, Floor } from '../../shared/types';

export const AdminDashboardView: React.FC = () => {
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  const [listenEvents, setListenEvents] = useState<ListenEvent[]>([]);
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [health, setHealth] = useState<SystemHealthReport | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const runHealthCheck = useCallback(async (arts: Artifact[]) => {
    setCheckingHealth(true);
    try {
      const report = await checkSystemHealth(arts);
      setHealth(report);
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  // Load Real Data & Set up Live Presence Polling
  const refreshData = async () => {
    await analyticsService.pullAdminData();
    analyticsService.removeCurrentSession();
    setActiveSessions(analyticsService.getActiveSessions());
    setListenEvents(analyticsService.getListenEvents());
  };

  useEffect(() => {
    analyticsService.startAdminPull();
    analyticsService.removeCurrentSession();
    museumApi.getMuseumData().then((res) => {
      setArtifacts(res.artifacts);
      setFloors(res.floors);
    });

    refreshData();
    const interval = setInterval(() => {
      refreshData();
    }, 3000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    runHealthCheck(artifacts);
    const timer = setInterval(() => {
      runHealthCheck(artifacts);
    }, 15000);
    return () => clearInterval(timer);
  }, [artifacts, runHealthCheck]);

  // Compute Real Stats from Actual Events
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const todayEvents = listenEvents.filter((e) => e.timestamp >= startOfDay);

  const totalUniqueVisitors = new Set(listenEvents.map((e) => e.sessionId)).size;
  const todayUniqueVisitors = new Set(todayEvents.map((e) => e.sessionId)).size;

  // Real Top Listened Artifacts from actual click logs
  const artifactListenCounts: Record<string, number> = {};
  listenEvents.forEach((e) => {
    artifactListenCounts[e.artifactId] = (artifactListenCounts[e.artifactId] || 0) + 1;
  });

  const topArtifactsList = artifacts
    .map((art) => ({
      id: art.id,
      code: art.code,
      title: art.title['vi'],
      floorId: art.floorId,
      count: artifactListenCounts[art.id] || 0
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  // Hourly Chart Data from Real Events Today (2-hour blocks covering entire day)
  const hours = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00'];
  const chartData = hours.map((hourLabel) => {
    const h = parseInt(hourLabel.split(':')[0], 10);
    const count = todayEvents.filter((e) => {
      const eventHour = new Date(e.timestamp).getHours();
      return eventHour >= h && eventHour < h + 2;
    }).length;
    return { name: hourLabel, listens: count };
  });

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Clean Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <Activity className="w-6 h-6 text-white" />
            <span>Dashboard Trực Quan & Giám Sát</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Bảo tàng Chứng tích Chiến tranh &bull; 28 Võ Văn Tần, Q.3, TP. Hồ Chí Minh
          </p>
        </div>

        <div className="flex items-center gap-3">
          {(() => {
            const st = health?.overallStatus;
            const badgeCls =
              st === 'healthy'
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                : st === 'down'
                ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                : 'bg-amber-500/10 text-amber-400 border-amber-500/25';
            const dotCls =
              st === 'healthy'
                ? 'bg-emerald-400 animate-pulse'
                : st === 'down'
                ? 'bg-rose-400 animate-pulse'
                : 'bg-amber-400';
            const text = health
              ? health.apiLatencyMs !== null
                ? `${health.label} • ${health.apiLatencyMs}ms`
                : health.label
              : 'Đang kiểm tra...';
            return (
              <span
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border ${badgeCls}`}
                title={health?.reason || 'Trạng thái đo thực tế từ hệ thống'}
              >
                <span className={`w-2 h-2 rounded-full ${dotCls}`}></span>
                <span>{text}</span>
              </span>
            );
          })()}
        </div>
      </div>

      {/* 2. Sleek Metric KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Real Active Devices */}
        <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-5 flex items-center justify-between shadow-xs">
          <div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Khách Trực Tuyến</span>
            <div className="text-3xl font-extrabold text-white mt-1 font-mono">
              {activeSessions.length}
            </div>
            <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-1 font-medium">
              <span className={`w-2 h-2 rounded-full ${activeSessions.length > 0 ? 'bg-emerald-400' : 'bg-slate-600'}`}></span>
              {activeSessions.length > 0 ? 'Thiết bị đang kết nối' : 'Chưa có thiết bị kết nối'}
            </div>
          </div>
          <div className="p-3 bg-[#ca8a04]/15 text-[#eab308] rounded-2xl">
            <Users className="w-6 h-6" />
          </div>
        </div>

        {/* Metric 2: Listens Today */}
        <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-5 flex items-center justify-between shadow-xs">
          <div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Lượt Nghe Hôm Nay</span>
            <div className="text-3xl font-extrabold text-white mt-1 font-mono">
              {todayEvents.length}
            </div>
            <div className="text-xs text-slate-400 mt-1">
              Khách hôm nay: <span className="text-slate-200 font-bold">{todayUniqueVisitors}</span> (Tổng: {totalUniqueVisitors})
            </div>
          </div>
          <div className="p-3 bg-blue-500/15 text-blue-400 rounded-2xl">
            <Headphones className="w-6 h-6" />
          </div>
        </div>

        {/* Metric 3: Total Exhibits */}
        <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-5 flex items-center justify-between shadow-xs">
          <div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Hiện Vật Trưng Bày</span>
            <div className="text-3xl font-extrabold text-white mt-1 font-mono">
              {artifacts.length}
            </div>
            <div className="text-xs text-slate-400 mt-1">
              Đầy đủ 5 thứ tiếng & thuyết minh
            </div>
          </div>
          <div className="p-3 bg-emerald-500/15 text-emerald-400 rounded-2xl">
            <FileAudio className="w-6 h-6" />
          </div>
        </div>

        {/* Metric 4: Zones / Floors */}
        <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-5 flex items-center justify-between shadow-xs">
          <div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Khu Vực / Tầng</span>
            <div className="text-3xl font-extrabold text-white mt-1 font-mono">
              {floors.length}
            </div>
            <div className="text-xs text-slate-400 mt-1">
              Sân ngoài trời, Tầng trệt, Tầng 1 & Tầng 2
            </div>
          </div>
          <div className="p-3 bg-purple-500/15 text-purple-400 rounded-2xl">
            <Layers className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* 2.5. Real-time System Health Monitor */}
      <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-5 flex flex-col gap-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-700/80">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-emerald-400" />
              <span>System Health Monitor (Đo Lường Thực Tế)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {health?.reason ||
                (health
                  ? `Kiểm tra gần nhất lúc ${new Date(health.checkedAt).toLocaleTimeString('vi-VN')} (chu kỳ tự động 15s)`
                  : 'Đang thu thập thông số từ máy chủ và dữ liệu bảo tàng...')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => runHealthCheck(artifacts)}
            disabled={checkingHealth}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer disabled:opacity-50 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? 'animate-spin' : ''}`} />
            <span>{checkingHealth ? 'Đang đo...' : 'Kiểm tra lại'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {/* Probe 1: API & SQL Server */}
          <div className="bg-slate-900/90 border border-slate-700/60 rounded-xl p-3.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-slate-400">
              <span className="font-semibold uppercase flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-blue-400" />
                API & SQL Server
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  health?.backend?.checks.database.status === 'up'
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : health?.overallStatus === 'demo'
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-rose-500/15 text-rose-400'
                }`}
              >
                {health?.backend?.checks.database.status === 'up'
                  ? 'CONNECTED'
                  : health?.overallStatus === 'demo'
                  ? 'DEMO'
                  : 'DOWN'}
              </span>
            </div>
            <div className="text-sm font-bold text-white font-mono">
              {health?.backend
                ? `API ${health.apiLatencyMs ?? '-'}ms • DB ${health.backend.checks.database.latencyMs ?? '-'}ms`
                : 'Chưa nối Backend'}
            </div>
            <div className="text-[11px] text-slate-400">
              {health?.backend ? 'Truy vấn SELECT 1 thực tế' : 'Chạy cục bộ không cần DB'}
            </div>
          </div>

          {/* Probe 2: Upload Storage / LocalStorage */}
          <div className="bg-slate-900/90 border border-slate-700/60 rounded-xl p-3.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-slate-400">
              <span className="font-semibold uppercase flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-amber-400" />
                Lưu Trữ Media
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  health?.backend
                    ? health.backend.checks.uploads.status === 'up'
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-rose-500/15 text-rose-400'
                    : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                {health?.backend
                  ? health.backend.checks.uploads.status === 'up'
                    ? 'WRITABLE'
                    : 'ERROR'
                  : 'LOCAL'}
              </span>
            </div>
            <div className="text-sm font-bold text-white font-mono">
              {health?.backend
                ? `${health.backend.checks.uploads.fileCount} tệp (${health.backend.checks.uploads.totalSizeMB} MB)`
                : `${health?.localStorageKB ?? 0} KB (LocalStorage)`}
            </div>
            <div className="text-[11px] text-slate-400">
              {health?.backend ? 'Thư mục /uploads trên máy chủ' : 'Dữ liệu lưu trên trình duyệt'}
            </div>
          </div>

          {/* Probe 3: Process Uptime & RAM */}
          <div className="bg-slate-900/90 border border-slate-700/60 rounded-xl p-3.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-slate-400">
              <span className="font-semibold uppercase flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-purple-400" />
                Tiến Trình Server
              </span>
              <span className="text-[10px] font-mono text-slate-300">
                {health?.backend ? `UP ${formatUptime(health.backend.uptimeSec)}` : 'SPA'}
              </span>
            </div>
            <div className="text-sm font-bold text-white font-mono">
              {health?.backend
                ? `Heap ${health.backend.checks.memory.heapUsedMB} / RSS ${health.backend.checks.memory.rssMB} MB`
                : 'Client-only Mode'}
            </div>
            <div className="text-[11px] text-slate-400">
              {health?.backend ? 'Bộ nhớ Node.js Process thực tế' : 'Không dùng tiến trình Node.js'}
            </div>
          </div>

          {/* Probe 4: 5-Language Content Coverage */}
          <div className="bg-slate-900/90 border border-slate-700/60 rounded-xl p-3.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-slate-400">
              <span className="font-semibold uppercase flex items-center gap-1.5">
                <FileAudio className="w-3.5 h-3.5 text-emerald-400" />
                Độ Phủ 5 Ngôn Ngữ
              </span>
              <span className="text-[10px] font-mono text-emerald-400 font-bold">
                {health?.mediaCoverage.artifactCount ?? artifacts.length} hiện vật
              </span>
            </div>
            <div className="text-sm font-bold text-white font-mono">
              Audio {health?.mediaCoverage.audioPercent ?? 0}% • Sub {health?.mediaCoverage.subtitlePercent ?? 0}%
            </div>
            <div className="text-[11px] text-slate-400">
              {health?.mediaCoverage.audioSlots ?? 0}/{health?.mediaCoverage.totalSlots ?? 0} audio •{' '}
              {health?.mediaCoverage.subtitleSlots ?? 0}/{health?.mediaCoverage.totalSlots ?? 0} phụ đề
            </div>
          </div>
        </div>
      </div>

      {/* 3. Middle Section: Hourly Chart from Real Events */}
      <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-5 flex flex-col gap-4 shadow-sm">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-white" />
              <span>Lượt Nghe Thuyết Minh Thực Tế Theo Khung Giờ (Hôm Nay)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Cập nhật trực tiếp mỗi khi khách tham quan bấm nghe bài thuyết minh.
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '12px',
                    color: '#fff',
                  }}
                  formatter={(val: any) => [`${val} lượt nghe`, 'Lượt nghe']}
                />
                <Bar dataKey="listens" name="Lượt nghe" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
      </div>

      {/* 4. Bottom Section: Top Exhibits (1/2) + Live Devices Table (1/2) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Listened Exhibits */}
        <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-5 flex flex-col gap-4 shadow-sm">
          <div className="pb-3 border-b border-slate-700">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Headphones className="w-4 h-4 text-white" />
              <span>Top Hiện Vật Được Nghe Nhiều Nhất</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">Xếp hạng theo tổng số lượt khách tương tác nghe thuyết minh.</p>
          </div>

          <div className="flex flex-col gap-2.5">
            {topArtifactsList.length === 0 ? (
              <div className="text-xs text-slate-500 italic py-6 text-center">Chưa có dữ liệu lượt nghe.</div>
            ) : (
              topArtifactsList.map((art, idx) => (
                <div
                  key={art.id}
                  className="p-3 bg-slate-900 border border-slate-700/60 rounded-xl flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    <span className="w-6 h-6 rounded-lg bg-[#ca8a04]/15 text-[#eab308] font-mono font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="truncate">
                      <div className="font-bold text-white truncate">{art.title}</div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {art.code} &bull; {getFloorName(art.floorId)}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-white font-bold shrink-0 bg-slate-800 px-2.5 py-1 rounded-lg">
                    {art.count} lượt
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Live Active Devices Table */}
        <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-5 flex flex-col gap-4 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-slate-700">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Radio className="w-4 h-4 text-white animate-pulse" />
                <span>Thiết Bị Khách Đang Kết Nối Thời Gian Thực</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">Giám sát các thiết bị đang mở trải nghiệm tham quan.</p>
            </div>
            <span className="text-xs bg-slate-900 text-white border border-slate-700 px-2.5 py-1 rounded-lg font-mono font-bold">
              {activeSessions.length} Online
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-slate-400 border-b border-slate-700/60">
                  <th className="pb-3 font-semibold uppercase">Thiết bị</th>
                  <th className="pb-3 font-semibold uppercase">Trình duyệt</th>
                  <th className="pb-3 font-semibold uppercase">Ngôn ngữ</th>
                  <th className="pb-3 font-semibold uppercase">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/40 font-medium">
                {activeSessions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500 italic">
                      Hiện tại chưa có khách tham quan nào đang kết nối.
                    </td>
                  </tr>
                ) : (
                  activeSessions.map((session, idx) => (
                    <tr key={session.sessionId || idx} className="hover:bg-slate-700/40 transition">
                      <td className="py-2.5 text-slate-200 flex items-center gap-2 font-mono">
                        {session.deviceType === 'Mobile' ? (
                          <Smartphone className="w-4 h-4 text-white" />
                        ) : session.deviceType === 'Tablet' ? (
                          <Tablet className="w-4 h-4 text-purple-400" />
                        ) : (
                          <Monitor className="w-4 h-4 text-blue-400" />
                        )}
                        <span>{session.deviceType} #{idx + 1}</span>
                      </td>
                      <td className="py-2.5 text-slate-300">{session.browser || 'Web Browser'}</td>
                      <td className="py-2.5 text-white font-bold uppercase">{session.lang || 'VI'}</td>
                      <td className="py-2.5">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                          Đang xem
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
