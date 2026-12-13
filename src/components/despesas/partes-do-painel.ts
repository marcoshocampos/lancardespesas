import { formatarValorDoCampo, reaisParaCentavos } from '@/domain/money';
import type { ParteDigitada, QuemAdiantou } from '@/domain/partes';
import { nomeDoTerceiro, type SituacaoDoNome } from '@/domain/terceiro';
import type { DivisaoDaCompra } from '@/server/repositorios/resumo';

export const DESTINO_CONJUNTO = 'CONJUNTO';
export const DESTINO_TERCEIRO = 'TERCEIRO';

export type LinhaDaParte = { chave: string; destino: string; terceiroNome: string; valorTexto: string };

export const AVISO_DO_TERCEIRO: Partial<Record<SituacaoDoNome, string>> = {
  NOVO: 'Novo: será cadastrado ao salvar.',
  ARQUIVADO: 'Arquivado: volta para a lista ao salvar.',
};

export function centavosDoTexto(texto: string): number | null {
  if (texto.trim() === '') return null;
  try {
    return reaisParaCentavos(texto);
  } catch {
    return null;
  }
}

export function linhasDaDivisao(divisao: DivisaoDaCompra): LinhaDaParte[] {
  return divisao.partes.map((parte) => ({
    chave: parte.id,
    destino: parte.destino === 'MEMBRO' ? (parte.membroId ?? '') : parte.destino,
    terceiroNome: parte.terceiroNome ?? '',
    valorTexto: formatarValorDoCampo(parte.valorCentavos),
  }));
}

export function partesDaDivisao(divisao: DivisaoDaCompra): ParteDigitada[] {
  return divisao.partes.map((parte): ParteDigitada => {
    if (parte.destino === 'MEMBRO') {
      return { destino: 'MEMBRO', membroId: parte.membroId ?? '', valorCentavos: parte.valorCentavos };
    }
    if (parte.destino === 'TERCEIRO') {
      return { destino: 'TERCEIRO', terceiroNome: parte.terceiroNome ?? '', valorCentavos: parte.valorCentavos };
    }
    return { destino: 'CONJUNTO', valorCentavos: parte.valorCentavos };
  });
}

export function quemAdiantouDe(valor: string): QuemAdiantou {
  return valor === DESTINO_CONJUNTO ? { escopo: 'CONJUNTO', membroId: null } : { escopo: 'PESSOAL', membroId: valor };
}

export function lerLinhas(
  linhas: readonly LinhaDaParte[],
): { ok: true; partes: ParteDigitada[] } | { ok: false; erro: string } {
  const partes: ParteDigitada[] = [];
  for (const linha of linhas) {
    if (linha.destino === '') return { ok: false, erro: 'Escolha para quem é cada parte.' };
    const valorCentavos = centavosDoTexto(linha.valorTexto) ?? 0;
    if (linha.destino === DESTINO_CONJUNTO) partes.push({ destino: 'CONJUNTO', valorCentavos });
    else if (linha.destino === DESTINO_TERCEIRO) {
      partes.push({ destino: 'TERCEIRO', terceiroNome: nomeDoTerceiro(linha.terceiroNome), valorCentavos });
    } else partes.push({ destino: 'MEMBRO', membroId: linha.destino, valorCentavos });
  }
  return { ok: true, partes };
}

export function somaDasLinhas(linhas: readonly LinhaDaParte[]): number {
  return linhas.reduce((soma, linha) => soma + (centavosDoTexto(linha.valorTexto) ?? 0), 0);
}

export function temTerceiro(linhas: readonly LinhaDaParte[]): boolean {
  return linhas.some((linha) => linha.destino === DESTINO_TERCEIRO);
}
