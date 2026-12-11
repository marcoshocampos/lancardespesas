import { ratear } from '@/domain/rateio';
import type { ParcelaResumo } from '@/domain/totais';
import { prisma } from '../db';

export type LinhaGrade = {
  parcelaId: string;
  lancamentoId: string;
  versao: number;
  dataCompra: string;
  descricao: string;
  lancamentoValorCentavos: number;
  origemValor: 'POR_PARCELA' | 'TOTAL';
  escopo: 'PESSOAL' | 'CONJUNTO';
  membroId: string | null;
  membroNome: string | null;
  categoriaId: string;
  categoriaNome: string;
  numero: number;
  numeroParcelas: number;
  parcelaInicial: number;
  parcelaFinal: number;
  valorCentavos: number;
  contaId: string;
  contaNome: string;
  ehReembolso: boolean;
  terceiroNome: string | null;
};

const PARCELA_VISIVEL = { cancelada: false, lancamento: { deletadoEm: null } };

export async function carregarParcelasDaCompetencia(
  competencia: string,
): Promise<ParcelaResumo[]> {
  const parcelas = await prisma.parcela.findMany({
    where: { competencia, ...PARCELA_VISIVEL },
    include: {
      lancamento: {
        select: {
          contaId: true,
          escopo: true,
          membroId: true,
          statusReembolso: true,
          // A ordem importa: ratear() da a sobra de centavos ao primeiro peso, e absorveSobra vai na frente.
          rateios: {
            select: { membroId: true, percentual: true },
            orderBy: [{ membro: { absorveSobra: 'desc' } }, { membro: { criadoEm: 'asc' } }],
          },
        },
      },
    },
  });

  return parcelas.map((p) => {
    const { lancamento } = p;
    const ehReembolso = lancamento.statusReembolso !== null;
    if (lancamento.escopo === 'PESSOAL') {
      return {
        contaId: lancamento.contaId,
        escopo: 'PESSOAL' as const,
        ...(lancamento.membroId ? { membroId: lancamento.membroId } : {}),
        valorCentavos: p.valorCentavos,
        ehReembolso,
      };
    }
    return {
      contaId: lancamento.contaId,
      escopo: 'CONJUNTO' as const,
      valorCentavos: p.valorCentavos,
      cotas: ratear(p.valorCentavos, lancamento.rateios),
      ehReembolso,
    };
  });
}

export async function carregarLinhasDaGrade(
  competencia: string,
  contaId?: string,
): Promise<LinhaGrade[]> {
  const parcelas = await prisma.parcela.findMany({
    where: {
      competencia,
      ...PARCELA_VISIVEL,
      ...(contaId ? { lancamento: { contaId, deletadoEm: null } } : {}),
    },
    include: {
      lancamento: {
        include: {
          membro: { select: { nome: true } },
          categoria: { select: { nome: true } },
          conta: { select: { nome: true } },
          terceiro: { select: { nome: true } },
        },
      },
    },
    orderBy: [{ lancamento: { dataCompra: 'asc' } }, { numero: 'asc' }],
  });

  return parcelas.map((p) => ({
    parcelaId: p.id,
    lancamentoId: p.lancamentoId,
    versao: p.lancamento.versao,
    dataCompra: p.lancamento.dataCompra,
    descricao: p.lancamento.descricao,
    lancamentoValorCentavos: p.lancamento.valorCentavos,
    origemValor: p.lancamento.origemValor,
    escopo: p.lancamento.escopo,
    membroId: p.lancamento.membroId,
    membroNome: p.lancamento.membro?.nome ?? null,
    categoriaId: p.lancamento.categoriaId,
    categoriaNome: p.lancamento.categoria.nome,
    numero: p.numero,
    numeroParcelas: p.lancamento.numeroParcelas,
    parcelaInicial: p.lancamento.parcelaInicial,
    parcelaFinal: p.lancamento.parcelaFinal ?? p.lancamento.numeroParcelas,
    valorCentavos: p.valorCentavos,
    contaId: p.lancamento.contaId,
    contaNome: p.lancamento.conta.nome,
    ehReembolso: p.lancamento.statusReembolso !== null,
    terceiroNome:
      p.lancamento.statusReembolso !== null ? (p.lancamento.terceiro?.nome ?? null) : null,
  }));
}

export type LinhaAReceber = {
  lancamentoId: string;
  versao: number;
  descricao: string;
  valorCentavos: number;
  numero: number;
  numeroParcelas: number;
  escopo: 'PESSOAL' | 'CONJUNTO';
  membroNome: string | null;
  terceiroId: string | null;
  terceiroNome: string | null;
  recebido: boolean;
  contaNome: string;
};

export async function carregarReembolsosDaCompetencia(
  competencia: string,
): Promise<LinhaAReceber[]> {
  const parcelas = await prisma.parcela.findMany({
    where: {
      competencia,
      ...PARCELA_VISIVEL,
      lancamento: { deletadoEm: null, statusReembolso: { not: null } },
    },
    select: {
      numero: true,
      valorCentavos: true,
      reembolsoRecebido: true,
      lancamento: {
        select: {
          id: true,
          versao: true,
          descricao: true,
          numeroParcelas: true,
          escopo: true,
          terceiroId: true,
          terceiro: { select: { nome: true } },
          membro: { select: { nome: true } },
          conta: { select: { nome: true } },
        },
      },
    },
    orderBy: [{ lancamento: { dataCompra: 'asc' } }, { numero: 'asc' }],
  });

  return parcelas.map((p) => ({
    lancamentoId: p.lancamento.id,
    versao: p.lancamento.versao,
    descricao: p.lancamento.descricao,
    valorCentavos: p.valorCentavos,
    numero: p.numero,
    numeroParcelas: p.lancamento.numeroParcelas,
    escopo: p.lancamento.escopo,
    membroNome: p.lancamento.membro?.nome ?? null,
    terceiroId: p.lancamento.terceiroId,
    terceiroNome: p.lancamento.terceiro?.nome ?? null,
    recebido: p.reembolsoRecebido,
    contaNome: p.lancamento.conta.nome,
  }));
}
