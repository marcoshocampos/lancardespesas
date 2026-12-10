import type { Prisma } from '@prisma/client';
import { chaveDoTerceiro, nomeDoTerceiro } from '@/domain/terceiro';

type ClienteBanco = Prisma.TransactionClient;

export type TerceiroGravado = { id: string; nome: string };

/**
 * O terceiro de um nome digitado: o que ja existe com a mesma chave — arquivado
 * inclusive, e entao desarquivado, porque alguem acabou de usa-lo —, ou um novo,
 * com o nome aparado.
 *
 * Um `upsert` pela chave, e nao "procura, e cria se nao achou": com duas pessoas
 * salvando o mesmo nome novo ao mesmo tempo, a segunda criacao violaria a chave
 * unica, e dentro de uma transacao do Postgres a violacao aborta a transacao
 * inteira — nao da para capturar e reler, como `configuracao.ts` faz fora de
 * transacao. O Prisma executa este upsert como `INSERT ... ON CONFLICT`,
 * atomico no banco.
 *
 * Recebe o cliente da transacao do lancamento: o terceiro nasce junto com ele,
 * ou nao nasce.
 */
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

/**
 * O terceiro que ja existe com a chave do nome, sem criar nem desarquivar nada.
 * `null` quando o nome e novo ou vazio. A edicao usa para saber se salvar mudaria
 * alguma coisa antes de decidir escrever.
 */
export async function acharTerceiro(db: ClienteBanco, nome: string): Promise<TerceiroGravado | null> {
  const chave = chaveDoTerceiro(nome);
  if (chave === '') return null;
  return db.terceiro.findUnique({ where: { chave }, select: { id: true, nome: true } });
}
