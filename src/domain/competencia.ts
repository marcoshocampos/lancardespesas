import { diaClampeado, partesDaData, type DataISO } from './data';

export type Competencia = string;

const FORMATO = /^(\d{4})-(\d{2})$/;

function montar(ano: number, mes: number): Competencia {
  return `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}`;
}

const NOMES_DOS_MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

function partesDaCompetencia(c: Competencia): { ano: number; mes: number } {
  const casou = FORMATO.exec(c);
  if (!casou) throw new Error(`Competencia invalida: ${c}`);
  const ano = Number(casou[1]);
  const mes = Number(casou[2]);
  if (mes < 1 || mes > 12) throw new Error(`Competencia invalida: ${c}`);
  return { ano, mes };
}

export function competenciaDeCartao(dataCompra: DataISO, diaFechamento: number): Competencia {
  if (!Number.isInteger(diaFechamento) || diaFechamento < 1 || diaFechamento > 31) {
    throw new Error(`Dia de fechamento invalido: ${diaFechamento}`);
  }

  const { ano, mes, dia } = partesDaData(dataCompra);
  const fechamentoEfetivo = diaClampeado(ano, mes, diaFechamento);

  return dia <= fechamentoEfetivo ? montar(ano, mes) : avancarCompetencia(montar(ano, mes), 1);
}

export function competenciaDeDataISO(data: DataISO): Competencia {
  const { ano, mes } = partesDaData(data);
  return montar(ano, mes);
}

export function competenciaDeContaExterna(dataPagamento: DataISO): Competencia {
  return competenciaDeDataISO(dataPagamento);
}

export function avancarCompetencia(c: Competencia, meses: number): Competencia {
  const { ano, mes } = partesDaCompetencia(c);
  const total = ano * 12 + (mes - 1) + meses;
  return montar(Math.floor(total / 12), (total % 12) + 1);
}

export function competenciaBaseDaFatura(fatura: Competencia, numero: number): Competencia {
  if (!Number.isInteger(numero) || numero < 1) {
    throw new Error(`Numero de parcela invalido: ${numero}`);
  }
  return avancarCompetencia(fatura, -(numero - 1));
}

export function mesesAoRedor(centro: Competencia, raio: number): Competencia[] {
  const meses: Competencia[] = [];
  for (let deslocamento = -raio; deslocamento <= raio; deslocamento += 1) {
    meses.push(avancarCompetencia(centro, deslocamento));
  }
  return meses;
}

export function formatarCompetencia(c: Competencia): string {
  const { ano, mes } = partesDaCompetencia(c);
  const nomeDoMes = NOMES_DOS_MESES[mes - 1];
  if (!nomeDoMes) throw new Error(`Competencia invalida: ${c}`);
  return `${nomeDoMes} de ${ano}`;
}

export function compararCompetencias(a: Competencia, b: Competencia): number {
  partesDaCompetencia(a);
  partesDaCompetencia(b);
  return a < b ? -1 : a > b ? 1 : 0;
}
