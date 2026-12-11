import type { Prisma } from '@prisma/client';
import { chaveDoTerceiro, nomeDoTerceiro } from '@/domain/terceiro';

type ClienteBanco = Prisma.TransactionClient;

export type TerceiroGravado = { id: string; nome: string };

export async function resolverTerceiro(db: ClienteBanco, nome: string): Promise<TerceiroGravado> {
  const limpo = nomeDoTerceiro(nome);
  const chave = chaveDoTerceiro(limpo);
  if (chave === '') throw new Error('Terceiro sem nome');

  return db.terceiro.upsert({
    where: { chave },
    create: { nome: limpo, chave },
    update: { arquivado: false },
    select: { id: true, nome: true },
  });
}

export async function acharTerceiro(db: ClienteBanco, nome: string): Promise<TerceiroGravado | null> {
  const chave = chaveDoTerceiro(nome);
  if (chave === '') return null;
  return db.terceiro.findUnique({ where: { chave }, select: { id: true, nome: true } });
}
