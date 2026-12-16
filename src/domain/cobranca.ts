import { formatarBRL, type Centavos } from './money';

export type ItemDaCobranca = {
  dataCompra: string;
  descricao: string;
  valorCentavos: Centavos;
  numero: number;
  numeroParcelas: number;
  parcelaValorCentavos: Centavos;
  parteId: string | null;
  recebido: boolean;
};

function complemento(item: ItemDaCobranca): string {
  const pedacos: string[] = [];
  if (item.numeroParcelas > 1) pedacos.push(`parcela ${item.numero}/${item.numeroParcelas}`);
  if (item.parteId !== null) pedacos.push(`sua parte de ${formatarBRL(item.parcelaValorCentavos)}`);
  return pedacos.length === 0 ? '' : ` (${pedacos.join(', ')})`;
}

function linhaDoItem(item: ItemDaCobranca): string {
  const dia = item.dataCompra.slice(8, 10);
  const mes = item.dataCompra.slice(5, 7);
  return `• ${dia}/${mes} · ${item.descricao}${complemento(item)} — ${formatarBRL(item.valorCentavos)}`;
}

export function montarCobranca(terceiroNome: string, itens: readonly ItemDaCobranca[]): string | null {
  const emAberto = itens.filter((item) => !item.recebido);
  if (emAberto.length === 0) return null;
  const total = emAberto.reduce((soma, item) => soma + item.valorCentavos, 0);
  return [
    `Oi, ${terceiroNome}! Tudo bem?`,
    'Segue o que ficou em aberto:',
    '',
    ...emAberto.map(linhaDoItem),
    '',
    `*Total: ${formatarBRL(total)}*`,
    '',
    'Obrigado!',
  ].join('\n');
}
