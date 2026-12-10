/**
 * A secao *A receber de terceiros* do Resumo, agrupada por terceiro: o total de
 * cada um para cobrar no mes (pedido 5; spec 2026-12-09-terceiros-como-cadastro,
 * 3.3). Puro porque e dinheiro somado, e o PDF do bloco 4 vai precisar do mesmo
 * agrupamento.
 */

/** O minimo de uma linha do A receber que o agrupamento olha. */
export type LinhaParaAgrupar = {
  /** `null` e reembolso antigo, de antes de o terceiro ser obrigatorio. */
  terceiroId: string | null;
  terceiroNome: string | null;
  /** O valor DA PARCELA, em centavos: e o que cai neste mes. */
  valorCentavos: number;
  /** Se ja devolveram esta parcela. */
  recebido: boolean;
};

export type GrupoDoTerceiro<L extends LinhaParaAgrupar> = {
  /** `null` no grupo *Sem terceiro*. */
  terceiroId: string | null;
  terceiroNome: string | null;
  /** Na ordem em que chegaram: a do repositorio, data da compra e depois parcela. */
  linhas: L[];
  totalCentavos: number;
  /** A soma das linhas ainda nao devolvidas. */
  abertoCentavos: number;
};

/**
 * Um grupo por terceiro, em ordem alfabetica do nome, sem diferenca de acento
 * nem de caixa; o grupo sem terceiro, se houver, por ultimo. O agrupamento e
 * pelo id, e nao pelo nome: dois terceiros nunca tem a mesma chave, mas o id e
 * o que a linha carrega de certo.
 */
export function agruparPorTerceiro<L extends LinhaParaAgrupar>(
  linhas: readonly L[],
): GrupoDoTerceiro<L>[] {
  const grupos = new Map<string | null, GrupoDoTerceiro<L>>();

  for (const linha of linhas) {
    let grupo = grupos.get(linha.terceiroId);
    if (!grupo) {
      grupo = {
        terceiroId: linha.terceiroId,
        terceiroNome: linha.terceiroId === null ? null : linha.terceiroNome,
        linhas: [],
        totalCentavos: 0,
        abertoCentavos: 0,
      };
      grupos.set(linha.terceiroId, grupo);
    }
    grupo.linhas.push(linha);
    grupo.totalCentavos += linha.valorCentavos;
    if (!linha.recebido) grupo.abertoCentavos += linha.valorCentavos;
  }

  return [...grupos.values()].sort(compararGrupos);
}

function compararGrupos<L extends LinhaParaAgrupar>(a: GrupoDoTerceiro<L>, b: GrupoDoTerceiro<L>): number {
  if (a.terceiroId === null) return b.terceiroId === null ? 0 : 1;
  if (b.terceiroId === null) return -1;
  return (a.terceiroNome ?? '').localeCompare(b.terceiroNome ?? '', 'pt-BR', { sensitivity: 'base' });
}
