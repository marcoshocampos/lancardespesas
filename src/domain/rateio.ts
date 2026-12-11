import type { Centavos } from './money';

export type PesoRateio = { membroId: string; percentual: number };
export type Cota = { membroId: string; valorCentavos: Centavos };

export function pesosMeioAMeio(membroIds: string[]): PesoRateio[] {
  if (membroIds.length === 0) throw new Error('Rateio exige ao menos um membro');
  const percentual = 100 / membroIds.length;
  return membroIds.map((membroId) => ({ membroId, percentual }));
}

export function ratear(valorCentavos: Centavos, pesos: PesoRateio[]): Cota[] {
  if (pesos.length === 0) throw new Error('Rateio exige ao menos um membro');

  const soma = pesos.reduce((acc, p) => acc + p.percentual, 0);
  if (Math.abs(soma - 100) > 1e-9) {
    throw new Error(`Percentuais devem somar 100, somaram ${soma}`);
  }

  const negativo = valorCentavos < 0;
  const absoluto = Math.abs(valorCentavos);

  const cotas = pesos.map((peso) => ({
    membroId: peso.membroId,
    valorCentavos: Math.trunc((absoluto * peso.percentual) / 100),
  }));

  // A sobra vai sempre para o primeiro peso, nunca alterna — ver docs/api/dominio.md#rateiots
  const distribuido = cotas.reduce((acc, c) => acc + c.valorCentavos, 0);
  const primeira = cotas[0];
  if (primeira) primeira.valorCentavos += absoluto - distribuido;

  return negativo
    ? cotas.map((c) => ({ ...c, valorCentavos: -c.valorCentavos }))
    : cotas;
}
