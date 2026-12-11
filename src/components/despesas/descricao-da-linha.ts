type LinhaComTerceiro = { descricao: string; ehReembolso: boolean; terceiroNome: string | null };

export function descricaoDaLinha(linha: LinhaComTerceiro): string {
  const nome = linha.ehReembolso ? linha.terceiroNome?.trim() : '';
  return nome ? `${linha.descricao} - ${nome}` : linha.descricao;
}
