import { desdobrarParcela, itensDoResumo, type DestinoDaParte } from '@/domain/partes';
import type { ParcelaResumo } from '@/domain/totais';
import { prisma } from '../db';

export type ParteDaDivisao = {
  id: string;
  destino: DestinoDaParte;
  membroId: string | null;
  terceiroId: string | null;
  terceiroNome: string | null;
  valorCentavos: number;
};

export type DivisaoDaCompra = {
  escopo: 'PESSOAL' | 'CONJUNTO';
  membroId: string | null;
  partes: ParteDaDivisao[];
};

export type LinhaGrade = {
  parcelaId: string;
  chaveDaLinha: string;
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
  parcelaValorCentavos: number;
  contaId: string;
  contaNome: string;
  pago: boolean | null;
  ehReembolso: boolean;
  terceiroNome: string | null;
  parte: ParteDaDivisao | null;
  divisao: DivisaoDaCompra | null;
};

const PARCELA_VISIVEL = { cancelada: false, lancamento: { deletadoEm: null } };

export async function carregarParcelasDaCompetencia(
  competencia: string,
): Promise<ParcelaResumo[]> {
  const parcelas = await prisma.parcela.findMany({
    where: { competencia, ...PARCELA_VISIVEL },
    select: {
      valorCentavos: true,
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
          partes: {
            select: { destino: true, membroId: true, valorCentavos: true },
            orderBy: { ordem: 'asc' },
          },
        },
      },
    },
  });

  return parcelas.flatMap(({ valorCentavos, lancamento }) =>
    itensDoResumo(
      {
        contaId: lancamento.contaId,
        escopo: lancamento.escopo,
        membroId: lancamento.membroId,
        ehReembolso: lancamento.statusReembolso !== null,
        pesos: lancamento.rateios,
        partes: lancamento.partes,
      },
      valorCentavos,
    ),
  );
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
          conta: { select: { nome: true, tipo: true } },
          terceiro: { select: { nome: true } },
          partes: {
            orderBy: { ordem: 'asc' },
            include: { membro: { select: { nome: true } }, terceiro: { select: { nome: true } } },
          },
        },
      },
    },
    orderBy: [{ lancamento: { dataCompra: 'asc' } }, { numero: 'asc' }],
  });

  return parcelas.flatMap((p): LinhaGrade[] => {
    const l = p.lancamento;
    const base = {
      parcelaId: p.id,
      lancamentoId: p.lancamentoId,
      versao: l.versao,
      dataCompra: l.dataCompra,
      descricao: l.descricao,
      lancamentoValorCentavos: l.valorCentavos,
      origemValor: l.origemValor,
      categoriaId: l.categoriaId,
      categoriaNome: l.categoria.nome,
      numero: p.numero,
      numeroParcelas: l.numeroParcelas,
      parcelaInicial: l.parcelaInicial,
      parcelaFinal: l.parcelaFinal ?? l.numeroParcelas,
      parcelaValorCentavos: p.valorCentavos,
      contaId: l.contaId,
      contaNome: l.conta.nome,
      pago: l.conta.tipo === 'EXTERNA' ? p.pago : null,
    };

    if (l.partes.length === 0) {
      const ehReembolso = l.statusReembolso !== null;
      return [
        {
          ...base,
          chaveDaLinha: p.id,
          escopo: l.escopo,
          membroId: l.membroId,
          membroNome: l.membro?.nome ?? null,
          valorCentavos: p.valorCentavos,
          ehReembolso,
          terceiroNome: ehReembolso ? (l.terceiro?.nome ?? null) : null,
          parte: null,
          divisao: null,
        },
      ];
    }

    const nomes = new Map<string, string>();
    if (l.membroId && l.membro) nomes.set(l.membroId, l.membro.nome);
    for (const parte of l.partes) if (parte.membroId && parte.membro) nomes.set(parte.membroId, parte.membro.nome);

    const divisao: DivisaoDaCompra = {
      escopo: l.escopo,
      membroId: l.membroId,
      partes: l.partes.map((parte) => ({
        id: parte.id,
        destino: parte.destino,
        membroId: parte.membroId,
        terceiroId: parte.terceiroId,
        terceiroNome: parte.terceiro?.nome ?? null,
        valorCentavos: parte.valorCentavos,
      })),
    };

    return desdobrarParcela(p.valorCentavos, divisao.partes, divisao).map((item) => ({
      ...base,
      chaveDaLinha: `${p.id}:${item.parte.id}`,
      escopo: item.escopo,
      membroId: item.membroId,
      membroNome: item.membroId ? (nomes.get(item.membroId) ?? null) : null,
      valorCentavos: item.valorCentavos,
      ehReembolso: item.ehReembolso,
      terceiroNome: item.parte.terceiroNome,
      parte: item.parte,
      divisao,
    }));
  });
}

export type LinhaAReceber = {
  lancamentoId: string;
  versao: number;
  descricao: string;
  dataCompra: string;
  valorCentavos: number;
  numero: number;
  numeroParcelas: number;
  escopo: 'PESSOAL' | 'CONJUNTO';
  membroNome: string | null;
  terceiroId: string | null;
  terceiroNome: string | null;
  recebido: boolean;
  contaNome: string;
  parteId: string | null;
  parcelaValorCentavos: number;
};

export async function carregarReembolsosDaCompetencia(
  competencia: string,
): Promise<LinhaAReceber[]> {
  const parcelas = await prisma.parcela.findMany({
    where: {
      competencia,
      ...PARCELA_VISIVEL,
      lancamento: {
        deletadoEm: null,
        OR: [{ statusReembolso: { not: null } }, { partes: { some: { destino: 'TERCEIRO' } } }],
      },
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
          dataCompra: true,
          numeroParcelas: true,
          escopo: true,
          membroId: true,
          terceiroId: true,
          terceiro: { select: { nome: true } },
          membro: { select: { nome: true } },
          conta: { select: { nome: true } },
          partes: {
            orderBy: { ordem: 'asc' },
            select: {
              id: true,
              destino: true,
              membroId: true,
              terceiroId: true,
              valorCentavos: true,
              terceiro: { select: { nome: true } },
              recebidas: { select: { numero: true } },
            },
          },
        },
      },
    },
    orderBy: [{ lancamento: { dataCompra: 'asc' } }, { numero: 'asc' }],
  });

  return parcelas.flatMap((p): LinhaAReceber[] => {
    const l = p.lancamento;
    const base = {
      lancamentoId: l.id,
      versao: l.versao,
      descricao: l.descricao,
      dataCompra: l.dataCompra,
      numero: p.numero,
      numeroParcelas: l.numeroParcelas,
      escopo: l.escopo,
      membroNome: l.membro?.nome ?? null,
      contaNome: l.conta.nome,
      parcelaValorCentavos: p.valorCentavos,
    };

    if (l.partes.length === 0) {
      return [
        {
          ...base,
          valorCentavos: p.valorCentavos,
          terceiroId: l.terceiroId,
          terceiroNome: l.terceiro?.nome ?? null,
          recebido: p.reembolsoRecebido,
          parteId: null,
        },
      ];
    }

    return desdobrarParcela(p.valorCentavos, l.partes, l)
      .filter((item) => item.ehReembolso)
      .map((item) => ({
        ...base,
        valorCentavos: item.valorCentavos,
        terceiroId: item.parte.terceiroId,
        terceiroNome: item.parte.terceiro?.nome ?? null,
        recebido: item.parte.recebidas.some((r) => r.numero === p.numero),
        parteId: item.parte.id,
      }));
  });
}
