import { avancarCompetencia, competenciaDeCartao, type Competencia } from './competencia';
import { diaClampeado, type DataISO } from './data';

export type ContaDaRecorrente = {
  tipo: 'CARTAO' | 'EXTERNA';
  diaFechamento: number | null;
};

function montarData(competencia: Competencia, dia: number): DataISO {
  const [ano, mes] = competencia.split('-').map(Number);
  if (!ano || !mes) throw new Error(`Competencia invalida: ${competencia}`);
  const diaEfetivo = diaClampeado(ano, mes, dia);
  return `${competencia}-${String(diaEfetivo).padStart(2, '0')}`;
}

export function dataDaRecorrente(
  competencia: Competencia,
  diaDoMes: number,
  conta: ContaDaRecorrente,
): DataISO {
  if (!Number.isInteger(diaDoMes) || diaDoMes < 1 || diaDoMes > 31) {
    throw new Error(`Dia da recorrente invalido: ${diaDoMes}`);
  }

  if (conta.tipo === 'EXTERNA') return montarData(competencia, diaDoMes);

  const fechamento = conta.diaFechamento;
  if (fechamento === null) throw new Error('Conta de cartao sem dia de fechamento');

  const candidata =
    diaDoMes <= fechamento
      ? montarData(competencia, diaDoMes)
      : montarData(avancarCompetencia(competencia, -1), diaDoMes);

  if (competenciaDeCartao(candidata, fechamento) === competencia) return candidata;

  return montarData(competencia, 1);
}

export type RecorrenteParaTriagem = {
  id: string;
  ativa: boolean;
  competenciaInicio: Competencia;
  contaId: string;
};

export function recorrentesPendentes<T extends RecorrenteParaTriagem>(
  recorrentes: T[],
  competencia: Competencia,
  jaGeradas: ReadonlySet<string>,
  contasTravadas: ReadonlySet<string>,
): T[] {
  return recorrentes.filter(
    (r) =>
      r.ativa &&
      r.competenciaInicio <= competencia &&
      !jaGeradas.has(r.id) &&
      !contasTravadas.has(r.contaId),
  );
}
