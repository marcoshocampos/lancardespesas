import { prisma } from './db';
import { auth } from './auth';

export async function membroDaSessao(): Promise<string | null> {
  const sessao = await auth();
  const email = sessao?.user?.email?.trim().toLowerCase();
  if (!email) return null;

  const membro = await prisma.membro.findUnique({ where: { email }, select: { id: true } });
  return membro?.id ?? null;
}
