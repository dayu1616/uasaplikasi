import { prisma } from '@/lib/prisma';
import { createSessionCookie, verifyPassword } from '@/lib/auth';
import { fail, handleRouteError, ok } from '@/lib/api';
import { zodFieldErrors } from '@/lib/client';
import { loginSchema } from '@/lib/validations';
import { roleLabel, isRole } from '@/lib/roles';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return fail('Periksa kembali data yang Anda masukkan.', 422, zodFieldErrors(parsed.error));
    }

    const identifier = parsed.data.identifier.trim().toLowerCase();
    const user = await prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { username: identifier }] },
    });

    const invalidMessage = 'Email, nama pengguna, atau kata sandi tidak sesuai. Periksa kembali lalu coba lagi.';
    if (!user || !isRole(user.role)) {
      return fail(invalidMessage, 401, { _form: invalidMessage });
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return fail(invalidMessage, 401, { _form: invalidMessage });
    }

    await createSessionCookie(user.id);

    return ok({
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        role: user.role,
        roleLabel: roleLabel(user.role),
      },
      redirectTo: '/dashboard',
    });
  } catch (error) {
    return handleRouteError('auth/login', error);
  }
}
