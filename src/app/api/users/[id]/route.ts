import { requireApiUser, handleRouteError, ok, fail } from '@/lib/api';
import { zodFieldErrors } from '@/lib/client';
import { deleteUser, updateUser } from '@/lib/services/users';
import { updateUserSchema } from '@/lib/validations';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser(['ADMIN']);
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return fail('Periksa kembali data akun yang diisi.', 422, zodFieldErrors(parsed.error));
  }

  try {
    const { id } = await context.params;
    const result = await updateUser(id, parsed.data, auth.user);
    return ok(result);
  } catch (error) {
    return handleRouteError('users/update', error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser(['ADMIN']);
  if (auth.error) return auth.error;
  try {
    const { id } = await context.params;
    const result = await deleteUser(id, auth.user);
    return ok(result);
  } catch (error) {
    return handleRouteError('users/delete', error);
  }
}
