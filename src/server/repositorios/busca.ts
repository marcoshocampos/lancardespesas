import { competenciaDeDestino, correspondeABusca, interpretarBusca } from '@/domain/busca';
import { faixaDoLancamento } from '@/domain/divisao';
import type { Faixa } from '@/domain/parcelamento';
import { prisma } from '../db';

export const LIMITE_DA_BUSCA = 50;

export type ItemDaBusca = {
  lancamentoId: string;
  descricao: string;
  dataCompra: string;
  totalCentavos: number;
  numeroParcelas: number;
  faixa: Faixa;
  contaNome: string;
  categoriaNome: string;
  membroNome: string | null;
  escopo: 'PESSOAL' | 'CONJUNTO';
  ehReembolso: boolean;
  terceiroNome: string | null;
  primeiraCompetencia: string | null;
  ultimaCompetencia: string | null;
  competenciaDestino: string | null;
};

export type ResultadoDaBusca = {
  itens: ItemDaBusca[];
  total: number;
};

export async function buscarLancamentos(
  termo: string,
  competenciaDeOrigem: string,
  limite: number = LIMITE_DA_BUSCA,
): Promise<ResultadoDaBusca> {
  const busca = interpretarBusca(termo);
  if (!busca) return { itens: [], total: 0 };

  // Carrega tudo e filtra em memoria de proposito — ver docs/api/servidor.md#repositoriosbuscats
  const lancamentos = await prisma.lancamento.findMany({
    where: { deletadoEm: null },
    select: {
      id: true,
      descricao: true,
      dataCompra: true,
      numeroParcelas: true,
      parcelaInicial: true,
      parcelaFinal: true,
      escopo: true,
      terceiro: { select: { nome: true } },
      statusReembolso: true,
      conta: { select: { nome: true } },
      categoria: { select: { nome: true } },
      membro: { select: { nome: true } },
      parcelas: {
        select: { competencia: true, valorCentavos: true, cancelada: true },
        orderBy: { numero: 'asc' },
      },
    },
    orderBy: [{ dataCompra: 'desc' }, { criadoEm: 'desc' }],
  });

  const encontrados = lancamentos.filter((l) =>
    correspondeABusca(busca, {
      descricao: l.descricao,
      terceiroNome: l.statusReembolso !== null ? (l.terceiro?.nome ?? null) : null,
      parcelas: l.parcelas,
    }),
  );

  return {
    total: encontrados.length,
    itens: encontrados.slice(0, limite).map((l) => {
      const ativas = l.parcelas.filter((p) => !p.cancelada).map((p) => p.competencia);
      return {
        lancamentoId: l.id,
        descricao: l.descricao,
        dataCompra: l.dataCompra,
        totalCentavos: l.parcelas.reduce((soma, p) => soma + p.valorCentavos, 0),
        numeroParcelas: l.numeroParcelas,
        faixa: faixaDoLancamento(l),
        contaNome: l.conta.nome,
        categoriaNome: l.categoria.nome,
        membroNome: l.membro?.nome ?? null,
        escopo: l.escopo,
        ehReembolso: l.statusReembolso !== null,
        terceiroNome: l.statusReembolso !== null ? (l.terceiro?.nome ?? null) : null,
        primeiraCompetencia: ativas[0] ?? null,
        ultimaCompetencia: ativas[ativas.length - 1] ?? null,
        competenciaDestino: competenciaDeDestino(ativas, competenciaDeOrigem),
      };
    }),
  };
}
