import type { Centavos } from './money';

export type ParcelaDeGrafico = {
  competencia: string;
  numero: number;
  valorCentavos: Centavos;
  categoriaNome: string;
  categoriaCor: string;
};

export type FatiaDeCategoria = {
  nome: string;
  cor: string;
  valorCentavos: Centavos;
};

export function rankingDeCategorias(parcelas: ParcelaDeGrafico[]): FatiaDeCategoria[] {
  const por = new Map<string, FatiaDeCategoria>();

  for (const p of parcelas) {
    const atual = por.get(p.categoriaNome);
    if (atual) atual.valorCentavos += p.valorCentavos;
    else por.set(p.categoriaNome, { nome: p.categoriaNome, cor: p.categoriaCor, valorCentavos: p.valorCentavos });
  }

  return [...por.values()]
    .filter((f) => f.valorCentavos !== 0)
    .sort((a, b) => b.valorCentavos - a.valorCentavos || a.nome.localeCompare(b.nome, 'pt-BR'));
}

export type MesDaEvolucao = {
  competencia: string;
  novasCentavos: Centavos;
  anterioresCentavos: Centavos;
  totalCentavos: Centavos;
};

export function evolucaoMensal(parcelas: ParcelaDeGrafico[]): MesDaEvolucao[] {
  const por = new Map<string, MesDaEvolucao>();

  for (const p of parcelas) {
    const mes = por.get(p.competencia) ?? {
      competencia: p.competencia,
      novasCentavos: 0,
      anterioresCentavos: 0,
      totalCentavos: 0,
    };
    if (p.numero === 1) mes.novasCentavos += p.valorCentavos;
    else mes.anterioresCentavos += p.valorCentavos;
    mes.totalCentavos += p.valorCentavos;
    por.set(p.competencia, mes);
  }

  return [...por.values()].sort((a, b) => a.competencia.localeCompare(b.competencia));
}

export type MesProjetado = {
  competencia: string;
  valorCentavos: Centavos;
};

export type Projecao = {
  meses: MesProjetado[];
  totalCentavos: Centavos;
  ultimaCompetencia: string | null;
};

export function projecao(parcelas: ParcelaDeGrafico[], aPartirDe: string): Projecao {
  const por = new Map<string, Centavos>();

  for (const p of parcelas) {
    if (p.competencia <= aPartirDe) continue;
    por.set(p.competencia, (por.get(p.competencia) ?? 0) + p.valorCentavos);
  }

  const meses = [...por]
    .map(([competencia, valorCentavos]) => ({ competencia, valorCentavos }))
    .sort((a, b) => a.competencia.localeCompare(b.competencia));

  return {
    meses,
    totalCentavos: meses.reduce((acc, m) => acc + m.valorCentavos, 0),
    ultimaCompetencia: meses.length > 0 ? (meses[meses.length - 1]?.competencia ?? null) : null,
  };
}
