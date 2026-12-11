import { normalizarTexto } from './busca';

export const MAXIMO_DO_NOME_DO_TERCEIRO = 80;

export function nomeDoTerceiro(nome: string): string {
  return nome.replace(/\s+/g, ' ').trim();
}

// A funcao SQL chave_terceiro, da migration dos terceiros, repete esta regra: mudou aqui, muda la.
export function chaveDoTerceiro(nome: string): string {
  return normalizarTexto(nomeDoTerceiro(nome));
}

export type SituacaoDoNome = 'VAZIO' | 'CADASTRADO' | 'ARQUIVADO' | 'NOVO';

export function situacaoDoNome(
  nome: string,
  terceiros: readonly { nome: string; arquivado: boolean }[],
): SituacaoDoNome {
  const chave = chaveDoTerceiro(nome);
  if (chave === '') return 'VAZIO';
  const achado = terceiros.find((t) => chaveDoTerceiro(t.nome) === chave);
  if (!achado) return 'NOVO';
  return achado.arquivado ? 'ARQUIVADO' : 'CADASTRADO';
}
