import { formatarBRL, type Centavos } from './money';
import { ratear, type PesoRateio } from './rateio';
import { chaveDoTerceiro } from './terceiro';
import type { ParcelaResumo } from './totais';

export type DestinoDaParte = 'MEMBRO' | 'CONJUNTO' | 'TERCEIRO';

export type ParteDigitada =
  | { destino: 'MEMBRO'; membroId: string; valorCentavos: Centavos }
  | { destino: 'CONJUNTO'; valorCentavos: Centavos }
  | { destino: 'TERCEIRO'; terceiroNome: string; valorCentavos: Centavos };

export type ParteDaCompra = {
  destino: DestinoDaParte;
  membroId: string | null;
  valorCentavos: Centavos;
};

export type QuemAdiantou = { escopo: 'PESSOAL' | 'CONJUNTO'; membroId: string | null };

export type ItemDaParcela<P extends ParteDaCompra> = {
  parte: P;
  valorCentavos: Centavos;
  escopo: 'PESSOAL' | 'CONJUNTO';
  membroId: string | null;
  ehReembolso: boolean;
};

export type CompraDoResumo = {
  contaId: string;
  escopo: 'PESSOAL' | 'CONJUNTO';
  membroId: string | null;
  ehReembolso: boolean;
  pesos: PesoRateio[];
  partes: readonly ParteDaCompra[];
};

export const MAXIMO_DE_PARTES = 20;

const MINIMO_DE_PARTES = 2;

export function fatiasDaParcela(valorParcela: Centavos, valores: readonly Centavos[]): Centavos[] {
  const soma = valores.reduce((acc, v) => acc + v, 0);
  if (valores.length === 0 || soma <= 0) throw new Error('Partes sem valor para fatiar a parcela');

  const absoluto = Math.abs(valorParcela);
  // BigInt: parcela vezes parte passa de 2^53 em valor grande, e o Number arredondaria calado.
  const fatias = valores.map((v) => Number((BigInt(absoluto) * BigInt(v)) / BigInt(soma)));
  const distribuido = fatias.reduce((acc, f) => acc + f, 0);
  const primeira = fatias[0];
  if (primeira !== undefined) fatias[0] = primeira + (absoluto - distribuido);

  return valorParcela < 0 ? fatias.map((f) => -f) : fatias;
}

export function escalarPartes(partes: readonly ParteDigitada[], valorCentavos: Centavos): ParteDigitada[] {
  const fatias = fatiasDaParcela(valorCentavos, partes.map((p) => p.valorCentavos));
  return partes.map((parte, i) => ({ ...parte, valorCentavos: fatias[i] ?? 0 }));
}

export function descreverSoma(soma: Centavos, valor: Centavos): string {
  const base = `${formatarBRL(soma)} de ${formatarBRL(valor)}`;
  if (soma < valor) return `${base} — faltam ${formatarBRL(valor - soma)}`;
  if (soma > valor) return `${base} — passou ${formatarBRL(soma - valor)}`;
  return base;
}

function chaveDoDestino(parte: ParteDigitada): string {
  if (parte.destino === 'MEMBRO') return `MEMBRO:${parte.membroId}`;
  if (parte.destino === 'TERCEIRO') return `TERCEIRO:${chaveDoTerceiro(parte.terceiroNome)}`;
  return 'CONJUNTO';
}

export function problemaDasPartes(
  partes: readonly ParteDigitada[],
  valorCentavos: Centavos,
  adiantou: QuemAdiantou,
): string | null {
  if (partes.length < MINIMO_DE_PARTES) return 'Divida em pelo menos duas partes.';
  if (valorCentavos <= 0) return 'Estorno não se divide: a compra dividida tem valor maior que zero.';
  if (partes.some((p) => p.valorCentavos <= 0)) return 'Toda parte precisa de um valor maior que zero.';
  if (partes.some((p) => p.destino === 'TERCEIRO' && chaveDoTerceiro(p.terceiroNome) === '')) {
    return 'Diga quem vai devolver cada parte de terceiro.';
  }
  const chaves = partes.map(chaveDoDestino);
  if (new Set(chaves).size !== chaves.length) {
    return 'Cada destino aparece numa parte só: junte as partes repetidas.';
  }
  const temTerceiro = partes.some((p) => p.destino === 'TERCEIRO');
  if (temTerceiro && adiantou.escopo === 'PESSOAL' && adiantou.membroId === null) {
    return 'Diga quem adiantou o dinheiro.';
  }
  return null;
}

export function validarPartes(
  partes: readonly ParteDigitada[],
  valorCentavos: Centavos,
  adiantou: QuemAdiantou,
): string | null {
  const problema = problemaDasPartes(partes, valorCentavos, adiantou);
  if (problema) return problema;
  const soma = partes.reduce((acc, p) => acc + p.valorCentavos, 0);
  if (soma !== valorCentavos) {
    return `As partes não fecham com o valor da compra: ${descreverSoma(soma, valorCentavos)}.`;
  }
  return null;
}

export function desdobrarParcela<P extends ParteDaCompra>(
  valorParcela: Centavos,
  partes: readonly P[],
  adiantou: QuemAdiantou,
): ItemDaParcela<P>[] {
  const fatias = fatiasDaParcela(valorParcela, partes.map((p) => p.valorCentavos));
  return partes.map((parte, i) => {
    const valorCentavos = fatias[i] ?? 0;
    if (parte.destino === 'MEMBRO') {
      if (parte.membroId === null) throw new Error('Parte de membro sem membro');
      return { parte, valorCentavos, escopo: 'PESSOAL', membroId: parte.membroId, ehReembolso: false };
    }
    if (parte.destino === 'CONJUNTO') {
      return { parte, valorCentavos, escopo: 'CONJUNTO', membroId: null, ehReembolso: false };
    }
    return {
      parte,
      valorCentavos,
      escopo: adiantou.escopo,
      membroId: adiantou.escopo === 'PESSOAL' ? adiantou.membroId : null,
      ehReembolso: true,
    };
  });
}

type ItemSemParte = Omit<ItemDaParcela<ParteDaCompra>, 'parte'>;

export function itensDoResumo(compra: CompraDoResumo, valorParcela: Centavos): ParcelaResumo[] {
  const itens: ItemSemParte[] =
    compra.partes.length === 0
      ? [
          {
            valorCentavos: valorParcela,
            escopo: compra.escopo,
            membroId: compra.membroId,
            ehReembolso: compra.ehReembolso,
          },
        ]
      : desdobrarParcela(valorParcela, compra.partes, compra);

  return itens.map((item): ParcelaResumo =>
    item.escopo === 'PESSOAL'
      ? {
          contaId: compra.contaId,
          escopo: 'PESSOAL',
          ...(item.membroId ? { membroId: item.membroId } : {}),
          valorCentavos: item.valorCentavos,
          ehReembolso: item.ehReembolso,
        }
      : {
          contaId: compra.contaId,
          escopo: 'CONJUNTO',
          valorCentavos: item.valorCentavos,
          cotas: ratear(item.valorCentavos, compra.pesos),
          ehReembolso: item.ehReembolso,
        },
  );
}

export function valorDoCasal(valorParcela: Centavos, partes: readonly ParteDaCompra[]): Centavos {
  const fatias = fatiasDaParcela(valorParcela, partes.map((p) => p.valorCentavos));
  return partes.reduce((acc, parte, i) => (parte.destino === 'TERCEIRO' ? acc : acc + (fatias[i] ?? 0)), 0);
}

const LISTA_DE_NOMES = new Intl.ListFormat('pt-BR', { style: 'long', type: 'conjunction' });

export function nomesDosTerceiros(nomes: readonly string[]): string | null {
  return nomes.length === 0 ? null : LISTA_DE_NOMES.format(nomes);
}
