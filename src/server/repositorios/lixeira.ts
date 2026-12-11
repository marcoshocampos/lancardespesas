import { faixaDoLancamento } from '@/domain/divisao';
import type { Faixa } from '@/domain/parcelamento';
import { prisma } from '../db';

export type ItemDaLixeira = {
  lancamentoId: string;
  versao: number;
  descricao: string;
  valorCentavos: number;
  origemValor: 'POR_PARCELA' | 'TOTAL';
  numeroParcelas: number;
  faixa: Faixa;
  dataCompra: string;
  contaNome: string;
  categoriaNome: string;
  membroNome: string | null;
  escopo: 'PESSOAL' | 'CONJUNTO';
  excluidoEm: Date;
  primeiraCompetencia: string | null;
  ultimaCompetencia: string | null;
};

export async function carregarLixeira(): Promise<ItemDaLixeira[]> {
  const lancamentos = await prisma.lancamento.findMany({
    where: { deletadoEm: { not: null } },
    select: {
      id: true,
      versao: true,
      descricao: true,
      valorCentavos: true,
      origemValor: true,
      numeroParcelas: true,
      parcelaInicial: true,
      parcelaFinal: true,
      dataCompra: true,
      escopo: true,
      deletadoEm: true,
      conta: { select: { nome: true } },
      categoria: { select: { nome: true } },
      membro: { select: { nome: true } },
      parcelas: { select: { competencia: true }, orderBy: { competencia: 'asc' } },
    },
    orderBy: { deletadoEm: 'desc' },
  });

  return lancamentos.map((l) => {
    const competencias = l.parcelas.map((p) => p.competencia);
    return {
      lancamentoId: l.id,
      versao: l.versao,
      descricao: l.descricao,
      valorCentavos: l.valorCentavos,
      origemValor: l.origemValor,
      numeroParcelas: l.numeroParcelas,
      faixa: faixaDoLancamento(l),
      dataCompra: l.dataCompra,
      contaNome: l.conta.nome,
      categoriaNome: l.categoria.nome,
      membroNome: l.membro?.nome ?? null,
      escopo: l.escopo,
      excluidoEm: l.deletadoEm as Date,
      primeiraCompetencia: competencias[0] ?? null,
      ultimaCompetencia: competencias[competencias.length - 1] ?? null,
    };
  });
}
