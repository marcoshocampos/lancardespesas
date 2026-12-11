import { avancarCompetencia, type Competencia } from './competencia';
import type { Centavos } from './money';

export type OrigemValor = 'POR_PARCELA' | 'TOTAL';

export type EntradaParcelamento = {
  valorCentavos: Centavos;
  origem: OrigemValor;
  numeroParcelas: number;
  competenciaBase: Competencia;
};

export type ParcelaGerada = {
  numero: number;
  valorCentavos: Centavos;
  competencia: Competencia;
};

export type Faixa = { inicial: number; final: number };

export function gerarParcelas(entrada: EntradaParcelamento, faixa?: Faixa): ParcelaGerada[] {
  const { valorCentavos, origem, numeroParcelas, competenciaBase } = entrada;

  if (!Number.isInteger(numeroParcelas) || numeroParcelas < 1) {
    throw new Error(`Numero de parcelas invalido: ${numeroParcelas}`);
  }
  if (valorCentavos < 0 && numeroParcelas > 1) {
    throw new Error('Estorno nao pode ser parcelado');
  }

  const valores: Centavos[] = [];
  if (origem === 'POR_PARCELA') {
    for (let i = 0; i < numeroParcelas; i += 1) valores.push(valorCentavos);
  } else {
    const base = Math.trunc(valorCentavos / numeroParcelas);
    for (let i = 0; i < numeroParcelas - 1; i += 1) valores.push(base);
    valores.push(valorCentavos - base * (numeroParcelas - 1));
  }

  const todas = valores.map((valor, indice) => ({
    numero: indice + 1,
    valorCentavos: valor,
    competencia: avancarCompetencia(competenciaBase, indice),
  }));
  if (!faixa) return todas;

  if (
    !Number.isInteger(faixa.inicial) ||
    !Number.isInteger(faixa.final) ||
    faixa.inicial < 1 ||
    faixa.final < faixa.inicial ||
    faixa.final > numeroParcelas
  ) {
    throw new Error(`Faixa invalida: ${faixa.inicial} a ${faixa.final} de ${numeroParcelas}`);
  }
  return todas.filter((p) => p.numero >= faixa.inicial && p.numero <= faixa.final);
}
