import { prisma } from '@/lib/prisma';
import { requireApiUser, handleRouteError, ok, fail } from '@/lib/api';
import { zodFieldErrors } from '@/lib/client';
import { roleLabel, type Role } from '@/lib/roles';
import { profileUpdateSchema } from '@/lib/validations';

export async function PATCH(request: Request) {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return fail('Periksa kembali data profil yang diisi.', 422, zodFieldErrors(parsed.error));
  }

  try {
    const { name, username, email } = parsed.data;
    const fields: Record<string, string> = {};
    const [emailTaken, usernameTaken] = await Promise.all([
      prisma.user.findFirst({ where: { email, id: { not: auth.user.id } }, select: { id: true } }),
      prisma.user.findFirst({ where: { username, id: { not: auth.user.id } }, select: { id: true } }),
    ]);
    if (emailTaken) fields.email = 'Email sudah digunakan akun lain.';
    if (usernameTaken) fields.username = 'Nama pengguna sudah digunakan akun lain.';
    if (Object.keys(fields).length > 0) return fail('Email atau nama pengguna sudah digunakan.', 409, fields);

    const updated = await prisma.user.update({
      where: { id: auth.user.id },
      data: { name, username, email },
    });

    return ok({
      user: {
        id: updated.id,
        username: updated.username,
        name: updated.name,
        email: updated.email,
        role: updated.role as Role,
        roleLabel: roleLabel(updated.role),
        createdAt: updated.createdAt.toISOString(),
      },
      message: 'Profil berhasil diperbarui.',
    });
  } catch (error) {
    return handleRouteError('profile/update', error);
  }
}
