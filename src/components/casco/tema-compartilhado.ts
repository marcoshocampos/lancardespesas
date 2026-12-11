// Sem 'use client': o layout, que e componente de servidor, importa este arquivo.

export const COOKIE_TEMA = 'tema';

// 'sistema' nao e valor gravado: e a ausencia do cookie.
export type TemaForcado = 'claro' | 'escuro';

export function ehTemaForcado(valor: string | undefined | null): valor is TemaForcado {
  return valor === 'claro' || valor === 'escuro';
}
