import 'server-only';
import { Prisma } from '@/generated/prisma/client';

/** A unique constraint rejected the write (P2002). */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** An update or delete matched no row (P2025), e.g. the id belongs to another user. */
export function isRecordNotFound(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025';
}
