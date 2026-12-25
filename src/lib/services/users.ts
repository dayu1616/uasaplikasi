import 'server-only';
import { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { hashPassword, type SessionUser } from '@/lib/auth';
import { AppError } from '@/lib/errors';
import { roleLabel, type Role } from '@/lib/roles';
import type { createUserSchema, updateUserSchema } from '@/lib/validations';
import type { UserDTO } from '@/types/stoqo';

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

type UserRow = {
  id: string;
  username: string;
  name: string;
  email: string;
  role: Role;
  createdAt: Date;
  _count?: { transactions: number };
};

function serializeUser(user: UserRow): UserDTO {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    email: user.email,
    role: user.role,
    roleLabel: roleLabel(user.role),
    createdAt: user.createdAt.toISOString(),
    transactionCount: user._count?.transactions ?? 0,
  };
}

export async function listUsers(): Promise<UserDTO[]> {
  const users = await prisma.user.findMany({
    include: { _count: { select: { transactions: true } } },
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
  });
  return users.map(serializeUser);
}

function normalizeCreate(input: CreateUserInput) {
  return {
    ...input,
    role: input.role as Role,
  };
}

export async function createUser(input: CreateUserInput): Promise<{ user: UserDTO; message: string }> {
  const data = normalizeCreate(input);
  const fields: Record<string, string> = {};
  const [emailTaken, usernameTaken] = await Promise.all([
    prisma.user.findUnique({ where: { email: data.email }, select: { id: true } }),
    prisma.user.findUnique({ where: { username: data.username }, select: { id: true } }),
  ]);
  if (emailTaken) fields.email = 'Email sudah digunakan akun lain.';
  if (usernameTaken) fields.username = 'Nama pengguna sudah digunakan akun lain.';
  if (Object.keys(fields).length > 0) throw new AppError('Email atau nama pengguna sudah digunakan.', 409, fields);

  try {
    const created = await prisma.user.create({
      data: {
        name: data.name,
        username: data.username,
        email: data.email,
        role: data.role,
        passwordHash: await hashPassword(data.password),
      },
      include: { _count: { select: { transactions: true } } },
    });
    return { user: serializeUser(created), message: `Akun ${created.name} (${roleLabel(created.role)}) berhasil dibuat.` };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError('Email atau nama pengguna sudah digunakan.', 409, {
        email: 'Email atau nama pengguna mungkin sudah digunakan.',
      });
    }
    throw error;
  }
}

export async function updateUser(
  id: string,
  input: UpdateUserInput,
  actor: SessionUser
): Promise<{ user: UserDTO; message: string }> {
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) throw new AppError('Akun pengguna tidak ditemukan.', 404);

  const nextRole = input.role as Role;
  if (actor.id === id && nextRole !== target.role) {
    throw new AppError('Anda tidak dapat mengubah peran akun sendiri.', 422, {
      role: 'Minta Admin Sistem lain untuk mengubah peran akun Anda.',
    });
  }

  if (target.role === 'ADMIN' && nextRole !== 'ADMIN') {
    const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } });
    if (adminCount <= 1) {
      throw new AppError('Sistem harus memiliki minimal satu Admin Sistem.', 422, {
        role: 'Angkat pengguna lain menjadi Admin Sistem terlebih dahulu.',
      });
    }
  }

  const fields: Record<string, string> = {};
  const [emailTaken, usernameTaken] = await Promise.all([
    prisma.user.findFirst({ where: { email: input.email, id: { not: id } }, select: { id: true } }),
    prisma.user.findFirst({ where: { username: input.username, id: { not: id } }, select: { id: true } }),
  ]);
  if (emailTaken) fields.email = 'Email sudah digunakan akun lain.';
  if (usernameTaken) fields.username = 'Nama pengguna sudah digunakan akun lain.';
  if (Object.keys(fields).length > 0) throw new AppError('Email atau nama pengguna sudah digunakan.', 409, fields);

  try {
    const updated = await prisma.user.update({
      where: { id },
      data: {
        name: input.name,
        username: input.username,
        email: input.email,
        role: nextRole,
        ...(input.password ? { passwordHash: await hashPassword(input.password) } : {}),
      },
      include: { _count: { select: { transactions: true } } },
    });
    return {
      user: serializeUser(updated),
      message: input.password
        ? `Akun ${updated.name} diperbarui dan kata sandi baru telah disimpan.`
        : `Akun ${updated.name} berhasil diperbarui.`,
    };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError('Email atau nama pengguna sudah digunakan.', 409, {
        email: 'Email atau nama pengguna mungkin sudah digunakan.',
      });
    }
    throw error;
  }
}

export async function deleteUser(id: string, actor: SessionUser): Promise<{ message: string }> {
  if (id === actor.id) {
    throw new AppError('Anda tidak dapat menghapus akun yang sedang digunakan.', 400);
  }
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) throw new AppError('Akun pengguna tidak ditemukan.', 404);

  if (target.role === 'ADMIN') {
    const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } });
    if (adminCount <= 1) {
      throw new AppError('Sistem harus memiliki minimal satu Admin Sistem.', 422);
    }
  }

  const createdOrders = await prisma.purchaseOrder.count({ where: { createdById: id } });
  if (createdOrders > 0) {
    throw new AppError(
      `Akun ${target.name} tidak dapat dihapus karena tercatat sebagai pembuat ${createdOrders} pesanan. Riwayat pesanan harus tetap tersimpan; ubah peran akun bila aksesnya perlu dibatasi.`,
      409
    );
  }

  await prisma.user.delete({ where: { id } });
  return { message: `Akun ${target.name} telah dihapus.` };
}
