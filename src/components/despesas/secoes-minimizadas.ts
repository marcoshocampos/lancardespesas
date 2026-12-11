// Sem 'use client': a pagina, que e componente de servidor, importa este arquivo.

export const COOKIE_SECOES_MINIMIZADAS = 'secoes-minimizadas';

export const CHAVE_CONJUNTO = 'CONJUNTO';

// Ponto, e nao virgula: a virgula nao e valida em valor de cookie (RFC 6265).
const SEPARADOR = '.';
const CHAVE_VALIDA = /^[A-Za-z0-9_-]{1,64}$/;

export function lerSecoesMinimizadas(valor: string | null | undefined): string[] {
  if (!valor) return [];
  const chaves: string[] = [];
  for (const pedaco of valor.split(SEPARADOR)) {
    if (CHAVE_VALIDA.test(pedaco) && !chaves.includes(pedaco)) chaves.push(pedaco);
  }
  return chaves;
}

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

export function serializarSecoesMinimizadas(chaves: Iterable<string>): string {
  return [...chaves].sort().join(SEPARADOR);
}

export function valorDoCookie(cookies: string): string {
  const prefixo = `${COOKIE_SECOES_MINIMIZADAS}=`;
  const achado = cookies.split('; ').find((parte) => parte.startsWith(prefixo));
  return achado ? achado.slice(prefixo.length) : '';
}
