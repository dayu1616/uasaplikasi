import { requireApiUser, handleRouteError, ok, fail } from '@/lib/api';
import { zodFieldErrors } from '@/lib/client';
import { settingsSchema } from '@/lib/validations';
import { saveSettingsWithAlerts } from '@/lib/services/settings-notify';
import { previewSettingsImpact } from '@/lib/services/settings';

export async function PUT(request: Request) {
  const auth = await requireApiUser(['ADMIN']);
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return fail('Periksa kembali pengaturan sistem yang diisi.', 422, zodFieldErrors(parsed.error));
  }

  try {
    const { before, settings, expiry } = await saveSettingsWithAlerts(parsed.data);
    const impact = await previewSettingsImpact(settings);
    const parts: string[] = [];
    if (before.expiryWarningDays !== settings.expiryWarningDays) {
      parts.push(`batas kedaluwarsa ${before.expiryWarningDays} → ${settings.expiryWarningDays} hari`);
    }
    if (before.safetyStockBufferPercent !== settings.safetyStockBufferPercent) {
      parts.push(`buffer stok pengaman ${before.safetyStockBufferPercent}% → ${settings.safetyStockBufferPercent}%`);
    }
    const summary = parts.length > 0 ? `Perubahan tersimpan: ${parts.join('; ')}.` : 'Tidak ada perubahan nilai pengaturan.';
    const notificationNote =
      expiry.newlyWarned > 0
        ? ` ${expiry.newlyWarned} produk baru masuk peringatan kedaluwarsa dan notifikasinya sudah dikirim ke ${expiry.recipients} pengguna.`
        : expiry.reduced > 0
          ? ` ${expiry.reduced} produk tidak lagi masuk peringatan kedaluwarsa dan notifikasinya sudah dirapikan.`
          : '';
    return ok({
      settings,
      impact,
      expiry,
      message: `${summary}${notificationNote} Prediksi stok dan peringatan kedaluwarsa langsung memakai nilai terbaru.`,
    });
  } catch (error) {
    return handleRouteError('settings/update', error);
  }
}
