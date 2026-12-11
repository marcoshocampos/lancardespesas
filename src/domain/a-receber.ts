export type LinhaParaAgrupar = {
  terceiroId: string | null;
  terceiroNome: string | null;
  valorCentavos: number;
  recebido: boolean;
};

export type GrupoDoTerceiro<L extends LinhaParaAgrupar> = {
  terceiroId: string | null;
  terceiroNome: string | null;
  linhas: L[];
  totalCentavos: number;
  abertoCentavos: number;
};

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
