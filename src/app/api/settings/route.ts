import { requireApiUser, handleRouteError, ok, fail } from '@/lib/api';
import { zodFieldErrors } from '@/lib/client';
import { saveSettings } from '@/lib/settings';
import { settingsSchema } from '@/lib/validations';

export async function PUT(request: Request) {
  const auth = await requireApiUser(['ADMIN']);
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return fail('Periksa kembali pengaturan sistem yang diisi.', 422, zodFieldErrors(parsed.error));
  }

  try {
    const settings = await saveSettings(parsed.data);
    return ok({
      settings,
      message: 'Pengaturan sistem disimpan. Prediksi dan peringatan kedaluwarsa akan memakai nilai terbaru.',
    });
  } catch (error) {
    return handleRouteError('settings/update', error);
  }
}
