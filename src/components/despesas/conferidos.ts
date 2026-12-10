import { useCallback, useMemo, useSyncExternalStore } from 'react';

/**
 * A marca de conferido da grade: so visual, guardada neste navegador. Nada aqui
 * vai ao banco nem muda numero nenhum — ver docs/specs/2026-12-06-melhorias-da-tela-design.md, 2.4.
 */

/**
 * A marca e do lancamento e do numero da parcela, e nao do id da parcela:
 * editar no lugar regera as parcelas com ids novos, e a marca tem que sobreviver.
 */
export function chaveDoConferido(lancamentoId: string, numero: number): string {
  return `${lancamentoId}:${numero}`;
}

/** Uma lista por mes. */
export function chaveDoArmazenamento(competencia: string): string {
  return `lancardespesas:conferidos:${competencia}`;
}

/** Le a lista gravada. Ausencia, JSON quebrado ou qualquer coisa que nao seja lista vira lista vazia. */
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

/** Marca o que nao estava marcado e desmarca o que estava, sem mudar a lista recebida. */
export function alternarConferido(conferidos: ReadonlySet<string>, chave: string): ReadonlySet<string> {
  const novo = new Set(conferidos);
  if (novo.has(chave)) novo.delete(chave);
  else novo.add(chave);
  return novo;
}

/** Em ordem, para o mesmo conjunto gravar sempre o mesmo texto. */
export function serializarConferidos(conferidos: ReadonlySet<string>): string {
  return JSON.stringify([...conferidos].sort());
}

// Quando o navegador recusa o armazenamento (janela anonima, cota cheia), as
// marcas ficam aqui, e duram enquanto a pagina estiver aberta.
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
  // O evento `storage` so dispara nas OUTRAS abas do navegador: cobre marcar em
  // uma aba e olhar em outra. Na propria aba quem avisa e `gravar`.
  window.addEventListener('storage', ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
    window.removeEventListener('storage', ouvinte);
  };
}

/**
 * As marcas de conferido do mes, guardadas neste navegador.
 *
 * `useSyncExternalStore`, e nao `useState` + `useEffect`: o servidor nao conhece
 * o `localStorage`, entao `getServerSnapshot` devolve `null` (nenhuma marca), o
 * React hidrata com isso e troca pelas marcas de verdade logo depois. Ler o
 * `localStorage` na renderizacao faria o HTML divergir do servidor — a armadilha
 * 22 de docs/arquitetura.md —, e `setState` dentro de efeito e recusado pelo lint.
 */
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
