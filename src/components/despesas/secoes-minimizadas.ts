/**
 * As secoes do Despesas que a pessoa minimizou, guardadas num cookie.
 *
 * Cookie, e nao `localStorage` como a marca de conferido: o servidor le o
 * cookie, e a pagina ja chega com a secao fechada. Com `localStorage` a secao
 * apareceria aberta e fecharia meio segundo depois, a cada carregamento (ver
 * a armadilha 26 de arquitetura.md e a spec 2026-12-09, secao 3.2).
 *
 * Arquivo sem `'use client'`, porque a pagina, que e componente de servidor,
 * le o mesmo nome de cookie que a grade grava — o mesmo arranjo de
 * `tema-compartilhado.ts`.
 */

export const COOKIE_SECOES_MINIMIZADAS = 'secoes-minimizadas';

/**
 * A chave da secao Conjunto. Literal: nao colide com um membroId, que e
 * sempre cuid(). E tambem o destino de lancamento PESSOAL sem membro, que nao
 * deveria existir.
 */
export const CHAVE_CONJUNTO = 'CONJUNTO';

/**
 * Ponto, e nao virgula: a virgula nao e caractere valido em valor de cookie
 * (RFC 6265), e as chaves sao cuid ou CONJUNTO, so letras e numeros.
 */
const SEPARADOR = '.';
const CHAVE_VALIDA = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Le o valor do cookie. Pedaco malformado e repetido e descartado; ausencia e
 * lixo viram nenhuma secao minimizada. Nao confere se a chave e de um membro
 * que existe: uma chave sem secao so nunca casa com nada.
 */
export function lerSecoesMinimizadas(valor: string | null | undefined): string[] {
  if (!valor) return [];
  const chaves: string[] = [];
  for (const pedaco of valor.split(SEPARADOR)) {
    if (CHAVE_VALIDA.test(pedaco) && !chaves.includes(pedaco)) chaves.push(pedaco);
  }
  return chaves;
}

/** Um conjunto novo, com a secao minimizada ou aberta. Nao altera o recebido. */
export function definirMinimizada(
  atuais: ReadonlySet<string>,
  chave: string,
  minimizada: boolean,
): Set<string> {
  const proximas = new Set(atuais);
  if (minimizada) proximas.add(chave);
  else proximas.delete(chave);
  return proximas;
}

/** Em ordem, para o mesmo conjunto dar sempre o mesmo valor. */
export function serializarSecoesMinimizadas(chaves: Iterable<string>): string {
  return [...chaves].sort().join(SEPARADOR);
}

/**
 * O valor cru do cookie das secoes dentro de um `document.cookie` inteiro.
 * Vazio quando ausente — o mesmo que o leitor trata como nenhuma secao.
 */
export function valorDoCookie(cookies: string): string {
  const prefixo = `${COOKIE_SECOES_MINIMIZADAS}=`;
  const achado = cookies.split('; ').find((parte) => parte.startsWith(prefixo));
  return achado ? achado.slice(prefixo.length) : '';
}
