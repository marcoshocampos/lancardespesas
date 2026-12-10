import { normalizarTexto } from './busca';

/**
 * O terceiro: quem vai devolver um reembolso. E cadastro proprio desde o bloco 2
 * (docs/specs/2026-12-09-terceiros-como-cadastro-design.md). Antes era o texto
 * livre `Lancamento.devedorNome`, e somar por texto juntava errado: "Fulana",
 * "fulana" e "Fulana " eram tres devedores.
 */

/** O teto do nome: o mesmo do campo de texto de antes, para os nomes de hoje caberem. */
export const MAXIMO_DO_NOME_DO_TERCEIRO = 80;

/**
 * O nome como e gravado e exibido: pontas aparadas e espacos do meio reduzidos
 * a um. Maiuscula e acento ficam como a pessoa digitou.
 */
export function nomeDoTerceiro(nome: string): string {
  return nome.replace(/\s+/g, ' ').trim();
}

/**
 * A chave que decide se dois nomes sao o mesmo terceiro: o nome sem acento, em
 * minusculas e sem espaco sobrando. "Fulana", "fulana" e "  FULÂNA " dao a
 * mesma chave, que e coluna unica no banco.
 *
 * A migration repete esta regra em SQL, na funcao `chave_terceiro`, para ligar
 * os nomes que ja existiam. As duas tem que dar o mesmo resultado, e um teste de
 * banco compara (`repositorios/terceiro.test.ts`). Mudou aqui, muda la.
 *
 * Limite conhecido: o `\s` do Postgres segue o locale do banco e o do JS e fixo;
 * U+FEFF, U+2007 e U+202F no MEIO do nome podem dar chaves diferentes; U+0085 (NEL,
 * que nem `trim()` nem `\s` do JS reconhecem) pode divergir tambem nas pontas.
 * Aceito e documentado (docs/decisoes.md).
 */
export function chaveDoTerceiro(nome: string): string {
  return normalizarTexto(nomeDoTerceiro(nome));
}

export type SituacaoDoNome = 'VAZIO' | 'CADASTRADO' | 'ARQUIVADO' | 'NOVO';

/**
 * O que vai acontecer com o nome digitado no painel quando o lancamento for
 * salvo: nada a resolver, um terceiro que ja existe, um arquivado que volta para
 * a lista, ou um terceiro novo. Compara pela chave, como a gravacao.
 */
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
