import { requireApiUser, handleRouteError, ok, fail } from '@/lib/api';
import { zodFieldErrors } from '@/lib/client';
import { createUser, listUsers } from '@/lib/services/users';
import { createUserSchema } from '@/lib/validations';

export async function GET() {
  const auth = await requireApiUser(['ADMIN']);
  if (auth.error) return auth.error;
  try {
    return ok({ users: await listUsers() });
  } catch (error) {
    return handleRouteError('users/list', error);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser(['ADMIN']);
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return fail('Periksa kembali data akun yang diisi.', 422, zodFieldErrors(parsed.error));
  }

  try {
    const result = await createUser(parsed.data);
    return ok(result, 201);
  } catch (error) {
    return handleRouteError('users/create', error);
  }
}
