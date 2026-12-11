# Código com poucos comentários e a documentação de API — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development
> (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os
> passos usam checkbox (`- [ ]`) para acompanhamento. A seção *Restrições globais* vale para
> todas as tarefas e vai junto com cada uma.

**Objetivo:** tirar do código quase todos os comentários — ficam só os avisos que evitam bug —
e levar o contrato e o porquê de cada export para `docs/api/`, um arquivo Markdown por camada,
**sem mudar nenhuma linha de código**.

**Arquitetura:** a Tarefa 1 cria um verificador (`scripts/so-comentarios.mjs`) que passa cada
arquivo alterado, antes e depois, pelo compilador do TypeScript sem comentários, e acusa
qualquer diferença além de comentário e de título de teste. Cada camada vira uma tarefa: escreve
a sua parte de `docs/api/` e enxuga os comentários dos seus arquivos, e só fecha com o
verificador limpo. Um teste de cobertura (`scripts/docs-api.test.ts`) exige que todo export de
`src/domain/` e `src/server/` apareça em `docs/api/`. A última tarefa acerta os docs que citavam
comentários, atualiza as contagens e remove o verificador.

**Stack:** Next.js 16, TypeScript estrito, Vitest, a API do compilador do pacote `typescript`
(já instalado), Node 24.

**Desenho:** [`docs/specs/2026-12-11-comentarios-e-docs-api-design.md`](../specs/2026-12-11-comentarios-e-docs-api-design.md).
Leia antes de começar: este plano diz **como**, o desenho diz **o quê** e **por quê**.

## Restrições globais

### O que não pode mudar

- **Nenhuma linha de código muda.** Nem nome, nem ordem, nem formatação de propósito, nem
  "melhoria" que pareça óbvia. A única exceção é o **título** de `it`, `test` e `describe`
  nos testes (ver *O critério*). Se o verificador acusar um arquivo, desfaça a mudança de
  código; não discuta com ele.
- Não reformate arquivo (nada de `prettier --write` nem `eslint --fix`): o verificador ignora
  formatação, mas o diff fica ilegível para a revisão.
- **Fora do escopo, não toque:** `src/components/ui/` (shadcn), `prisma/migrations/` (já
  aplicadas; editar muda o checksum que o Prisma confere), `next-env.d.ts`, `AGENTS.md`. O
  conteúdo de `docs/decisoes.md`, `docs/regras-de-negocio.md` e das specs **não é
  reescrito**: o `docs/api/` aponta para eles. A Tarefa 8 corrige só os trechos que citavam
  comentário.
- Se um nome só fazia sentido com o comentário ao lado, **não renomeie**: anote no relatório
  da tarefa, para outra rodada.

### O critério

**Fica no código só o aviso que evita bug:** mexer na linha seguinte quebra algo que não é
óbvio, e quem mexe não iria procurar num documento. Cada tarefa traz a lista dos avisos já
identificados na sua camada; eles ficam. Se você achar outro do mesmo tipo, ele fica também, e
entra no relatório com o motivo.

**Forma do aviso que fica:**

- `//`, no máximo **duas linhas**, logo acima da linha que ele protege.
- **Sem acento**, como todo comentário de código deste repositório.
- Sem JSDoc (`/** */`), que aparece no hover como descrição. Bloco `/* */` só dentro de JSX,
  onde `{/* ... */}` numa linha é o único jeito.
- Sem histórico: nada de "antes era", "bloco 2", "achado 2 da revisao de bc54df3", hash de
  commit, número de armadilha ou caminho de spec.
- Quando o aviso precisa de mais que duas linhas, o resto vai para o doc e o comentário aponta
  para a âncora: `// Rota com ponto no caminho escapa do login — ver docs/api/app.md#middlewarets`.
- Diretivas (`eslint-disable…`, `@ts-expect-error`, shebang `#!/usr/bin/env node`) ficam
  sempre. Hoje o repositório não tem nenhuma além do shebang de `scripts/testar-banco.mjs`.

**Sai:**

- **JSDoc que descreve** função, tipo, campo ou constante exportada. O conteúdo vai para
  `docs/api/`.
- **Histórico** (ver acima). O git guarda; não vai para o doc.
- **Comentário que narra** o que a linha faz, e rótulo de JSX (`{/* secao X */}`).
- O que **já está** em `decisoes.md`, `regras-de-negocio.md` ou nas armadilhas de
  `arquitetura.md`: no doc, vira link.

**Testes:** o mesmo critério. Comentário que explica o cenário vira o título do `it(...)`
quando o título não o diz, em vez de ir para o doc. Avisos de teste (as guardas da suíte
destrutiva, o 2099) ficam, encurtados.

### O formato de `docs/api/`

- Português com acento, como os outros docs.
- Cada módulo é uma seção `##` com o caminho do arquivo **relativo à raiz da camada**:
  `## divisao.ts` em `dominio.md`, `## repositorios/lancamento.ts` em `servidor.md`,
  `## despesas/painel-lancamento.tsx` em `componentes.md`, `## (app)/despesas/page.tsx` em
  `app.md`.
- **Âncora**, a regra do GitHub: minúsculas, tira tudo que não é letra, dígito, espaço, hífen
  ou sublinhado, e espaço vira hífen. `## divisao.ts` → `#divisaots`;
  `## repositorios/lancamento.ts` → `#repositorioslancamentots`;
  `## (app)/despesas/page.tsx` → `#appdespesaspagetsx`.
- Logo abaixo do `##`, um parágrafo curto: para que serve o módulo, e o link para o desenho ou
  a decisão de onde ele nasceu, se houver.
- **Domínio e servidor:** toda função exportada ganha `###` com a assinatura (nomes dos
  parâmetros e o tipo de retorno; os tipos dos parâmetros só quando ajudam), e só as linhas que
  se aplicam:
  - **Regra:** o comportamento que quem chama precisa saber e que a assinatura não diz.
  - **Por quê:** o motivo, quando é desta função. Se já mora em `decisoes.md`,
    `regras-de-negocio.md` ou numa armadilha de `arquitetura.md`, é um link, não uma cópia.
  - **Lança / Recusa:** quando lança, e que `{ ok: false, motivo }` devolve.
- Tipo exportado com significado próprio (`PlanoDeDivisao`, `Alcance`, `ResultadoGravacao`)
  ganha `###`; os demais entram numa linha `Tipos:` do módulo, **cada nome entre crases**, que
  é o que o teste de cobertura procura: ``Tipos: `Faixa`, `ParcelaGerada`.`` Constante
  exportada também, com o porquê do valor quando ele tem um.
- **Componentes e app:** a entrada é por componente ou rota: o que recebe, o que faz que não é
  óbvio pela tela, e com quem conversa (action, cookie, outro componente). Helper interno não
  entra.
- Links relativos: de `docs/api/dominio.md`, a decisão é `../decisoes.md#ancora`, o código é
  `../../src/domain/divisao.ts`.
- **Nenhum nome real de pessoa** além de Nardy e Nick: o repositório é público. Em exemplo,
  use Fulana, Beltrana, Ciclana.

### Como verificar

Rode da raiz do worktree:

```bash
node scripts/so-comentarios.mjs   # acusa o que mudou alem de comentario; exit 1 se acusar
npx tsc --noEmit                  # num worktree novo, rode antes: npx next typegen
npm run lint
npm test
```

`npx next typegen` gera os tipos de rota do Next (`LayoutProps`, `PageProps`) em `.next/types`;
sem ele, o `tsc` de um worktree recém-criado falha em `src/app/layout.tsx` por um motivo que não
é seu. O verificador conta **linhas que têm comentário**, então o total dele difere um pouco das
3.236 da spec, que contou linhas que começam com comentário.

**Testes de banco:** não rode `npm run test:banco` (o verificador já prova que nenhum código
mudou). **Nunca** ligue `TESTE_DESTRUTIVO=1` à mão.

### Relatório de cada tarefa

Ao fim, o implementador entrega:

1. A saída do verificador (a tabela `antes -> depois` e "So comentario mudou.").
2. Os avisos que ficaram, por arquivo, com uma linha de motivo para os que não estavam na lista
   da tarefa.
3. Os nomes candidatos a renomear, se houver.
4. A saída de `npm test` (as linhas `Test Files` e `Tests`).

### Git

- Branch `docs-api`, num worktree criado com `superpowers:using-git-worktrees`, a partir da
  `main`. Os commits por tarefa estão liberados nessa branch; **merge na `main` e push só com a
  palavra do usuário**.
- `git` só pela ferramenta Bash: ele não está no PATH do PowerShell nesta máquina.
- Commits em português, no imperativo, explicando o porquê, terminando com
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Mapa de arquivos

| Arquivo | Ação | Tarefa |
|---|---|---|
| `scripts/so-comentarios.mjs` | criar; remover na Tarefa 8 | 1, 8 |
| `docs/api/README.md` | criar | 2 |
| `docs/api/dominio.md` | criar | 2 |
| `scripts/docs-api.test.ts` | criar; a Tarefa 3 acrescenta o servidor | 2, 3 |
| `src/domain/**` | enxugar | 2 |
| `docs/api/servidor.md` | criar | 3 |
| `src/server/**`, `prisma/schema.prisma` | enxugar | 3 |
| `docs/api/componentes.md` | criar (despesas); completar | 4, 5 |
| `src/components/despesas/**` | enxugar | 4 |
| `src/components/{casco,configuracoes,resumo,graficos,recorrentes,lixeira}/**` | enxugar | 5 |
| `docs/api/app.md` | criar | 6 |
| `src/app/**`, `src/middleware.ts` | enxugar | 6 |
| `docs/api/scripts.md` | criar | 7 |
| `scripts/**`, `prisma/seed.ts`, `e2e/**`, configs da raiz | enxugar | 7 |
| `docs/arquitetura.md`, `docs/decisoes.md`, `CLAUDE.md`, `README.md`, `docs/estado.md` | modificar | 8 |

---

### Tarefa 1: O verificador

**Arquivos:**
- Criar: `scripts/so-comentarios.mjs`

**Interfaces:**
- Produz: o comando `node scripts/so-comentarios.mjs`, rodado da raiz do worktree. Compara cada
  `.ts`, `.tsx`, `.mjs` e `prisma/schema.prisma` alterado desde o `merge-base` com a `main`
  (commitado ou não) contra a versão da base. Imprime `antes -> depois  caminho` por arquivo e
  o total. Termina com `So comentario mudou.` e exit 0, ou com `ACUSADO (n):` e a lista, e
  exit 1. Aceita como novos só `scripts/so-comentarios.mjs` e `scripts/docs-api.test.ts`.

- [ ] **Passo 1: Escrever o verificador**

`scripts/so-comentarios.mjs`:

```js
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
```

O verificador fica sem comentários de propósito: ele segue a mesma regra que vai cobrar. A
explicação dele está na seção 5 da spec.

- [ ] **Passo 2: Rodar na branch limpa**

Run: `node scripts/so-comentarios.mjs`
Expected:

```
    0 ->    0  TOTAL (0 arquivos)

So comentario mudou.
```

- [ ] **Passo 3: Conferir que ele aceita comentário removido e título de teste trocado**

Remova, à mão, o bloco JSDoc acima de `export function nomeDoTerceiro` em
`src/domain/terceiro.ts`, e troque o título `'le parcelaFinal nulo como ate a ultima parcela'`
por `'le parcelaFinal nulo como a ultima parcela da compra'` em `src/domain/divisao.test.ts`.

Run: `node scripts/so-comentarios.mjs; echo "exit $?"`
Expected: as duas linhas na tabela (`terceiro.ts` com o "depois" menor que o "antes"),
`So comentario mudou.` e `exit 0`.

- [ ] **Passo 4: Conferir que ele acusa mudança de código**

Sem desfazer o Passo 3, troque `MAXIMO_DO_NOME_DO_TERCEIRO = 80` por `81` em
`src/domain/terceiro.ts`, apague a linha `'use client';` de
`src/components/despesas/painel-lancamento.tsx`, e troque `'Nesta parte da compra'` por
`'Nesta  parte da compra'` (dois espaços) em `src/domain/divisao.ts`.

Run: `node scripts/so-comentarios.mjs; echo "exit $?"`
Expected: `ACUSADO (3):` com `src/components/despesas/painel-lancamento.tsx`,
`src/domain/divisao.ts` e `src/domain/terceiro.ts`, todos `mudou alem de comentario`, e
`exit 1`.

- [ ] **Passo 5: Desfazer os experimentos**

Run: `git checkout -- src/domain/terceiro.ts src/domain/divisao.test.ts src/components/despesas/painel-lancamento.tsx src/domain/divisao.ts && git status --short`
Expected: só `?? scripts/so-comentarios.mjs`.

- [ ] **Passo 6: Lint**

Run: `npx eslint scripts/so-comentarios.mjs`
Expected: nenhuma saída.

- [ ] **Passo 7: Commit**

```bash
git add scripts/so-comentarios.mjs
git commit -F - <<'EOF'
Cria o verificador que prova que so comentario mudou

A limpeza vai mexer em uns cem arquivos e tirar perto de tres mil linhas.
Revisar isso a olho, procurando a linha de codigo que mudou junto, nao
funciona. O verificador compara o codigo sem comentarios antes e depois
e acusa qualquer outra diferenca, entao a revisao so precisa ler texto.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Tarefa 2: Domínio

**Arquivos:**
- Criar: `docs/api/README.md`, `docs/api/dominio.md`, `scripts/docs-api.test.ts`
- Enxugar, com as linhas de comentário de hoje: `divisao.ts` (60), `graficos.ts` (51),
  `busca.ts` (41), `totais.ts` (41), `money.ts` (40), `recorrencia.ts` (40), `terceiro.ts` (30),
  `trava.ts` (28), `competencia.ts` (26), `agrupamento.ts` (20), `rateio.ts` (20),
  `fixtures/mes-de-referencia.ts` (20), `a-receber.ts` (19), `parcelamento.ts` (17), `data.ts`
  (2), `conferencia.ts` (1), todos em `src/domain/`
- Enxugar os testes de `src/domain/`: `recorrencia.test.ts` (10), `graficos.test.ts` (8),
  `rateio.test.ts` (7), `divisao.test.ts` (5), `totais.test.ts` (4), `busca.test.ts` (2),
  `competencia.test.ts` (2), `money.test.ts` (1), `parcelamento.test.ts` (1)

**Interfaces:**
- Consome: `node scripts/so-comentarios.mjs` (Tarefa 1).
- Produz: `docs/api/README.md` com o índice dos cinco arquivos; `docs/api/dominio.md` com uma
  seção `##` por módulo de `src/domain/`; `scripts/docs-api.test.ts` com
  `const CAMADAS = ['src/domain'];`, que a Tarefa 3 estende para
  `['src/domain', 'src/server']`.

- [ ] **Passo 1: Escrever o índice de `docs/api/`**

`docs/api/README.md`:

```markdown
# Documentação de API

O contrato de cada módulo, e o porquê que é só dele. O código tem poucos comentários de
propósito: o que antes morava neles mora aqui.

| Arquivo | Cobre |
|---|---|
| [`dominio.md`](dominio.md) | `src/domain/`: as regras de cálculo, puras |
| [`servidor.md`](servidor.md) | O modelo de dados, a infraestrutura, os repositórios e as actions de `src/server/` |
| [`componentes.md`](componentes.md) | `src/components/`, menos as primitivas do shadcn em `ui/` |
| [`app.md`](app.md) | As rotas de `src/app/` e o `src/middleware.ts` |
| [`scripts.md`](scripts.md) | `scripts/`, `prisma/seed.ts` e os arquivos de configuração da raiz |

O mapa das camadas e as armadilhas que já morderam estão em
[`arquitetura.md`](../arquitetura.md); o porquê das escolhas estruturais, em
[`decisoes.md`](../decisoes.md); o comportamento, em
[`regras-de-negocio.md`](../regras-de-negocio.md). Este diretório aponta para eles em vez de
repeti-los.

## Uma entrada

Cada módulo é uma seção `##` com o caminho do arquivo relativo à raiz da camada. A âncora segue
a regra do GitHub — minúsculas, sem pontuação, espaço vira hífen — e é ela que um comentário do
código cita: `## divisao.ts` vira `dominio.md#divisaots`.

Em domínio e servidor, toda função exportada tem uma entrada `###` com a assinatura, e só as
linhas que se aplicam:

- **Regra** — o comportamento que quem chama precisa saber e que a assinatura não diz.
- **Por quê** — o motivo, quando é desta função. Se ele já mora num dos documentos acima, a
  linha é um link.
- **Lança / Recusa** — quando lança, e que `{ ok: false, motivo }` devolve.

Tipo com significado próprio ganha entrada; os demais entram numa linha `Tipos:` do módulo,
cada nome entre crases. Constante exportada também, com o porquê do valor quando ele tem um.

Em componentes e app, a entrada é por componente ou rota: o que recebe, o que faz que não é
óbvio pela tela, e com quem conversa.

**Todo export de `src/domain/` e `src/server/` tem que aparecer aqui entre crases.**
[`scripts/docs-api.test.ts`](../../scripts/docs-api.test.ts) cobra isso no `npm test`. Ele
confere que a entrada existe, não que o texto está certo: mudou o contrato, mude a entrada.
```

- [ ] **Passo 2: Escrever o teste de cobertura**

`scripts/docs-api.test.ts`:

```ts
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = join(import.meta.dirname, '..');
const CAMADAS = ['src/domain'];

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
```

- [ ] **Passo 3: Rodar e ver falhar**

Run: `npx vitest run scripts/docs-api.test.ts`
Expected: FAIL em `documenta todo export de src/domain`, listando 93 linhas
`"src/domain/<arquivo>.ts: <nome>"`, de `src/domain/a-receber.ts: LinhaParaAgrupar` até
`src/domain/trava.ts: divergenciaDaData`. Guarde essa lista: é o checklist do `dominio.md`.

- [ ] **Passo 4: Escrever a seção de `terceiro.ts` e enxugar o arquivo, como modelo**

Esta seção é o modelo das outras. Comece `docs/api/dominio.md` assim:

```markdown
# Domínio

As regras de cálculo, em `src/domain/`. Funções puras: argumentos entram, valor sai, sem
Prisma, `fetch`, `Date.now()` ou `new Date()`. Cada arquivo tem um `.test.ts` irmão. A regra de
dependência das camadas está em [`arquitetura.md`](../arquitetura.md#a-ideia-central).

## terceiro.ts

Quem vai devolver um reembolso. É cadastro próprio, como a categoria, e o lançamento de
reembolso aponta para um. Nasceu em
[terceiros como cadastro](../specs/2026-12-09-terceiros-como-cadastro-design.md); antes era o
texto livre `devedorNome`, e somar por texto juntava errado.

Tipos: `SituacaoDoNome`.

### `MAXIMO_DO_NOME_DO_TERCEIRO = 80`

O teto do nome. É o mesmo do campo de texto livre de antes, para os nomes que já existiam
caberem.

### `nomeDoTerceiro(nome): string`

O nome como é gravado e exibido: pontas aparadas e espaços do meio reduzidos a um. Maiúscula e
acento ficam como a pessoa digitou.

### `chaveDoTerceiro(nome): string`

A chave que decide se dois nomes são o mesmo terceiro: sem acento, em minúsculas e sem espaço
sobrando. `"Fulana"`, `"fulana"` e `"  FULÂNA "` dão a mesma chave, que é coluna única no
banco. Nome vazio dá `''`.

- **Regra:** a migration repete esta regra em SQL, na função `chave_terceiro`, para ligar os
  nomes que já existiam. As duas têm que dar o mesmo resultado, e
  `src/server/repositorios/terceiro.test.ts` compara. Mudou uma, muda a outra.
- **Por quê, e o limite conhecido:**
  [decisões](../decisoes.md#a-regra-da-chave-existe-duas-vezes-no-domínio-e-em-sql). U+FEFF,
  U+2007 e U+202F no meio do nome, e U+0085 também nas pontas, podem dar chaves diferentes no
  JS e no Postgres.

### `situacaoDoNome(nome, terceiros): SituacaoDoNome`

O que vai acontecer com o nome digitado no painel quando o lançamento for salvo: `VAZIO`, nada
a resolver; `CADASTRADO`, um terceiro que já existe; `ARQUIVADO`, um arquivado que volta para a
lista; `NOVO`, um terceiro que será criado. Compara pela chave, como a gravação.
```

E `src/domain/terceiro.ts` fica assim — o único comentário que sobra é o aviso de que a regra
existe em dois lugares:

```ts
import { normalizarTexto } from './busca';

export const MAXIMO_DO_NOME_DO_TERCEIRO = 80;

export function nomeDoTerceiro(nome: string): string {
  return nome.replace(/\s+/g, ' ').trim();
}

// A funcao SQL chave_terceiro, da migration dos terceiros, repete esta regra: mudou aqui, muda la.
export function chaveDoTerceiro(nome: string): string {
  return normalizarTexto(nomeDoTerceiro(nome));
}

export type SituacaoDoNome = 'VAZIO' | 'CADASTRADO' | 'ARQUIVADO' | 'NOVO';

export function situacaoDoNome(
  nome: string,
  terceiros: readonly { nome: string; arquivado: boolean }[],
): SituacaoDoNome {
  const chave = chaveDoTerceiro(nome);
  if (chave === '') return 'VAZIO';
  const achado = terceiros.find((t) => chaveDoTerceiro(t.nome) === chave);
  if (!achado) return 'NOVO';
  return achado.arquivado ? 'ARQUIVADO' : 'CADASTRADO';
}
```

Run: `node scripts/so-comentarios.mjs`
Expected: `src/domain/terceiro.ts` na tabela e `So comentario mudou.`

- [ ] **Passo 5: Escrever as seções dos outros módulos e enxugar cada arquivo**

Um módulo por vez, nesta ordem (a das dependências): `money.ts`, `data.ts`, `competencia.ts`,
`parcelamento.ts`, `divisao.ts`, `trava.ts`, `rateio.ts`, `recorrencia.ts`, `busca.ts`,
`a-receber.ts`, `agrupamento.ts`, `conferencia.ts`, `totais.ts`, `graficos.ts`,
`fixtures/mes-de-referencia.ts`. Para cada um:

1. Leia o arquivo inteiro e a linha do módulo na tabela da Camada 1 de `docs/arquitetura.md`.
2. Escreva a seção `##` no `dominio.md`, no formato do Passo 4, com o que os comentários diziam
   e o que o código mostra. Confira contra o código: assinatura, o que devolve, quando lança.
   `calcularResumo` e `agrupar` **lançam** para entrada incoerente, de propósito
   (`arquitetura.md` explica por quê); isso entra como **Lança**.
3. Tire os comentários do arquivo pelo critério. Os avisos que ficam:
   - `divisao.ts`, dentro de `planejarDivisao`: um aviso de uma linha no lugar dos dois
     comentários de hoje —
     `// O original fica com o pedaco de antes: e onde mora o mes travado, e nao muda de id.`
   - `rateio.ts`, em `ratear`:
     `// A sobra vai sempre para o primeiro peso, nunca alterna — ver docs/api/dominio.md#rateiots`
   - `fixtures/mes-de-referencia.ts`, no topo:
     `// Numeros inventados: o repositorio e publico e nao recebe dado financeiro real.` e,
     junto do lançamento de conjunto de valor ímpar,
     `// Conjunto de valor impar de proposito: e o que faz a sobra de centavos aparecer.`
4. Rode `node scripts/so-comentarios.mjs` e siga só com `So comentario mudou.`

- [ ] **Passo 6: Enxugar os testes do domínio**

Nos nove arquivos de teste da lista, pelo critério: o comentário que explica o cenário vira
título do `it` quando o título não diz o mesmo; o resto sai.

Run: `node scripts/so-comentarios.mjs`
Expected: `So comentario mudou.`

- [ ] **Passo 7: Rodar o teste de cobertura**

Run: `npx vitest run scripts/docs-api.test.ts`
Expected: PASS, `1 passed`.

- [ ] **Passo 8: Verificar tudo**

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: sem erro de tipo nem de lint; `Tests  274 passed | 102 skipped (376)`.

- [ ] **Passo 9: Commit**

```bash
git add docs/api scripts/docs-api.test.ts src/domain
git commit -F - <<'EOF'
Leva o porque do dominio para docs/api e enxuga os comentarios

O dominio tinha quase tantas linhas de comentario quanto de codigo, e o
contrato de cada funcao so existia ali dentro. Agora ele mora em
docs/api/dominio.md, e no codigo ficam os tres avisos que evitam bug. O
teste de cobertura impede que um export novo entre sem entrada no doc.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

**Revisão desta tarefa:** cada entrada do `dominio.md` bate com o código (assinatura, retorno,
quando lança); nenhum conteúdo dos comentários tirados se perdeu sem estar no doc, num doc
existente ou ser histórico; os três avisos listados ficaram, em `//`, sem acento, em até duas
linhas; nenhum JSDoc sobrou; o verificador está limpo.

---

### Tarefa 3: Servidor e modelo de dados

**Arquivos:**
- Criar: `docs/api/servidor.md`
- Modificar: `scripts/docs-api.test.ts` (acrescenta a camada do servidor)
- Enxugar, com as linhas de comentário de hoje: `repositorios/lancamento.ts` (217),
  `repositorios/configuracao.ts` (90), `actions/configuracao.ts` (75), `repositorios/fatura.ts`
  (66), `repositorios/resumo.ts` (47), `repositorios/recorrente.ts` (42),
  `repositorios/lixeira.ts` (27), `repositorios/busca.ts` (21), `repositorios/terceiro.ts` (20),
  `repositorios/graficos.ts` (18), `actions/lancamento.ts` (15), `membro-da-sessao.ts` (12),
  `actions/recorrente.ts` (9), `actions/fatura.ts` (8), `auth-regras.ts` (6), todos em
  `src/server/`; e `prisma/schema.prisma` (35)
- Enxugar os testes de `src/server/repositorios/`: `lancamento.test.ts` (81),
  `configuracao.test.ts` (62), `recorrente.test.ts` (10), `terceiro.test.ts` (10),
  `busca.test.ts` (6), `resumo.test.ts` (6)

**Interfaces:**
- Consome: `node scripts/so-comentarios.mjs` (Tarefa 1); `scripts/docs-api.test.ts` com
  `const CAMADAS = ['src/domain'];` (Tarefa 2); `docs/api/dominio.md`, para onde as entradas
  do servidor podem apontar (`dominio.md#divisaots`).
- Produz: `docs/api/servidor.md`, com as seções `## schema.prisma`, `## auth.ts`,
  `## auth-regras.ts`, `## db.ts`, `## membro-da-sessao.ts`, `## repositorios/<arquivo>.ts` e
  `## actions/<arquivo>.ts`.

- [ ] **Passo 1: Estender o teste de cobertura ao servidor e ver falhar**

Em `scripts/docs-api.test.ts`, troque:

```ts
const CAMADAS = ['src/domain'];
```

por:

```ts
const CAMADAS = ['src/domain', 'src/server'];
```

Run: `npx vitest run scripts/docs-api.test.ts`
Expected: `documenta todo export de src/domain` passa; `documenta todo export de src/server`
falha listando 85 linhas, entre elas `src/server/auth.ts: handlers`, `auth`, `signIn` e
`signOut` (o teste lê a desestruturação `export const { … } = NextAuth(…)`). Guarde a lista.

- [ ] **Passo 2: Escrever a seção do modelo de dados e enxugar o `schema.prisma`**

`docs/api/servidor.md` começa com uma introdução curta (o servidor é a ponte entre o domínio e
o Postgres; as gravações de lançamento rodam em transação; link para
`arquitetura.md#camada-2--srcserver`) e a seção `## schema.prisma`: um `###` por model e por
enum, com o que cada campo significa — o que os comentários do schema diziam hoje.

No `schema.prisma`, os avisos que ficam, em `//`, até duas linhas:

- em `Membro.absorveSobra`: `// Exatamente um membro tem true: e quem fica com o centavo de sobra do rateio.`
- em `Lancamento.statusReembolso`: `// RECEBIDO e legado: nao grave nem leia. Devolvido e por parcela (Parcela.reembolsoRecebido).`
- no par `recorrenteId`/`competenciaRecorrente`: `// O par unico e a trava contra a mesma recorrente gerar dois lancamentos no mesmo mes.`
- em `Lancamento.devedorNome`: `// O codigo nao le mais: so e gravado para a volta ao deploy anterior mostrar os nomes.`

Run: `node scripts/so-comentarios.mjs`
Expected: `prisma/schema.prisma` na tabela e `So comentario mudou.`

- [ ] **Passo 3: Escrever as seções da infraestrutura e dos repositórios, e enxugar**

Um arquivo por vez: `auth.ts`, `auth-regras.ts`, `db.ts`, `membro-da-sessao.ts`, depois
`repositorios/terceiro.ts`, `repositorios/lancamento.ts`, `repositorios/resumo.ts`,
`repositorios/fatura.ts`, `repositorios/recorrente.ts`, `repositorios/configuracao.ts`,
`repositorios/lixeira.ts`, `repositorios/busca.ts`, `repositorios/graficos.ts`. Para cada um:
leia o arquivo e a tabela de repositórios de `docs/arquitetura.md`; escreva a seção no formato
da seção *O formato de `docs/api/`* (em repositório, **Recusa** lista cada
`{ ok: false, motivo }` que a função devolve); tire os comentários pelo critério; rode o
verificador.

Os avisos que ficam:

- `repositorios/lancamento.ts`
  - no tipo `ClienteBanco`: `// Todo helper recebe o cliente, nunca o prisma global: e o que deixa as gravacoes numa transacao so.`
  - nos campos `recorrenteId`/`competenciaRecorrente` de `EntradaLancamento`:
    `// Vao no mesmo create do lancamento: num update separado, um segundo clique geraria a recorrente de novo.`
  - em `TerceiroResolvido`: `// devedorNome ainda e gravado para a volta ao deploy anterior; o codigo nao le mais.`
  - em `terceiroDaEntrada`: `// Escreve no banco: so chame depois das recusas, senao a fatura travada deixa terceiro orfao.`
  - em `travaEntre` e na conferência de trava de `restaurarLancamento`:
    `// Dentro da transacao: fora dela, a outra pessoa trava a fatura entre a conferencia e a escrita.`
- `repositorios/configuracao.ts`
  - na captura do erro de nome único: `// A colisao e capturada, nunca pre-checada: um findUnique antes do create abre corrida.`
  - em `editarConta`: `// tipo e ordem ficam de fora: trocar o tipo de conta com fatura e migracao, nao edicao.`
  - na gravação de conta externa: `// Externa nunca guarda dia de fechamento ou vencimento.`
- `repositorios/fatura.ts`, onde o valor real muda: `// Numero que nao bate tem que desfazer o CONFERIDA, senao a fatura fica conferida exibindo diferenca.`
- `repositorios/recorrente.ts`
  - na consulta sem filtro de `deletadoEm`: `// Sem filtro de deletadoEm: excluir o lancamento gerado e o jeito de pular o mes.`
  - na geração: `// Quem impede duplicata e o indice unico (recorrenteId, competenciaRecorrente), nao a triagem.`
- `repositorios/busca.ts`, na carga: `// Carrega tudo e filtra em memoria de proposito — ver docs/api/servidor.md#repositoriosbuscats`
- `actions/configuracao.ts`, onde o `tipo` entra: `// O tipo vem do banco, nunca do payload.`
- `actions/fatura.ts`: `// O membro vem da sessao, nunca do que o cliente afirma.`
- `auth-regras.ts`: `// email_verified ausente recusa, nunca libera.`

- [ ] **Passo 4: Escrever as seções das actions e enxugar**

`actions/lancamento.ts`, `actions/fatura.ts`, `actions/recorrente.ts`,
`actions/configuracao.ts`: a entrada de cada action diz o esquema Zod que ela aplica, o
repositório que chama e o que devolve à tela. Tire os comentários e rode o verificador.

- [ ] **Passo 5: Enxugar os testes de banco**

Nos seis arquivos de teste, os avisos que ficam:

- em `lancamento.test.ts` e `configuracao.test.ts`, no topo:
  `// Apaga dado do banco apontado: so roda pelo npm run test:banco, nunca com TESTE_DESTRUTIVO=1 a mao.`
- nos mesmos dois, entre o `beforeAll` e o `beforeEach`:
  `// Conferir o banco e uma vez, no beforeAll; limpar e sempre, no beforeEach. Junta-los reintroduz o bug.`
- nos mesmos dois, no `afterAll` que limpa no fim:
  `// O beforeEach so limpa antes de cada caso: sem este afterAll, o ultimo caso fica no banco.`
- nos testes que usam 2099: `// 2099: competencia onde nunca havera dado real.`

O resto: o que explica o cenário vira título do `it` quando o título não diz o mesmo.

- [ ] **Passo 6: Rodar o teste de cobertura e o verificador**

Run: `npx vitest run scripts/docs-api.test.ts && node scripts/so-comentarios.mjs`
Expected: `2 passed` e `So comentario mudou.`

- [ ] **Passo 7: Verificar tudo**

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: sem erro de tipo nem de lint; `Tests  275 passed | 102 skipped (377)`.

- [ ] **Passo 8: Commit**

```bash
git add docs/api scripts/docs-api.test.ts src/server prisma/schema.prisma
git commit -F - <<'EOF'
Leva o porque do servidor e do schema para docs/api

O repositorio de lancamento sozinho tinha mais de duzentas linhas de
comentario, contando a historia de cada correcao. O contrato de cada
gravacao e as recusas que ela devolve passam a morar em
docs/api/servidor.md; no codigo ficam os avisos de transacao, de
corrida e de ordem que quebram em silencio se alguem mexer.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

**Revisão desta tarefa:** cada entrada do `servidor.md` bate com o código, e cada **Recusa**
lista todos os `motivo` que a função devolve; os avisos listados ficaram; as guardas da suíte
destrutiva continuam ditas no código; o teste de cobertura cobre as duas camadas; o verificador
está limpo.

---

### Tarefa 4: Componentes do Despesas

**Arquivos:**
- Criar: `docs/api/componentes.md`, com a introdução e a seção de `despesas/`
- Enxugar, em `src/components/despesas/`, com as linhas de comentário de hoje:
  `painel-lancamento.tsx` (237), `grade-lancamentos.tsx` (72), `secao-pessoa.tsx` (40),
  `secoes-minimizadas.ts` (32), `dialogo-exclusao.tsx` (30), `conferidos.ts` (25),
  `botao-flutuante-novo.tsx` (18), `faixa-recorrentes.tsx` (17), `barra-busca.tsx` (13),
  `controle-alcance.tsx` (11), `resultados-busca.tsx` (10), `alcance-da-linha.ts` (9),
  `descricao-da-linha.ts` (8), `chips-conta.tsx` (4)

**Interfaces:**
- Consome: `node scripts/so-comentarios.mjs` (Tarefa 1); `docs/api/dominio.md` e
  `docs/api/servidor.md`, para onde as entradas podem apontar.
- Produz: `docs/api/componentes.md` com `# Componentes`, uma introdução e as seções
  `## despesas/<arquivo>`. A Tarefa 5 acrescenta as outras pastas ao mesmo arquivo.

- [ ] **Passo 1: Escrever a introdução de `componentes.md`**

```markdown
# Componentes

A camada de tela, em `src/components/`. Componente não faz I/O próprio: lê o que a página lhe
passa e grava por server action. As primitivas do shadcn, em `ui/`, ficam fora deste arquivo.
O mapa das pastas está em [`arquitetura.md`](../arquitetura.md#camada-3--srccomponents).
```

- [ ] **Passo 2: Escrever a seção de `painel-lancamento.tsx` e enxugar o arquivo**

É o arquivo mais denso da camada. A seção cobre: os dois modos (`ModoPainel`, um componente e
nunca dois) e o `focoAoFechar`; `ID_BOTAO_NOVO_LANCAMENTO` e `idBotaoEditar`, e quem os usa; o
`onSubmit` com `preventDefault` em vez de `action` (o porquê está na armadilha de
`arquitetura.md` que fala de `action={}`: link); o seletor de categoria controlado (link para
`decisoes.md#o-seletor-de-categoria-é-controlado-e-só-ele`); as categorias, contas e membros
oferecidos no modo editar; o campo Fatura e o aviso da data; o campo de terceiro.

Os avisos que ficam:

- onde o painel é montado sob `estado &&`: `// Remonta a cada abertura pelo estado && do pai, nunca por key: senao reabrir mostra o valor velho.`
- no seletor de categoria: `// Controlado, e o valor nunca volta para o campo — ver docs/api/componentes.md#despesaspainel-lancamentotsx`
- acima de `escopoPadrao`, com a frase que `arquitetura.md` cita:
  `// ATENCAO, terceiro caso da mesma familia, hoje inalcancavel: membros so traz os ativos.`
  `// Se existir "desativar pessoa", este select precisa do tratamento de contasOferecidas.`
- na recusa do envio: `// Em recusa o formulario nunca reseta: so a mensagem muda.`
- em `focoAoFecharRef`: `// Guarda o alvo do foco ao ABRIR: onFechar zera o estado antes de onCloseAutoFocus rodar.`
- em `onCloseAutoFocus`: `// Volta para quem abriu; se a linha saiu da grade, cai no botao fixo e nunca fica sem foco.`

Run: `node scripts/so-comentarios.mjs`
Expected: `src/components/despesas/painel-lancamento.tsx` na tabela e `So comentario mudou.`

- [ ] **Passo 3: Escrever as seções dos outros componentes do Despesas e enxugar**

Um arquivo por vez: `grade-lancamentos.tsx`, `secao-pessoa.tsx`, `secoes-minimizadas.ts`,
`dialogo-exclusao.tsx`, `controle-alcance.tsx`, `alcance-da-linha.ts`, `conferidos.ts`,
`botao-flutuante-novo.tsx`, `faixa-recorrentes.tsx`, `barra-busca.tsx`,
`resultados-busca.tsx`, `descricao-da-linha.ts`, `chips-conta.tsx`. Escreva a seção, tire os
comentários pelo critério, rode o verificador.

Os avisos que ficam:

- `grade-lancamentos.tsx`, na lista de contas do painel: `// Conta aposentada nunca pode ser oferecida para lancamento novo.`
- `botao-flutuante-novo.tsx`, no `fixed`: `// fixed ancora na janela; o z-30 fica abaixo do overlay do painel.`
- `conferidos.ts`, no `Map` de memória: `// Se o navegador recusa o armazenamento (janela anonima, cota cheia), as marcas ficam so aqui.`
- `resultados-busca.tsx`: o comentário de uma linha sobre o link sem `conta` já está no
  formato; fica como está.
- `alcance-da-linha.ts`: `// So a janela carregada: quem decide de verdade e a barreira do servidor.`

- [ ] **Passo 4: Verificar tudo**

Run: `node scripts/so-comentarios.mjs && npx tsc --noEmit && npm run lint && npm test`
Expected: `So comentario mudou.`, sem erro de tipo nem de lint, `Tests  275 passed | 102 skipped (377)`.

- [ ] **Passo 5: Commit**

```bash
git add docs/api/componentes.md src/components/despesas
git commit -F - <<'EOF'
Leva o porque dos componentes do Despesas para docs/api

O painel de lancamento tinha mais comentario do que qualquer outro
arquivo, e boa parte era o registro das revisoes que o moldaram. O que
cada componente faz e por que fica em docs/api/componentes.md; no codigo
ficam os avisos de foco, de remontagem e do caso do membro inativo.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

**Revisão desta tarefa:** a frase "ATENCAO, terceiro caso da mesma familia, hoje
inalcancavel" continua acima de `escopoPadrao` (`arquitetura.md` a cita); a seção do painel
cobre o `enviar`, que `arquitetura.md` vai passar a citar na Tarefa 8; os avisos listados
ficaram; o verificador está limpo.

---

### Tarefa 5: Demais componentes

**Arquivos:**
- Modificar: `docs/api/componentes.md` (acrescenta as seções)
- Enxugar, em `src/components/`, com as linhas de comentário de hoje:
  - `configuracoes/`: `lista-contas.tsx` (141), `lista-membros.tsx` (99), `lista-categorias.tsx`
    (98), `campos-nome-e-cor.tsx` (43), `lista-terceiros.tsx` (17)
  - `resumo/`: `conferencia-fatura.tsx` (53), `cartoes-resumo.tsx` (34), `secao-a-receber.tsx`
    (28), `matriz-resumo.tsx` (27), `selo-conferencia.tsx` (27), `trava-fatura.tsx` (26)
  - `casco/`: `barra-lateral.tsx` (44), `tema.tsx` (36), `faixa-competencia.tsx` (14),
    `identidade.tsx` (13), `tema-compartilhado.ts` (10)
  - `graficos/`: `grafico-evolucao.tsx` (25), `grafico-categorias.tsx` (21), `pecas.tsx` (19),
    `grafico-projecao.tsx` (14)
  - `recorrentes/lista-recorrentes.tsx` (28), `lixeira/lista-lixeira.tsx` (5)

**Interfaces:**
- Consome: `node scripts/so-comentarios.mjs` (Tarefa 1); `docs/api/componentes.md` com a
  introdução e as seções `## despesas/…` (Tarefa 4).
- Produz: as seções `## casco/…`, `## configuracoes/…`, `## resumo/…`, `## graficos/…`,
  `## recorrentes/…` e `## lixeira/…` em `docs/api/componentes.md`, nesta ordem, depois das de
  `despesas/`.

- [ ] **Passo 1: `casco/`**

Escreva as seções e enxugue os cinco arquivos. Os avisos que ficam:

- `barra-lateral.tsx`, no `sticky`: `// self-start impede o flex do layout de esticar a barra, o que anularia o sticky.`
- `barra-lateral.tsx`, no `min-h-0 overflow-y-auto` (é JSX):
  `{/* min-h-0 overflow-y-auto: numa janela baixa rolam os destinos, e o rodape fica a vista. */}`
- `tema-compartilhado.ts`: `// sistema e a ausencia do cookie, nunca um valor gravado.`

O porquê do tema em cookie e não em `localStorage` já está em
`decisoes.md#o-tema-escuro-guarda-a-escolha-num-cookie-não-no-localstorage`: link.

Run: `node scripts/so-comentarios.mjs`
Expected: `So comentario mudou.`

- [ ] **Passo 2: `configuracoes/`**

Escreva as seções e enxugue os cinco arquivos. Os avisos que ficam:

- nas quatro listas (`lista-categorias`, `lista-contas`, `lista-membros`, `lista-terceiros`), no
  tratamento da recusa: `// Recusa nunca fecha o formulario nem limpa o campo.`
- em `lista-categorias`, `lista-contas` e `lista-membros`, na devolução do foco:
  `// Devolve o foco ao botao que abriu; sem isto ele cai no body.`
- `campos-nome-e-cor.tsx`: `// Componente, e nao constante: pattern, maxLength e type=color vem juntos ou nao vem.`

O porquê de criar conta escolher o `tipo` e editar nunca tocá-lo já está em
`decisoes.md#criar-conta-escolhe-o-tipo-editar-nunca-o-toca`: link.

Run: `node scripts/so-comentarios.mjs`
Expected: `So comentario mudou.`

- [ ] **Passo 3: `resumo/`**

Escreva as seções e enxugue os seis arquivos. A seção de `conferencia-fatura.tsx` registra o
`onSubmit` com `preventDefault` (a Tarefa 8 vai passar a citá-la). Os avisos que ficam:

- `conferencia-fatura.tsx`, no `switch`: `// switch sem default de proposito: enum novo vira erro de tipo aqui.`
- `conferencia-fatura.tsx`, no `onSubmit`: `// onSubmit com preventDefault, nunca action={}: o React 19 reseta o campo e apaga o extrato na recusa.`
- `conferencia-fatura.tsx`, no botão de travar (é JSX): `{/* Fora do form de proposito: travar e gesto proprio, com confirmacao. */}`
- `secao-a-receber.tsx`, no estado otimista: `// Otimista: sem isso o controle fica parado e a pessoa clica de novo, mandando a marca contraria.`

Run: `node scripts/so-comentarios.mjs`
Expected: `So comentario mudou.`

- [ ] **Passo 4: `graficos/`, `recorrentes/` e `lixeira/`**

Escreva as seções e enxugue os seis arquivos. O porquê de três gráficos, da evolução empilhada e
da paleta está em `decisoes.md#os-gráficos-três-e-por-que-não-os-quatro-da-spec`: link. Os
avisos que ficam:

- `grafico-categorias.tsx`: `// Altura por item, nao fixa: senao doze categorias dividem o espaco de tres e as barras viram fios.`
- `pecas.tsx`: `// Texto em cor de tinta, nunca a da serie: valor colorido some nas series de tom claro.`
- `lista-recorrentes.tsx`, nas opções oferecidas: `// Editando, a conta e a categoria da recorrente entram mesmo aposentadas: senao salvar as troca em silencio.`

Run: `node scripts/so-comentarios.mjs`
Expected: `So comentario mudou.`

- [ ] **Passo 5: Verificar tudo**

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: sem erro de tipo nem de lint, `Tests  275 passed | 102 skipped (377)`.

- [ ] **Passo 6: Commit**

```bash
git add docs/api/componentes.md src/components
git commit -F - <<'EOF'
Leva o porque dos demais componentes para docs/api

As tres listas de Configuracoes repetiam o mesmo bloco de explicacao em
cada formulario. O contrato de cada componente passa a ter um lugar so,
em docs/api/componentes.md, e no codigo fica a linha que impede alguem
de fechar o formulario na recusa ou de perder o foco.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

**Revisão desta tarefa:** a seção de `conferencia-fatura.tsx` diz por que o envio usa
`onSubmit`; os avisos listados ficaram, os de JSX numa linha só; nada de `src/components/ui/`
mudou; o verificador está limpo.

---

### Tarefa 6: Rotas e middleware

**Arquivos:**
- Criar: `docs/api/app.md`
- Enxugar, com as linhas de comentário de hoje: `src/app/(app)/despesas/page.tsx` (51),
  `src/app/(app)/error.tsx` (35), `src/app/(app)/layout.tsx` (22),
  `src/app/(app)/configuracoes/page.tsx` (22), `src/app/(app)/resumo/page.tsx` (19),
  `src/app/layout.tsx` (18), `src/middleware.ts` (18), `src/app/(app)/recorrentes/page.tsx` (17),
  `src/app/competencia-atual.ts` (11), `src/app/(app)/graficos/page.tsx` (10),
  `src/app/(app)/lixeira/page.tsx` (8), `src/app/page.tsx` (5)

**Interfaces:**
- Consome: `node scripts/so-comentarios.mjs` (Tarefa 1); `docs/api/componentes.md`, para onde
  as entradas das páginas podem apontar.
- Produz: `docs/api/app.md` com `# Rotas e middleware`, uma introdução e as seções
  `## middleware.ts`, `## competencia-atual.ts`, `## layout.tsx`, `## page.tsx`,
  `## (app)/layout.tsx`, `## (app)/error.tsx` e `## (app)/<tela>/page.tsx`. A âncora
  `#middlewarets` é citada pelo aviso do middleware.

- [ ] **Passo 1: Escrever a introdução e a seção do middleware, e enxugar `src/middleware.ts`**

```markdown
# Rotas e middleware

As rotas de `src/app/` e o `src/middleware.ts`: onde o mundo externo entra. O mapa está em
[`arquitetura.md`](../arquitetura.md#camada-4--srcapp).

## middleware.ts

Tudo exige sessão, menos o que o próprio login precisa e os arquivos estáticos.

- **Regra:** o `matcher` deixa de fora `api/auth`, `entrar`, `_next/static`, `_next/image` e
  todo caminho terminado em `.extensao` (`.*\.[^/]+$`), que cobre o que mora em `public/`.
- **Por quê:** sem a regra da extensão, o middleware respondia arquivo estático com
  redirecionamento para o login. `/robots.txt` devolvia 307 para `/entrar` em produção, e um
  buscador leria a tela de login no lugar do arquivo. O mesmo valeria para `manifest.json`,
  `sitemap.xml` e qualquer imagem pública. `favicon.ico` saiu da lista nominal porque a regra
  já o cobre, e manter exceção por nome sugeria que arquivo estático precisa dela.
- **Cuidado:** nenhuma rota deste sistema tem ponto no caminho. **Se um dia existir uma, ela
  nasce sem login**, e o sintoma é uma página privada abrindo para qualquer um.
```

E `src/middleware.ts` fica:

```ts
export { auth as middleware } from '@/server/auth';

export const config = {
  // Rota com ponto no caminho escapa do login — ver docs/api/app.md#middlewarets
  matcher: ['/((?!api/auth|entrar|_next/static|_next/image|.*\\.[^/]+$).*)'],
};
```

Run: `node scripts/so-comentarios.mjs`
Expected: `src/middleware.ts` na tabela e `So comentario mudou.`

- [ ] **Passo 2: Escrever as outras seções e enxugar as rotas**

Um arquivo por vez. Os avisos que ficam:

- `competencia-atual.ts`, em `dataDeHoje`: `// Fuso de Sao Paulo, nunca o do runtime: a Vercel roda em UTC e vira o dia as 21h.`
  e, no topo, `// Fora de src/domain de proposito: e a unica peca que toca o relogio.`
- `(app)/despesas/page.tsx`, na consulta de contas:
  `// Sem filtro de ativa: conta desativada com parcela no mes sumiria do resumo, e o mes nao abriria.`
  e, na de categorias, `// Sem filtro de arquivada: a cor na grade e o modo editar precisam da categoria arquivada.`
  O resto do raciocínio (o trecho perto da linha 71 inclusive) vai para a seção da página.
- `(app)/resumo/page.tsx`, em `contasCartao`:
  `// Inclui cartao aposentado com parcela no mes: senao a matriz mostra o Somado sem a conferencia.`
- `(app)/error.tsx`, no botão: `// retry, e nao reset: reset remonta sem nova busca e nunca recupera erro de Server Component.`
  e, na mensagem: `// Nao afirma dado incoerente: esta fronteira pega qualquer erro, ate um tropeco do Neon.`
- `(app)/layout.tsx`, no `Suspense` da barra lateral: `// Sem o Suspense o build falha: a BarraLateral usa useSearchParams().`
- `(app)/configuracoes/page.tsx`: se um comentário de outro arquivo apontava para "o comentário
  em `configuracoes/page.tsx`" (a barra lateral, na Tarefa 5), o conteúdo agora está na seção
  da página; confira que a seção diz o que o ponteiro prometia.

- [ ] **Passo 3: Verificar tudo**

Run: `node scripts/so-comentarios.mjs && npx tsc --noEmit && npm run lint && npm test`
Expected: `So comentario mudou.`, sem erro de tipo nem de lint, `Tests  275 passed | 102 skipped (377)`.

- [ ] **Passo 4: Commit**

```bash
git add docs/api/app.md src/app src/middleware.ts
git commit -F - <<'EOF'
Leva o porque das rotas e do middleware para docs/api

O middleware tinha dezoito linhas de comentario em volta de uma linha de
codigo. A historia do robots.txt e da regra da extensao vai para
docs/api/app.md; no codigo fica o aviso de que rota com ponto nasce sem
login, apontando para la.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

**Revisão desta tarefa:** o aviso do middleware aponta para uma âncora que existe; o
`Suspense` do layout continua avisado; nenhum `'use client'` ou `'use server'` saiu; o
verificador está limpo.

---

### Tarefa 7: Scripts, seed, e2e e configs

**Arquivos:**
- Criar: `docs/api/scripts.md`
- Enxugar, com as linhas de comentário de hoje: `scripts/importar-planilha.ts` (155),
  `scripts/testar-banco.mjs` (66), `scripts/importar-planilha.test.ts` (33),
  `scripts/dados-ficticios.ts` (27), `playwright.config.ts` (9), `e2e/lancar-parcelado.spec.ts`
  (7), `prisma/seed.ts` (4), `eslint.config.mjs` (2), `next.config.ts` (1)

**Interfaces:**
- Consome: `node scripts/so-comentarios.mjs` (Tarefa 1).
- Produz: `docs/api/scripts.md` com `# Scripts e configuração` e as seções
  `## testar-banco.mjs`, `## importar-planilha.ts`, `## dados-ficticios.ts`, `## prisma/seed.ts`
  e `## Configuração da raiz`.

- [ ] **Passo 1: `testar-banco.mjs`**

A seção leva o raciocínio do cabeçalho de hoje: por que o runner existe (ligar os testes de
banco à mão já apagou dado real), as três recusas (lê `DATABASE_URL_TESTE` e ignora a
`DATABASE_URL`; recusa o mesmo endpoint do Neon; recusa a variável ausente), por que existem
duas guardas (a da suíte protege o conteúdo, a do runner protege o endereço), por que aplica as
migrations antes, por que roda em série, e por que não há `dotenv` nem `cross-env`. Links:
`decisoes.md#a-suíte-de-banco-lê-database_url_teste-nunca-a-database_url` e
`decisoes.md#os-testes-de-banco-rodam-em-série-e-isso-não-é-desperdício`.

Os avisos que ficam:

- o shebang `#!/usr/bin/env node`, intacto.
- em `lerDoEnv`: `// Corta no primeiro =: a URL tem = na query string.`
- na execução em série: `// Em serie de proposito: nao paralelize sem dar a cada arquivo o proprio banco.`

Run: `node scripts/so-comentarios.mjs`
Expected: `So comentario mudou.`

- [ ] **Passo 2: `importar-planilha.ts`, `dados-ficticios.ts` e `prisma/seed.ts`**

Escreva as seções e enxugue. Os avisos que ficam:

- `importar-planilha.ts`, no leitor de blocos: `// As faixas de coluna saem da linha de blocos e da de colunas, nunca de posicao fixa.`
- `importar-planilha.ts`, no fim: `// So roda quando executado direto pelo tsx, nunca quando o teste importa o modulo.`
- `dados-ficticios.ts`, no topo: `// Tudo inventado: nada financeiro de verdade sai do .env e do banco de producao.`
- `prisma/seed.ts`, no `update: {}` do membro: `// Nunca sobrescreve: a escolha de quem absorve a sobra fica como esta.`

O que o importador recusa e quando ele lança entra na seção como **Lança**.

- [ ] **Passo 3: Testes do importador, e2e e configs**

`importar-planilha.test.ts` e `e2e/lancar-parcelado.spec.ts` pelo critério de testes.
`playwright.config.ts`, `eslint.config.mjs` e `next.config.ts`: o que os comentários explicam
vai para `## Configuração da raiz`, e fica no arquivo só aviso que evite bug.

- [ ] **Passo 4: Verificar tudo**

Run: `node scripts/so-comentarios.mjs && npx tsc --noEmit && npm run lint && npm test`
Expected: `So comentario mudou.`, sem erro de tipo nem de lint, `Tests  275 passed | 102 skipped (377)`.

- [ ] **Passo 5: Commit**

```bash
git add docs/api/scripts.md scripts prisma/seed.ts e2e playwright.config.ts eslint.config.mjs next.config.ts
git commit -F - <<'EOF'
Leva o porque dos scripts e configs para docs/api

O runner dos testes de banco existe para que apontar a suite destrutiva
para producao nao seja possivel, e o cabecalho dele era o unico lugar
que dizia isso. O raciocinio vai para docs/api/scripts.md, ao lado do
importador e do seed; no codigo ficam os avisos de ordem e de corte.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

**Revisão desta tarefa:** as três recusas do `testar-banco.mjs` estão descritas no doc; o
shebang continua; nenhum arquivo de `prisma/migrations/` mudou (`git diff --stat main -- prisma/migrations`
vazio); o verificador está limpo.

---

### Tarefa 8: Fechamento

**Arquivos:**
- Modificar: `docs/arquitetura.md`, `docs/decisoes.md`, `CLAUDE.md`, `README.md`,
  `docs/estado.md`
- Remover: `scripts/so-comentarios.mjs`

**Interfaces:**
- Consome: os cinco arquivos de `docs/api/` (Tarefas 2 a 7) e as âncoras deles.
- Produz: os docs apontando para `docs/api/`, as contagens novas, e a branch sem o verificador.

- [ ] **Passo 1: Trocar a coluna Interface de `arquitetura.md` por links**

Na tabela da Camada 1 (cabeçalho `| Módulo | O que garante | Interface |`), o cabeçalho vira
`| Módulo | O que garante | API |`, e a célula da última coluna de cada linha vira um link para
a seção do módulo. Linha de `money.ts`:

```markdown
| `money.ts` | Dinheiro é inteiro em centavos, e entrada ambígua é recusada | [dominio.md#moneyts](api/dominio.md#moneyts) |
```

Na tabela de repositórios (cabeçalho `| Arquivo | Interface |`), o cabeçalho vira
`| Arquivo | API |`, e cada célula vira o link para a seção:

```markdown
| `repositorios/lancamento.ts` | [servidor.md#repositorioslancamentots](api/servidor.md#repositorioslancamentots) |
```

Antes de apagar cada célula, confira que tudo o que ela dizia além da lista de nomes (por
exemplo, "lê parcelas de todas as competências" em `graficos.ts`, "carrega todo lançamento fora
da lixeira e filtra em memória" em `busca.ts`) está na seção correspondente de `docs/api/`.

- [ ] **Passo 2: Corrigir os trechos que citavam comentário**

Em `docs/arquitetura.md`:

- troque "Leia os comentários antes de simplificar qualquer coisa ali." por
  "Leia a seção dele em [`api/componentes.md`](api/componentes.md#despesaspainel-lancamentotsx)
  antes de simplificar qualquer coisa ali."
- troque "O registro completo está nos comentários de `painel-lancamento.tsx` (o `enviar`) e de
  `conferencia-fatura.tsx`." por "O registro completo está em
  [`api/componentes.md`](api/componentes.md), nas seções de `painel-lancamento.tsx` (o
  `enviar`) e de `conferencia-fatura.tsx`."
- o trecho "Há um comentário marcando o ponto em `painel-lancamento.tsx`, logo acima de
  `escopoPadrao` (\"ATENCAO, terceiro caso da mesma familia, hoje inalcancavel\")" continua
  certo: confira com `grep -n "ATENCAO, terceiro caso" src/components/despesas/painel-lancamento.tsx`.
- em *Como acrescentar coisas*, acrescente o item: "**Export novo em `src/domain/` ou
  `src/server/`** ganha entrada em [`api/`](api/README.md); `scripts/docs-api.test.ts` falha
  sem ela."

Em `docs/decisoes.md`, troque "e o motivo está no comentário dela" por "e o motivo está na
entrada dela em [`api/servidor.md`](api/servidor.md#repositoriosconfiguracaots)".

Run: `grep -rn -i "nos comentários\|no comentário\|os comentários antes" docs/*.md`
Expected: nenhuma linha que ainda mande ler comentário de código.

- [ ] **Passo 3: `CLAUDE.md` e `README.md`**

Em `CLAUDE.md`, na tabela *Onde está cada coisa*, depois da linha de `docs/arquitetura.md`:

```markdown
| [`docs/api/`](docs/api/README.md) | O contrato e o porquê de cada export, um arquivo por camada |
```

e, depois da linha da spec do bloco 2:

```markdown
| [`docs/specs/2026-12-11-comentarios-e-docs-api-design.md`](docs/specs/2026-12-11-comentarios-e-docs-api-design.md) | Design da limpeza de comentários: o que fica no código, o formato de `docs/api/` e o verificador |
```

Em *Convenções*, depois do item **Idioma**:

```markdown
- **Comentários.** Só o aviso que evita bug não óbvio, em `//` de até duas linhas, sem JSDoc
  descritivo e sem histórico. O contrato e o porquê de cada export vão para
  [`docs/api/`](docs/api/README.md), e `scripts/docs-api.test.ts` cobra a entrada de todo
  export de `src/domain/` e `src/server/`.
```

No item **Testes** de `CLAUDE.md`, troque "`npm test` roda 273" por "`npm test` roda 275" e
"roda os 375" por "roda os 377".

Em `README.md`, troque "São 273 testes" por "São 275 testes" e "Roda os 375" por "Roda os 377".

- [ ] **Passo 4: `docs/estado.md`**

Em *Onde estamos*, antes do primeiro parágrafo, acrescente (com a data do dia da execução):

```markdown
**Em <data de hoje, AAAA-MM-DD> o código perdeu quase todos os comentários, e o porquê foi para
[`api/`](api/README.md)** (branch `docs-api`, sem merge). Ficaram só os avisos que evitam bug,
em até duas linhas. O contrato de cada export mora agora em `docs/api/`, um arquivo por camada,
e `scripts/docs-api.test.ts` cobra a entrada de todo export de `src/domain/` e `src/server/`.
Nenhuma linha de código mudou: um verificador comparou o código sem comentários antes e depois,
camada por camada, e saiu da branch no último commit. O desenho está em
[`specs/2026-12-11-comentarios-e-docs-api-design.md`](specs/2026-12-11-comentarios-e-docs-api-design.md).
```

Em *O que já funciona*, troque a frase e a saída literal do `npm test` pelas de agora:

~~~markdown
**`npm test` hoje: 275 passando e 102 pulados.** Saída literal:

```
 Test Files  21 passed | 6 skipped (27)
      Tests  275 passed | 102 skipped (377)
```
~~~

A frase seguinte, sobre o `test:banco` observado em 2026-12-10 com `375 passed`, é registro
datado: fica, com " (antes do teste de cobertura de `docs/api/`)" depois de `375 passed (375)`.

- [ ] **Passo 5: Última execução do verificador, contra a branch inteira**

Run: `node scripts/so-comentarios.mjs > /tmp/verificador-final.txt; echo "exit $?"; tail -5 /tmp/verificador-final.txt`
Expected: `exit 0`, a linha `TOTAL` com o "depois" na casa das dezenas, e `So comentario mudou.`
A saída inteira vai no relatório final da branch.

- [ ] **Passo 6: Remover o verificador**

Run: `git rm -q scripts/so-comentarios.mjs && git status --short`
Expected: `D  scripts/so-comentarios.mjs` e os docs modificados.

- [ ] **Passo 7: Verificar tudo**

Run: `npx tsc --noEmit && npm run lint && npm test && npm run build`
Expected: sem erro de tipo nem de lint; `Tests  275 passed | 102 skipped (377)`; build
concluído. O `build` roda `prisma generate`, que não toca o banco. Se ele falhar com `EPERM` ao
renomear o engine, há um `next dev` segurando o arquivo: avise, não mate processo que você não
abriu.

- [ ] **Passo 8: Commit**

```bash
git add docs CLAUDE.md README.md
git commit -F - <<'EOF'
Fecha a limpeza de comentarios nos docs e remove o verificador

Os docs que mandavam ler um comentario de codigo passam a apontar para
docs/api, a arquitetura deixa de repetir a lista de exports que agora
mora la, e o CLAUDE.md ganha a convencao para o codigo nao voltar a
acumular explicacao. O verificador ja cumpriu o papel dele e sai: a
saida da ultima execucao, contra a branch inteira, esta no relatorio.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

**Revisão desta tarefa:** todo link novo para `api/…#ancora` aponta para uma seção que existe;
nenhum doc ainda manda ler comentário de código; as contagens batem com a saída do `npm test`;
`scripts/so-comentarios.mjs` não existe mais.

---

## Fechamento

Depois das oito tarefas: revisão final da branch inteira contra a spec, com a saída da última
execução do verificador (Tarefa 8, Passo 5) à mão.

**Publicar:** merge na `main` e push, **com a palavra do usuário**. Não há migration nem
mudança de comportamento: o deploy da Vercel publica o mesmo sistema. No merge, o parágrafo do
`estado.md` que diz "sem merge" passa a dizer que a limpeza entrou na `main`.
