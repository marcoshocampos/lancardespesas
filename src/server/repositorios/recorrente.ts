import { Prisma } from '@prisma/client';
import { dataDaRecorrente, recorrentesPendentes } from '@/domain/recorrencia';
import { prisma } from '../db';
import { criarLancamento } from './lancamento';

export type DadosDaRecorrente = {
  descricao: string;
  valorCentavos: number;
  escopo: 'PESSOAL' | 'CONJUNTO';
  membroId?: string | undefined;
  contaId: string;
  categoriaId: string;
  diaDoMes: number;
  competenciaInicio: string;
};

const COM_NOMES = {
  conta: { select: { nome: true, tipo: true, diaFechamento: true, ativa: true } },
  categoria: { select: { nome: true } },
  membro: { select: { nome: true } },
} as const;

export type RecorrenteComNomes = Prisma.RecorrenteGetPayload<{ include: typeof COM_NOMES }>;

export async function carregarRecorrentes(): Promise<RecorrenteComNomes[]> {
  return prisma.recorrente.findMany({
    include: COM_NOMES,
    orderBy: [{ ativa: 'desc' }, { descricao: 'asc' }],
  });
}

function camposGravaveis(dados: DadosDaRecorrente) {
  return {
    descricao: dados.descricao,
    valorCentavos: dados.valorCentavos,
    escopo: dados.escopo,
    membroId: dados.escopo === 'PESSOAL' ? (dados.membroId ?? null) : null,
    contaId: dados.contaId,
    categoriaId: dados.categoriaId,
    diaDoMes: dados.diaDoMes,
    competenciaInicio: dados.competenciaInicio,
  };
}

export async function criarRecorrente(dados: DadosDaRecorrente): Promise<{ id: string }> {
  const criada = await prisma.recorrente.create({ data: camposGravaveis(dados), select: { id: true } });
  return criada;
}

export async function editarRecorrente(
  id: string,
  dados: DadosDaRecorrente & { ativa: boolean },
): Promise<{ ok: true } | { ok: false; motivo: 'NAO_ENCONTRADA' }> {
  const alteradas = await prisma.recorrente.updateMany({
    where: { id },
    data: { ...camposGravaveis(dados), ativa: dados.ativa },
  });
  return alteradas.count === 0 ? { ok: false, motivo: 'NAO_ENCONTRADA' } : { ok: true };
}

export type RecorrentePendente = {
  id: string;
  descricao: string;
  valorCentavos: number;
};

async function pendentesCompletas(competencia: string): Promise<RecorrenteComNomes[]> {
  const [recorrentes, geradas, travadas] = await Promise.all([
    prisma.recorrente.findMany({
      where: { ativa: true, competenciaInicio: { lte: competencia }, conta: { ativa: true } },
      include: COM_NOMES,
      orderBy: { descricao: 'asc' },
    }),
    // Sem filtro de deletadoEm: excluir o lancamento gerado e o jeito de pular o mes.
    prisma.lancamento.findMany({
      where: { competenciaRecorrente: competencia, recorrenteId: { not: null } },
      select: { recorrenteId: true },
    }),
    prisma.fatura.findMany({
      where: { competencia, status: 'TRAVADA' },
      select: { contaId: true },
    }),
  ]);

  return recorrentesPendentes(
    recorrentes,
    competencia,
    new Set(geradas.flatMap((g) => (g.recorrenteId ? [g.recorrenteId] : []))),
    new Set(travadas.map((t) => t.contaId)),
  );
}

export async function carregarRecorrentesPendentes(
  competencia: string,
): Promise<RecorrentePendente[]> {
  const pendentes = await pendentesCompletas(competencia);
  return pendentes.map((r) => ({ id: r.id, descricao: r.descricao, valorCentavos: r.valorCentavos }));
}

export type ResultadoDoLancamentoEmLote = {
  lancadas: number;
  puladas: number;
};

function ehViolacaoDeUnicidade(erro: unknown): boolean {
  return erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002';
}

export async function lancarRecorrentes(competencia: string): Promise<ResultadoDoLancamentoEmLote> {
  const pendentes = await pendentesCompletas(competencia);

  let lancadas = 0;
  let puladas = 0;

  for (const r of pendentes) {
    // Quem impede duplicata e o indice unico (recorrenteId, competenciaRecorrente), nao a triagem.
    try {
      const resultado = await criarLancamento({
        descricao: r.descricao,
        valorCentavos: r.valorCentavos,
        origemValor: 'POR_PARCELA',
        dataCompra: dataDaRecorrente(competencia, r.diaDoMes, r.conta),
        numeroParcelas: 1,
        escopo: r.escopo,
        contaId: r.contaId,
        categoriaId: r.categoriaId,
        ...(r.membroId ? { membroId: r.membroId } : {}),
        recorrenteId: r.id,
        competenciaRecorrente: competencia,
      });
      if (resultado.ok) lancadas += 1;
      else puladas += 1;
    } catch (erro) {
      if (!ehViolacaoDeUnicidade(erro)) throw erro;
      puladas += 1;
    }
  }

  return { lancadas, puladas };
}
