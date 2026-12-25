import { prisma } from '@/lib/prisma';
import { hashPassword, verifyPassword } from '@/lib/auth';
import { requireApiUser, handleRouteError, ok, fail } from '@/lib/api';
import { zodFieldErrors } from '@/lib/client';
import { changePasswordSchema } from '@/lib/validations';

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return fail('Periksa kembali kata sandi yang diisi.', 422, zodFieldErrors(parsed.error));
  }

  try {
    const user = await prisma.user.findUnique({ where: { id: auth.user.id } });
    if (!user) return fail('Akun tidak ditemukan.', 404);

    const valid = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
    if (!valid) {
      return fail('Kata sandi saat ini tidak sesuai.', 422, { currentPassword: 'Kata sandi saat ini tidak sesuai.' });
    }
    const same = await verifyPassword(parsed.data.newPassword, user.passwordHash);
    if (same) {
      return fail('Kata sandi baru harus berbeda dari kata sandi saat ini.', 422, {
        newPassword: 'Gunakan kata sandi yang berbeda dari kata sandi saat ini.',
      });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(parsed.data.newPassword) },
    });
    return ok({ message: 'Kata sandi berhasil diubah. Gunakan kata sandi baru saat masuk berikutnya.' });
  } catch (error) {
    return handleRouteError('profile/password', error);
  }
}
