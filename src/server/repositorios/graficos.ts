import type { ParcelaDeGrafico } from '@/domain/graficos';
import { prisma } from '../db';

export async function carregarParcelasParaGraficos(): Promise<ParcelaDeGrafico[]> {
  const parcelas = await prisma.parcela.findMany({
    where: {
      cancelada: false,
      lancamento: { deletadoEm: null, statusReembolso: null },
    },
    select: {
      competencia: true,
      numero: true,
      valorCentavos: true,
      lancamento: { select: { categoria: { select: { nome: true, cor: true } } } },
    },
  });

  return parcelas.map((p) => ({
    competencia: p.competencia,
    numero: p.numero,
    valorCentavos: p.valorCentavos,
    categoriaNome: p.lancamento.categoria.nome,
    categoriaCor: p.lancamento.categoria.cor,
  }));
}
