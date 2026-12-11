import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = join(import.meta.dirname, '..');
const CAMADAS = ['src/domain', 'src/server'];

function arquivosDeCodigo(pasta: string): string[] {
  return readdirSync(join(RAIZ, pasta), { recursive: true, encoding: 'utf8' })
    .map((caminho) => caminho.replaceAll('\\', '/'))
    .filter((caminho) => caminho.endsWith('.ts') && !caminho.endsWith('.test.ts'))
    .map((caminho) => `${pasta}/${caminho}`);
}

function nomesDaLista(lista: string): string[] {
  return lista
    .split(',')
    .map((item) => item.trim().replace(/^type\s+/, ''))
    .map((item) => item.split(/\s+as\s+/).pop() ?? '')
    .map((item) => item.replace(/[:=].*$/, '').trim())
    .filter((nome) => /^[A-Za-z_$][\w$]*$/.test(nome));
}

function nomesExportados(texto: string): string[] {
  const nomes: string[] = [];
  const declaracao =
    /^export\s+(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|var|type|interface|class|enum)\s+([A-Za-z_$][\w$]*)/gm;
  for (const m of texto.matchAll(declaracao)) nomes.push(m[1] ?? '');
  for (const m of texto.matchAll(/^export\s+(?:const|let)\s+\{([^}]*)\}/gm)) nomes.push(...nomesDaLista(m[1] ?? ''));
  for (const m of texto.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm)) nomes.push(...nomesDaLista(m[1] ?? ''));
  return nomes.filter(Boolean);
}

function nomesDocumentados(): Set<string> {
  const pasta = join(RAIZ, 'docs/api');
  const nomes = new Set<string>();
  for (const arquivo of readdirSync(pasta).filter((a) => a.endsWith('.md'))) {
    const markdown = readFileSync(join(pasta, arquivo), 'utf8');
    for (const trecho of markdown.matchAll(/`([^`\n]+)`/g)) {
      for (const nome of (trecho[1] ?? '').match(/[A-Za-z_$][\w$]*/g) ?? []) nomes.add(nome);
    }
  }
  return nomes;
}

describe('docs/api', () => {
  it.each(CAMADAS)('documenta todo export de %s', (pasta) => {
    const documentados = nomesDocumentados();
    const exportados = arquivosDeCodigo(pasta).flatMap((arquivo) =>
      nomesExportados(readFileSync(join(RAIZ, arquivo), 'utf8')).map((nome) => ({ arquivo, nome })),
    );
    expect(exportados.length).toBeGreaterThan(0);
    const faltando = exportados
      .filter(({ nome }) => !documentados.has(nome))
      .map(({ arquivo, nome }) => `${arquivo}: ${nome}`);
    expect(faltando).toEqual([]);
  });
});
