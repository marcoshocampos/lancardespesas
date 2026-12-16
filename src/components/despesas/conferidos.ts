import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { DestinoDaParte } from '@/domain/partes';

type ParteConferida = { destino: DestinoDaParte; membroId: string | null; terceiroId: string | null };

// Pelo destino, e nao pelo id da parte: editar as partes troca os ids e apagaria as marcas.
export function chaveDoConferido(lancamentoId: string, numero: number, parte?: ParteConferida | null): string {
  const base = `${lancamentoId}:${numero}`;
  if (!parte) return base;
  if (parte.destino === 'MEMBRO') return `${base}:m-${parte.membroId ?? ''}`;
  if (parte.destino === 'TERCEIRO') return `${base}:t-${parte.terceiroId ?? ''}`;
  return `${base}:c`;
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

export function desmarcarConferidos(conferidos: ReadonlySet<string>, chaves: readonly string[]): ReadonlySet<string> {
  const novo = new Set(conferidos);
  for (const chave of chaves) novo.delete(chave);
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
  desmarcar: (chaves: readonly string[]) => void;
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
  const desmarcar = useCallback(
    (marcas: readonly string[]) =>
      gravar(chave, serializarConferidos(desmarcarConferidos(lerConferidos(lerGravado(chave)), marcas))),
    [chave],
  );
  return { conferidos, alternar, desmarcar };
}
