import { avancarCompetencia } from './competencia';
import type { Faixa } from './parcelamento';
import type { ParcelaAlvo } from './trava';

export type Alcance = 'SO_ESTA' | 'ESTA_E_SEGUINTES' | 'TODAS';

export const ALCANCES: readonly Alcance[] = ['SO_ESTA', 'ESTA_E_SEGUINTES', 'TODAS'];

export type PlanoDeDivisao =
  | { tipo: 'NO_LUGAR'; alcance: Faixa }
  | { tipo: 'DIVIDIR'; original: Faixa; alcance: Faixa; depois: Faixa | null };

type ColunasDaFaixa = { parcelaInicial: number; parcelaFinal: number | null };

export function faixaDoLancamento(l: ColunasDaFaixa & { numeroParcelas: number }): Faixa {
  return { inicial: l.parcelaInicial, final: l.parcelaFinal ?? l.numeroParcelas };
}

export function colunasDaFaixa(faixa: Faixa, numeroParcelas: number): ColunasDaFaixa {
  return {
    parcelaInicial: faixa.inicial,
    parcelaFinal: faixa.final === numeroParcelas ? null : faixa.final,
  };
}

export function alcanceDaFaixa(faixa: Faixa, numero: number, alcance: Alcance): Faixa {
  if (!Number.isInteger(numero) || numero < faixa.inicial || numero > faixa.final) {
    throw new Error(`Parcela ${numero} fora da faixa ${faixa.inicial} a ${faixa.final}`);
  }
  switch (alcance) {
    case 'TODAS':
      return faixa;
    case 'ESTA_E_SEGUINTES':
      return { inicial: numero, final: faixa.final };
    case 'SO_ESTA':
      return { inicial: numero, final: numero };
  }
}

export function planejarDivisao(faixa: Faixa, numero: number, alcance: Alcance): PlanoDeDivisao {
  const alvo = alcanceDaFaixa(faixa, numero, alcance);
  const antes: Faixa | null =
    alvo.inicial > faixa.inicial ? { inicial: faixa.inicial, final: alvo.inicial - 1 } : null;
  const depois: Faixa | null =
    alvo.final < faixa.final ? { inicial: alvo.final + 1, final: faixa.final } : null;

  // O original fica com o pedaco de antes: e onde mora o mes travado, e nao muda de id.
  if (antes) return { tipo: 'DIVIDIR', original: antes, alcance: alvo, depois };
  if (depois) return { tipo: 'DIVIDIR', original: depois, alcance: alvo, depois: null };
  return { tipo: 'NO_LUGAR', alcance: alvo };
}

export const MAXIMO_DE_PARCELAS = 72;

export type LimitesDeParcelas = { minimo: number; maximo: number };

export function limitesDeParcelas(alcance: Faixa, totalAntigo: number): LimitesDeParcelas {
  if (alcance.final !== totalAntigo) return { minimo: totalAntigo, maximo: totalAntigo };
  return { minimo: alcance.inicial, maximo: MAXIMO_DE_PARCELAS };
}

export function faixaEscrita(alcance: Faixa, totalAntigo: number, totalNovo: number): Faixa | null {
  const { minimo, maximo } = limitesDeParcelas(alcance, totalAntigo);
  if (!Number.isInteger(totalNovo) || totalNovo < minimo || totalNovo > maximo) return null;
  return { inicial: alcance.inicial, final: alcance.final === totalAntigo ? totalNovo : alcance.final };
}

export function descreverLimitesDeParcelas({ minimo, maximo }: LimitesDeParcelas): string {
  if (minimo === maximo) return `Nesta parte da compra, o total tem que continuar em ${minimo} parcelas.`;
  return `O total de parcelas tem que ficar entre ${minimo} e ${maximo}.`;
}

export function parcelasDaFaixa(faixa: Faixa, referencia: ParcelaAlvo): ParcelaAlvo[] {
  const parcelas: ParcelaAlvo[] = [];
  for (let numero = faixa.inicial; numero <= faixa.final; numero += 1) {
    parcelas.push({
      numero,
      competencia: avancarCompetencia(referencia.competencia, numero - referencia.numero),
    });
  }
  return parcelas;
}

export function rotuloDaFaixa(faixa: Faixa, numeroParcelas: number): string | null {
  if (faixa.inicial === 1 && faixa.final === numeroParcelas) return null;
  if (faixa.inicial === faixa.final) return `parcela ${faixa.inicial} de ${numeroParcelas}`;
  return `parcelas ${faixa.inicial} a ${faixa.final} de ${numeroParcelas}`;
}
