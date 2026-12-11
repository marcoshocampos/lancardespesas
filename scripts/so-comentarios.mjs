#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const NOVOS_PERMITIDOS = new Set(['scripts/so-comentarios.mjs', 'scripts/docs-api.test.ts']);
const FUNCOES_DE_TESTE = new Set(['it', 'test', 'describe']);

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

function linhas(texto) {
  return texto.split('\n').map((l) => l.trim()).filter(Boolean);
}

function ehCodigo(caminho) {
  if (/^src\/components\/ui\//.test(caminho)) return false;
  if (/^prisma\/migrations\//.test(caminho)) return false;
  if (/\.d\.ts$/.test(caminho)) return false;
  if (caminho === 'prisma/schema.prisma') return true;
  if (!/\.(ts|tsx|mjs)$/.test(caminho)) return false;
  return /^(src|scripts|prisma|e2e)\//.test(caminho) || !caminho.includes('/');
}

function ehTeste(caminho) {
  return /\.test\.tsx?$/.test(caminho) || /^e2e\/.+\.spec\.ts$/.test(caminho);
}

function tipoDeScript(caminho) {
  if (caminho.endsWith('.tsx')) return ts.ScriptKind.TSX;
  if (caminho.endsWith('.mjs')) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function raizDaChamada(expressao) {
  let atual = expressao;
  for (;;) {
    if (ts.isIdentifier(atual)) return atual.text;
    if (ts.isPropertyAccessExpression(atual) || ts.isCallExpression(atual)) {
      atual = atual.expression;
      continue;
    }
    return null;
  }
}

function ehTitulo(argumento) {
  return (
    argumento !== undefined &&
    (ts.isStringLiteral(argumento) || ts.isNoSubstitutionTemplateLiteral(argumento) || ts.isTemplateExpression(argumento))
  );
}

function normalizarCodigo(caminho, texto) {
  const fonte = ts.createSourceFile(caminho, texto, ts.ScriptTarget.Latest, true, tipoDeScript(caminho));
  const teste = ehTeste(caminho);
  const transformador = (contexto) => {
    const visitar = (no) => {
      if (ts.isJsxExpression(no) && no.expression === undefined) return undefined;
      if (ts.isJsxText(no) && no.containsOnlyTriviaWhiteSpaces) return undefined;
      if (
        teste &&
        ts.isCallExpression(no) &&
        FUNCOES_DE_TESTE.has(raizDaChamada(no.expression) ?? '') &&
        ehTitulo(no.arguments[0])
      ) {
        const [, ...resto] = no.arguments;
        return ts.factory.updateCallExpression(
          no,
          ts.visitNode(no.expression, visitar),
          no.typeArguments,
          [ts.factory.createStringLiteral('<titulo>'), ...resto.map((a) => ts.visitNode(a, visitar))],
        );
      }
      return ts.visitEachChild(no, visitar, contexto);
    };
    return (raiz) => ts.visitNode(raiz, visitar);
  };
  const resultado = ts.transform(fonte, [transformador]);
  const impresso = ts.createPrinter({ removeComments: true }).printFile(resultado.transformed[0]);
  resultado.dispose();
  return impresso;
}

function normalizarPrisma(texto) {
  return linhas(texto.replace(/\/\/.*$/gm, '')).join('\n');
}

function normalizar(caminho, texto) {
  return caminho.endsWith('.prisma') ? normalizarPrisma(texto) : normalizarCodigo(caminho, texto);
}

function contarComentarios(caminho, texto) {
  if (caminho.endsWith('.prisma')) return linhas(texto).filter((l) => l.startsWith('//')).length;
  const fonte = ts.createSourceFile(caminho, texto, ts.ScriptTarget.Latest, false, tipoDeScript(caminho));
  const comLinha = new Set();
  const varrer = (no) => {
    for (const faixa of [
      ...(ts.getLeadingCommentRanges(texto, no.getFullStart()) ?? []),
      ...(ts.getTrailingCommentRanges(texto, no.getEnd()) ?? []),
    ]) {
      const inicio = fonte.getLineAndCharacterOfPosition(faixa.pos).line;
      const fim = fonte.getLineAndCharacterOfPosition(faixa.end).line;
      for (let l = inicio; l <= fim; l += 1) comLinha.add(l);
    }
    ts.forEachChild(no, varrer);
  };
  varrer(fonte);
  for (const m of texto.matchAll(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g)) {
    const inicio = fonte.getLineAndCharacterOfPosition(m.index).line;
    const fim = fonte.getLineAndCharacterOfPosition(m.index + m[0].length).line;
    for (let l = inicio; l <= fim; l += 1) comLinha.add(l);
  }
  return comLinha.size;
}

const base = git('merge-base', 'HEAD', 'main').trim();
const rastreados = linhas(git('diff', '--name-status', '--no-renames', base)).map((l) => {
  const [status, caminho] = l.split('\t');
  return { status: status[0], caminho };
});
const naoRastreados = linhas(git('ls-files', '--others', '--exclude-standard')).map((caminho) => ({
  status: 'A',
  caminho,
}));

const acusacoes = [];
const contagem = [];
for (const { status, caminho } of [...rastreados, ...naoRastreados]) {
  if (!ehCodigo(caminho)) continue;
  if (status === 'A') {
    if (!NOVOS_PERMITIDOS.has(caminho)) acusacoes.push(`${caminho}: arquivo de codigo novo`);
    continue;
  }
  if (status === 'D') {
    acusacoes.push(`${caminho}: arquivo de codigo removido`);
    continue;
  }
  const antes = git('show', `${base}:${caminho}`);
  const depois = readFileSync(caminho, 'utf8');
  if (normalizar(caminho, antes) !== normalizar(caminho, depois)) {
    acusacoes.push(`${caminho}: mudou alem de comentario`);
  }
  contagem.push([caminho, contarComentarios(caminho, antes), contarComentarios(caminho, depois)]);
}

let totalAntes = 0;
let totalDepois = 0;
for (const [caminho, antes, depois] of contagem.sort((a, b) => a[0].localeCompare(b[0]))) {
  console.log(`${String(antes).padStart(5)} -> ${String(depois).padStart(4)}  ${caminho}`);
  totalAntes += antes;
  totalDepois += depois;
}
console.log(`${String(totalAntes).padStart(5)} -> ${String(totalDepois).padStart(4)}  TOTAL (${contagem.length} arquivos)`);

if (acusacoes.length > 0) {
  console.error(`\nACUSADO (${acusacoes.length}):`);
  for (const a of acusacoes) console.error(`  ${a}`);
  process.exit(1);
}
console.log('\nSo comentario mudou.');
