import { describe, expect, it } from 'vitest';
import {
  checkSystemHealth,
  computeMediaCoverage,
  formatUptime,
  BackendHealthPayload,
} from '../shared/services/health';
import type { Artifact, SupportedLanguage, SubtitleCue } from '../shared/types';

function makeArtifact(id: string, langsWithAudio: string[], langsWithSub: string[]): Artifact {
  const audio: Partial<Record<SupportedLanguage, string>> = {};
  const subtitles: Partial<Record<SupportedLanguage, SubtitleCue[]>> = {};
  for (const l of langsWithAudio) {
    audio[l as SupportedLanguage] = `/audio/${id}_${l}.mp3`;
  }
  for (const l of langsWithSub) {
    subtitles[l as SupportedLanguage] = [{ start: 0, end: 5, text: 'Test' }];
  }
  return {
    id,
    code: id,
    floorId: 1,
    title: { vi: id, en: id, zh: id, ko: id, ja: id },
    description: { vi: '', en: '', zh: '', ko: '', ja: '' },
    images: [],
    audio,
    subtitles,
    mapCoordinates: { x: 100, y: 100 },
  };
}

const okPayload: BackendHealthPayload = {
  status: 'ok',
  db: 'connected',
  timestamp: Date.now(),
  uptimeSec: 3665,
  checks: {
    database: { status: 'up', latencyMs: 4.2 },
    uploads: { status: 'up', fileCount: 12, totalSizeMB: 8.5 },
    memory: { rssMB: 64.2, heapUsedMB: 28.4 },
  },
};

describe('health service', () => {
  it('tính chính xác độ phủ audio & phụ đề trên 5 ngôn ngữ', () => {
    const artifacts = [
      makeArtifact('A1', ['vi', 'en', 'zh', 'ko', 'ja'], ['vi', 'en']),
      makeArtifact('A2', ['vi'], []),
    ];
    const cov = computeMediaCoverage(artifacts);
    expect(cov.artifactCount).toBe(2);
    expect(cov.totalSlots).toBe(10);
    expect(cov.audioSlots).toBe(6);
    expect(cov.subtitleSlots).toBe(2);
    expect(cov.audioPercent).toBe(60);
    expect(cov.subtitlePercent).toBe(20);
  });

  it('trả về trạng thái demo khi apiEnabled = false', async () => {
    const report = await checkSystemHealth([], { apiEnabledOverride: false });
    expect(report.overallStatus).toBe('demo');
    expect(report.label).toBe('Chế độ Demo (Local)');
    expect(report.backend).toBeNull();
  });

  it('trả về healthy khi API, SQL Server và Uploads hoạt động bình thường', async () => {
    const report = await checkSystemHealth([makeArtifact('A1', ['vi'], ['vi'])], {
      apiEnabledOverride: true,
      fetchHealth: async () => ({ status: 200, data: okPayload }),
    });
    expect(report.overallStatus).toBe('healthy');
    expect(report.label).toBe('Hệ thống Hoạt động');
    expect(report.backend?.checks.database.latencyMs).toBe(4.2);
  });

  it('trả về degraded khi thư mục uploads lỗi', async () => {
    const report = await checkSystemHealth([], {
      apiEnabledOverride: true,
      fetchHealth: async () => ({
        status: 200,
        data: {
          ...okPayload,
          status: 'degraded',
          checks: { ...okPayload.checks, uploads: { status: 'down', fileCount: 0, totalSizeMB: 0 } },
        },
      }),
    });
    expect(report.overallStatus).toBe('degraded');
    expect(report.label).toBe('Hoạt động Giảm cấp');
  });

  it('trả về down khi SQL Server unreachable (HTTP 503) hoặc lỗi mạng', async () => {
    const dbDown = await checkSystemHealth([], {
      apiEnabledOverride: true,
      fetchHealth: async () => ({
        status: 503,
        data: {
          ...okPayload,
          status: 'degraded',
          checks: {
            ...okPayload.checks,
            database: { status: 'down', latencyMs: 12, error: 'Connection refused' },
          },
        },
      }),
    });
    expect(dbDown.overallStatus).toBe('down');
    expect(dbDown.label).toBe('Lỗi SQL Server');

    const netDown = await checkSystemHealth([], {
      apiEnabledOverride: true,
      fetchHealth: async () => {
        throw new Error('Network Error');
      },
    });
    expect(netDown.overallStatus).toBe('down');
    expect(netDown.label).toBe('Mất kết nối API');
  });

  it('formatUptime định dạng đúng giờ/phút/giây', () => {
    expect(formatUptime(45)).toBe('45s');
    expect(formatUptime(125)).toBe('2m 5s');
    expect(formatUptime(3665)).toBe('1h 1m');
  });
});
