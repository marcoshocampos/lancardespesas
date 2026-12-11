import { useCallback, useMemo, useSyncExternalStore } from 'react';

export function chaveDoConferido(lancamentoId: string, numero: number): string {
  return `${lancamentoId}:${numero}`;
}

export function chaveDoArmazenamento(competencia: string): string {
  return `lancardespesas:conferidos:${competencia}`;
}

export function lerConferidos(texto: string | null): ReadonlySet<string> {
  if (texto === null) return new Set();
  try {
    const valor: unknown = JSON.parse(texto);
    if (!Array.isArray(valor)) return new Set();
    return new Set(valor.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

export function alternarConferido(conferidos: ReadonlySet<string>, chave: string): ReadonlySet<string> {
  const novo = new Set(conferidos);
  if (novo.has(chave)) novo.delete(chave);
  else novo.add(chave);
  return novo;
}

export function serializarConferidos(conferidos: ReadonlySet<string>): string {
  return JSON.stringify([...conferidos].sort());
}

// Se o navegador recusa o armazenamento (janela anonima, cota cheia), as marcas ficam so aqui.
const memoria = new Map<string, string>();
const ouvintes = new Set<() => void>();

function lerGravado(chave: string): string | null {
  if (memoria.has(chave)) return memoria.get(chave) ?? null;
  try {
    return window.localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function gravar(chave: string, texto: string): void {
  try {
    window.localStorage.setItem(chave, texto);
    memoria.delete(chave);
  } catch {
    memoria.set(chave, texto);
  }
  for (const ouvinte of ouvintes) ouvinte();
}

function assinar(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  window.addEventListener('storage', ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
    window.removeEventListener('storage', ouvinte);
  };
}

export function useConferidos(competencia: string): {
  conferidos: ReadonlySet<string>;
  alternar: (chave: string) => void;
} {
  const chave = chaveDoArmazenamento(competencia);
  const texto = useSyncExternalStore(
    assinar,
    () => lerGravado(chave),
    () => null,
  );
  const conferidos = useMemo(() => lerConferidos(texto), [texto]);
  const alternar = useCallback(
    (marca: string) => gravar(chave, serializarConferidos(alternarConferido(lerConferidos(lerGravado(chave)), marca))),
    [chave],
  );
  return { conferidos, alternar };
}
