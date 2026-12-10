type LinhaComTerceiro = { descricao: string; ehReembolso: boolean; devedorNome: string | null };

/**
 * A descricao que a grade mostra: a gravada, mais o nome do terceiro quando o
 * lancamento e de terceiro e o nome foi anotado — "presente 03/10 - Fulana".
 *
 * So exibicao: a descricao gravada nao muda, e o painel de edicao continua
 * mostrando descricao e nome nos seus campos. O nome vem hoje do texto livre
 * `devedorNome`; quando terceiro virar cadastro, muda so a origem, aqui.
 */
export function descricaoDaLinha(linha: LinhaComTerceiro): string {
  const nome = linha.ehReembolso ? linha.devedorNome?.trim() : '';
  return nome ? `${linha.descricao} - ${nome}` : linha.descricao;
}
