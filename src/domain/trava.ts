import {
  avancarCompetencia,
  competenciaBaseDaFatura,
  competenciaDeCartao,
  competenciaDeContaExterna,
  formatarCompetencia,
  type Competencia,
} from './competencia';

export const RAIO_DA_FATURA = 12;

export type FaturaTravada = { contaId: string; competencia: Competencia };

export type ParcelaAlvo = { numero: number; competencia: Competencia };

export type Trava = {
  numero: number;
  numeroParcelas: number;
  competencia: Competencia;
  contaNome: string;
};

export function competenciasTravadasDaConta(
  travadas: readonly FaturaTravada[],
  contaId: string,
): Set<Competencia> {
  return new Set(travadas.filter((f) => f.contaId === contaId).map((f) => f.competencia));
}

export function acharTrava(
  parcelas: readonly ParcelaAlvo[],
  travadas: ReadonlySet<Competencia>,
): ParcelaAlvo | null {
  let achada: ParcelaAlvo | null = null;
  for (const parcela of parcelas) {
    if (!travadas.has(parcela.competencia)) continue;
    if (achada === null || parcela.numero < achada.numero) achada = parcela;
  }
  return achada;
}

export function descreverTrava(trava: Trava): string {
  const mes = formatarCompetencia(trava.competencia);
  const soOMes = mes.slice(0, mes.indexOf(' de '));
  const parcelado = trava.numeroParcelas > 1;
  const quem = parcelado ? `A parcela ${trava.numero}` : 'Esse lançamento';
  const objeto = parcelado ? 'mudá-la' : 'mudá-lo';
  return (
    `${quem} cai em ${mes}, e a fatura do ${trava.contaNome} desse mês está travada. ` +
    `Destrave-a no Resumo de ${soOMes} para ${objeto}.`
  );
}

type ContaDaData = { tipo: 'CARTAO' | 'EXTERNA'; diaFechamento: number | null };

const DATA_COMPLETA = /^\d{4}-\d{2}-\d{2}$/;

export function divergenciaDaData(
  dataCompra: string,
  conta: ContaDaData,
  fatura: Competencia,
  numero: number,
): Competencia | null {
  if (!DATA_COMPLETA.test(dataCompra)) return null;

  let basePelaData: Competencia;
  try {
    basePelaData =
      conta.tipo === 'CARTAO' && conta.diaFechamento !== null
        ? competenciaDeCartao(dataCompra, conta.diaFechamento)
        : competenciaDeContaExterna(dataCompra);
  } catch {
    return null;
  }

  if (basePelaData === competenciaBaseDaFatura(fatura, numero)) return null;
  return avancarCompetencia(basePelaData, numero - 1);
}
