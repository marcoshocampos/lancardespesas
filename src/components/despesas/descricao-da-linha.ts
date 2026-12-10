type LinhaComTerceiro = { descricao: string; ehReembolso: boolean; terceiroNome: string | null };

/**
 * A descricao que a grade mostra: a gravada, mais o nome do terceiro quando o
 * lancamento e de terceiro e tem um — "presente 03/10 - Fulana".
 *
 * So exibicao: a descricao gravada nao muda, e o painel de edicao continua
 * mostrando descricao e terceiro nos seus campos. O nome vem do cadastro de
 * terceiros, entao renomear em Configuracoes muda a linha.
 */
export function descricaoDaLinha(linha: LinhaComTerceiro): string {
  const nome = linha.ehReembolso ? linha.terceiroNome?.trim() : '';
  return nome ? `${linha.descricao} - ${nome}` : linha.descricao;
}
