export const COOKIE_TEMA = 'tema';

// sistema e a ausencia do cookie, nunca um valor gravado.
export type TemaForcado = 'claro' | 'escuro';

export function ehTemaForcado(valor: string | undefined | null): valor is TemaForcado {
  return valor === 'claro' || valor === 'escuro';
}
