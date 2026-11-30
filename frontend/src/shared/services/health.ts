import { Artifact, SupportedLanguage } from '../types';
import { apiEnabled, http } from './http';

const SUPPORTED_LANGS: SupportedLanguage[] = ['vi', 'en', 'zh', 'ko', 'ja'];
const HIGH_LATENCY_MS = 800;

export type SystemHealthStatus = 'healthy' | 'degraded' | 'demo' | 'down';

export interface BackendHealthPayload {
  status: 'ok' | 'degraded';
  db?: string;
  error?: string;
  timestamp: number;
  uptimeSec: number;
  checks: {
    database: { status: 'up' | 'down'; latencyMs: number | null; error?: string };
    uploads: { status: 'up' | 'down'; fileCount: number; totalSizeMB: number };
    memory: { rssMB: number; heapUsedMB: number };
  };
}

export interface MediaCoverageSummary {
  artifactCount: number;
  totalSlots: number;
  audioSlots: number;
  subtitleSlots: number;
  audioPercent: number;
  subtitlePercent: number;
}

export interface SystemHealthReport {
  overallStatus: SystemHealthStatus;
  label: string;
  reason?: string;
  checkedAt: number;
  apiLatencyMs: number | null;
  localStorageKB: number;
  mediaCoverage: MediaCoverageSummary;
  backend: BackendHealthPayload | null;
}

/** Tính độ phủ thực tế của Audio MP3 và Phụ đề trên toàn bộ hiện vật x 5 ngôn ngữ. */
export function computeMediaCoverage(artifacts: Artifact[]): MediaCoverageSummary {
  const artifactCount = artifacts.length;
  const totalSlots = artifactCount * SUPPORTED_LANGS.length;
  if (totalSlots === 0) {
    return {
      artifactCount: 0,
      totalSlots: 0,
      audioSlots: 0,
      subtitleSlots: 0,
      audioPercent: 0,
      subtitlePercent: 0,
    };
  }

  let audioSlots = 0;
  let subtitleSlots = 0;

  for (const art of artifacts) {
    for (const lang of SUPPORTED_LANGS) {
      if (art.audio?.[lang]) audioSlots += 1;
      if ((art.subtitles?.[lang]?.length ?? 0) > 0) subtitleSlots += 1;
    }
  }

  return {
    artifactCount,
    totalSlots,
    audioSlots,
    subtitleSlots,
    audioPercent: Math.round((audioSlots / totalSlots) * 100),
    subtitlePercent: Math.round((subtitleSlots / totalSlots) * 100),
  };
}

/** Ước tính dung lượng (KB) các khóa dữ liệu bảo tàng đang lưu trong localStorage. */
export function estimateLocalStorageKB(): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  try {
    let totalChars = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      const v = window.localStorage.getItem(k) ?? '';
      totalChars += k.length + v.length;
    }
    return Math.round(((totalChars * 2) / 1024) * 10) / 10;
  } catch {
    return 0;
  }
}

export function formatUptime(uptimeSec: number): string {
  const sec = Math.max(0, Math.floor(uptimeSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export interface HealthCheckOptions {
  apiEnabledOverride?: boolean;
  fetchHealth?: () => Promise<{ status: number; data: BackendHealthPayload }>;
}

/** Đo lường sức khỏe hệ thống thực tế từ Backend /api/health và dữ liệu hiện vật hiện tại. */
export async function checkSystemHealth(
  artifacts: Artifact[],
  options?: HealthCheckOptions
): Promise<SystemHealthReport> {
  const checkedAt = Date.now();
  const mediaCoverage = computeMediaCoverage(artifacts);
  const localStorageKB = estimateLocalStorageKB();
  const isApiOn = options?.apiEnabledOverride ?? apiEnabled;

  if (!isApiOn) {
    return {
      overallStatus: 'demo',
      label: 'Chế độ Demo (Local)',
      reason: 'Không cấu hình VITE_API_URL — đang dùng dữ liệu tĩnh & localStorage.',
      checkedAt,
      apiLatencyMs: null,
      localStorageKB,
      mediaCoverage,
      backend: null,
    };
  }

  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const res = options?.fetchHealth
      ? await options.fetchHealth()
      : await http.get<BackendHealthPayload>('/health', {
          timeout: 5000,
          validateStatus: (s) => s === 200 || s === 503,
        });
    const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const apiLatencyMs = Math.max(1, Math.round(endedAt - startedAt));
    const payload = res.data;

    if (!payload || typeof payload !== 'object' || !payload.checks) {
      return {
        overallStatus: 'down',
        label: 'Mất kết nối API',
        reason: `Phản hồi /api/health không hợp lệ (HTTP ${res.status}).`,
        checkedAt,
        apiLatencyMs,
        localStorageKB,
        mediaCoverage,
        backend: null,
      };
    }

    if (payload.checks.database.status === 'down' || res.status === 503) {
      return {
        overallStatus: 'down',
        label: 'Lỗi SQL Server',
        reason: payload.checks.database.error || payload.error || 'Không thể kết nối SQL Server.',
        checkedAt,
        apiLatencyMs,
        localStorageKB,
        mediaCoverage,
        backend: payload,
      };
    }

    if (payload.checks.uploads.status === 'down') {
      return {
        overallStatus: 'degraded',
        label: 'Hoạt động Giảm cấp',
        reason: 'Thư mục lưu trữ /uploads không thể đọc hoặc ghi.',
        checkedAt,
        apiLatencyMs,
        localStorageKB,
        mediaCoverage,
        backend: payload,
      };
    }

    if (apiLatencyMs >= HIGH_LATENCY_MS) {
      return {
        overallStatus: 'degraded',
        label: 'Hoạt động Giảm cấp',
        reason: `Độ trễ API cao (${apiLatencyMs} ms >= ${HIGH_LATENCY_MS} ms).`,
        checkedAt,
        apiLatencyMs,
        localStorageKB,
        mediaCoverage,
        backend: payload,
      };
    }

    return {
      overallStatus: 'healthy',
      label: 'Hệ thống Hoạt động',
      checkedAt,
      apiLatencyMs,
      localStorageKB,
      mediaCoverage,
      backend: payload,
    };
  } catch (err) {
    const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const apiLatencyMs = Math.max(1, Math.round(endedAt - startedAt));
    return {
      overallStatus: 'down',
      label: 'Mất kết nối API',
      reason: err instanceof Error ? err.message : 'Không thể kết nối tới máy chủ Backend.',
      checkedAt,
      apiLatencyMs,
      localStorageKB,
      mediaCoverage,
      backend: null,
    };
  }
}
