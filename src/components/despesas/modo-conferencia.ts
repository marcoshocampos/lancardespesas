// Sem 'use client': a pagina, que e componente de servidor, importa este arquivo.

export const COOKIE_MODO_CONFERENCIA = 'modo-conferencia';

export const MODO_CONFERENCIA_LIGADO = '1';

export function lerModoConferencia(valor: string | null | undefined): boolean {
  return valor === MODO_CONFERENCIA_LIGADO;
}
