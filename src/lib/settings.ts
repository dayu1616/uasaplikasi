import 'server-only';
import { prisma } from '@/lib/prisma';
import type { AppSettingsDTO } from '@/types/stoqo';

export const DEFAULT_SETTINGS: AppSettingsDTO = {
  expiryWarningDays: 30,
  safetyStockBufferPercent: 10,
};

export const SETTING_KEYS = {
  expiryWarningDays: 'expiryWarningDays',
  safetyStockBufferPercent: 'safetyStockBufferPercent',
} as const;

function parseIntSetting(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export async function getSettings(): Promise<AppSettingsDTO> {
  try {
    const rows = await prisma.appSetting.findMany({
      where: { key: { in: [SETTING_KEYS.expiryWarningDays, SETTING_KEYS.safetyStockBufferPercent] } },
    });
    const map = new Map(rows.map((row) => [row.key, row.value]));
    return {
      expiryWarningDays: parseIntSetting(map.get(SETTING_KEYS.expiryWarningDays), DEFAULT_SETTINGS.expiryWarningDays, 1, 90),
      safetyStockBufferPercent: parseIntSetting(
        map.get(SETTING_KEYS.safetyStockBufferPercent),
        DEFAULT_SETTINGS.safetyStockBufferPercent,
        0,
        50
      ),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(next: AppSettingsDTO): Promise<AppSettingsDTO> {
  const safe: AppSettingsDTO = {
    expiryWarningDays: Math.min(90, Math.max(1, Math.round(next.expiryWarningDays))),
    safetyStockBufferPercent: Math.min(50, Math.max(0, Math.round(next.safetyStockBufferPercent))),
  };
  await prisma.$transaction([
    prisma.appSetting.upsert({
      where: { key: SETTING_KEYS.expiryWarningDays },
      create: { key: SETTING_KEYS.expiryWarningDays, value: String(safe.expiryWarningDays) },
      update: { value: String(safe.expiryWarningDays) },
    }),
    prisma.appSetting.upsert({
      where: { key: SETTING_KEYS.safetyStockBufferPercent },
      create: { key: SETTING_KEYS.safetyStockBufferPercent, value: String(safe.safetyStockBufferPercent) },
      update: { value: String(safe.safetyStockBufferPercent) },
    }),
  ]);
  return safe;
}
