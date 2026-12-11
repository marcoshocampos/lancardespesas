import type { Centavos } from './money';

export type ItemAgrupavel = { chave: string; valorCentavos: Centavos };

export type Grupo<T> = {
  chave: string;
  itens: T[];
  subtotalCentavos: Centavos;
  quantidade: number;
};

export function agrupar<T extends ItemAgrupavel>(
  itens: readonly T[],
  ordemDasChaves: readonly string[],
): Grupo<T>[] {
  const acumuladores = new Map<string, { itens: T[]; subtotalCentavos: Centavos }>();

  for (const chave of ordemDasChaves) {
    if (acumuladores.has(chave)) {
      throw new Error(`Chave repetida em ordemDasChaves: ${chave}`);
    }
    acumuladores.set(chave, { itens: [], subtotalCentavos: 0 });
  }

  for (const item of itens) {
    const acumulador = acumuladores.get(item.chave);
    if (!acumulador) {
      throw new Error(`Chave desconhecida em agrupamento: ${item.chave}`);
    }
    acumulador.itens.push(item);
    acumulador.subtotalCentavos += item.valorCentavos;
  }

  return ordemDasChaves.map((chave) => {
    const acumulador = acumuladores.get(chave);
    if (!acumulador) {
      throw new Error(`Falha interna: acumulador ausente para chave ${chave}`);
    }
    return {
      chave,
      itens: acumulador.itens,
      subtotalCentavos: acumulador.subtotalCentavos,
      quantidade: acumulador.itens.length,
    };
  });
}
