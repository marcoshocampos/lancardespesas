import type { ParcelaDeGrafico } from '@/domain/graficos';
import { valorDoCasal } from '@/domain/partes';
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
      lancamento: {
        select: {
          categoria: { select: { nome: true, cor: true } },
          partes: { select: { destino: true, membroId: true, valorCentavos: true }, orderBy: { ordem: 'asc' } },
        },
      },
    },
  });

  return parcelas.flatMap((p) => {
    const { partes, categoria } = p.lancamento;
    const valorCentavos = partes.length === 0 ? p.valorCentavos : valorDoCasal(p.valorCentavos, partes);
    if (partes.length > 0 && valorCentavos === 0) return [];
    return [
      {
        competencia: p.competencia,
        numero: p.numero,
        valorCentavos,
        categoriaNome: categoria.nome,
        categoriaCor: categoria.cor,
      },
    ];
  });
}
