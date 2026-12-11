# Código com poucos comentários e a documentação de API — documento de design

Data: 2026-12-11. O código acumulou comentários demais: **3.236 linhas de comentário para
12.555 de código** em `src/`, `scripts/`, `prisma/` e `e2e/`, 26%. A maior parte explica o
porquê — um bug que já aconteceu, uma spec, uma decisão — e boa parte disso já está em
`docs/decisoes.md` e `docs/arquitetura.md`, ou é histórico que o git guarda. O usuário prefere
código limpo, com comentário só onde é de fato necessário, e as explicações numa documentação
de API.

**Nenhuma linha de código muda.** Só comentários saem do código, e o conteúdo que importa vai
para `docs/api/`. Isso é verificado mecanicamente (seção 5), e é o que torna um diff desse
tamanho revisável.

## 1. Decisões tomadas com o usuário

| Pergunta | Escolha |
|---|---|
| Forma da documentação de API | **Markdown escrito à mão em `docs/api/`**, um arquivo por camada. Não TypeDoc: ele exigiria um JSDoc por export, o contrário do pedido |
| O que fica no código | **Só o aviso que evita bug**, em até duas linhas, sem JSDoc descritivo e sem histórico |
| Como executar | **Tudo de uma vez, camada por camada**, numa branch, com um verificador que prova que só comentário mudou |
| Deriva do doc | **Um teste de cobertura** que exige todo export de `src/domain/` e `src/server/` em `docs/api/` |

## 2. Onde estão os comentários hoje

| Onde | Linhas de comentário | Linhas de código |
|---|---|---|
| `src/server/repositorios/` (com os testes de banco) | 723 | 2.966 |
| `src/components/despesas/` | 526 | 1.830 |
| `src/components/configuracoes/` | 398 | 1.263 |
| `src/components/resumo/` | 195 | 640 |
| `src/app/(app)/` | 184 | 338 |
| `src/domain/` (sem os testes) | 456 | 783 |
| `scripts/` | 281 | 810 |
| resto (demais componentes, actions, infra, testes do domínio, `prisma/`, `e2e/`) | 473 | 3.925 |

O maior arquivo sozinho é `src/components/despesas/painel-lancamento.tsx`, com 237 linhas.
`src/components/ui/` (shadcn) tem 16 e fica fora (seção 8). `prisma/schema.prisma` tem 35, e
entra.

## 3. `docs/api/`

### 3.1 Arquivos

| Arquivo | Cobre |
|---|---|
| `docs/api/README.md` | O índice e o formato de uma entrada (3.2) |
| `docs/api/dominio.md` | Os módulos de `src/domain/`, a fixture inclusive |
| `docs/api/servidor.md` | O modelo de dados (`prisma/schema.prisma`), a infraestrutura (`auth`, `auth-regras`, `db`, `membro-da-sessao`), os repositórios e as actions |
| `docs/api/componentes.md` | `casco/`, `despesas/`, `resumo/`, `configuracoes/`, `recorrentes/`, `lixeira/`, `graficos/` |
| `docs/api/app.md` | As rotas, os layouts, `error.tsx`, `src/middleware.ts` e `competencia-atual.ts` |
| `docs/api/scripts.md` | `importar-planilha`, `testar-banco`, `dados-ficticios`, `prisma/seed` e os arquivos de configuração da raiz que tinham comentário |

Cada módulo é uma seção `##` com o nome do arquivo (`## divisao.ts`), o que dá a âncora
estável que um comentário pode citar (`docs/api/dominio.md#divisaots`).

### 3.2 Uma entrada

Em **domínio e servidor**, toda função exportada ganha uma entrada `###` com a assinatura, e
só as linhas que se aplicam:

```markdown
### `limitesDeParcelas(alcance, totalAntigo): LimitesDeParcelas`
O mínimo e o máximo que o campo Parcelas aceita para o alcance.
- **Regra:** só o alcance que chega à última parcela muda o total.
- **Por quê:** um pedaço que para antes tem vizinho… → [decisões](../decisoes.md#…)
- **Lança:** nunca; devolve `minimo === maximo` quando o total é fixo.
```

- **Regra** — o comportamento que quem chama precisa saber e que a assinatura não diz.
- **Por quê** — o motivo, quando ele é desta função. Se já mora em `decisoes.md`,
  `regras-de-negocio.md` ou numa armadilha de `arquitetura.md`, a linha é um link, não uma
  cópia.
- **Lança / Recusa** — quando lança, e que `{ ok: false, motivo }` devolve.

Tipo exportado ganha entrada quando tem significado próprio (`PlanoDeDivisao`, `Alcance`,
`ResultadoGravacao`); os demais entram numa linha do módulo, cada nome entre crases, que é o
que o teste de cobertura procura (seção 6): ``Tipos: `Faixa`, `ParcelaGerada`.`` Constantes,
como `MAXIMO_DE_PARCELAS`, também — com o porquê do valor quando ele tem um.

Em **componentes e app**, a entrada é por componente ou rota: o que recebe, o que faz que não
é óbvio pela tela, e com quem conversa (action, cookie, outro componente). Helper interno não
entra.

### 3.3 Convivência com os docs que já existem

- **`decisoes.md`** continua sendo o lugar de "por que esta escolha e não outra";
  **`regras-de-negocio.md`**, o do comportamento; as **armadilhas** de `arquitetura.md`, o do
  que já mordeu. O `docs/api/` aponta para eles e não os repete, e eles não são reescritos.
- **`arquitetura.md`** fica com o mapa, as camadas, o "como acrescentar" e as armadilhas. A
  coluna **Interface** das tabelas de módulos (domínio e repositórios) sai, trocada por um link
  para a seção do módulo em `docs/api/`: duas listas de exports divergiriam.
- **`CLAUDE.md`** ganha a linha de `docs/api/` na tabela de documentos.

O `docs/api/` é, então, o **contrato** de cada export mais o porquê que só diz respeito àquela
função — o que hoje mora num comentário e não tem outro lugar.

## 4. O critério no código

### 4.1 O que fica

**O aviso de armadilha**: mexer na linha seguinte quebra algo não óbvio, e quem mexe não iria
procurar num documento. Os que a leitura já achou:

- o `matcher` de `src/middleware.ts` — uma rota com ponto no caminho nasce sem login;
- `recorrenteId` e `competenciaRecorrente` no mesmo `create` do lançamento — num `update`
  separado, o clique duplo gera a recorrente de novo;
- `terceiroDaEntrada` só depois das recusas — senão a fatura travada deixa terceiro órfão no
  cadastro;
- `travaEntre` dentro da transação da gravação — fora dela, a outra pessoa trava entre a
  conferência e a escrita;
- a conferência no `beforeAll` e a limpeza no `beforeEach` da suíte destrutiva — juntá-las
  reintroduz o bug;
- no `schema.prisma`, `RECEBIDO` legado ("não grave nem leia") e o índice único da
  recorrente.

**Forma:** `//`, no máximo duas linhas. JSDoc não, porque aparece no hover como descrição.
Quando o aviso precisa de mais, ele aponta para o doc:

```ts
// Rota com ponto no caminho escapa do login — ver docs/api/app.md#middlewarets
```

**Diretivas** (`eslint-disable…`, `@ts-expect-error`) ficam sempre, com o motivo na mesma
linha.

### 4.2 O que sai

- **JSDoc que descreve um export**, de função, tipo, campo ou constante. O conteúdo vai para
  `docs/api/`.
- **Histórico**: "antes era", "bloco 2", "achado 2 da revisão de bc54df3", hash de commit,
  "comportamento 3 — ver o formulário anterior à fusão". O git guarda.
- **Número de armadilha e caminho de spec** soltos no código. O aviso que fica aponta para
  `docs/api/`, cujas âncoras são os nomes dos arquivos.
- **Comentário que narra** o que a linha faz, e rótulo de JSX (`{/* seção X */}`).

### 4.3 Testes, scripts e schema

- **Testes** seguem o mesmo critério. Comentário que explica o cenário vira o **título** do
  `it(...)` quando o título não o diz, em vez de ir para o doc; aviso, como o da suíte
  destrutiva, fica, encurtado.
- **Scripts:** o raciocínio de segurança do `testar-banco.mjs` (por que ele lê
  `DATABASE_URL_TESTE`, por que recusa o mesmo endpoint) vai para `docs/api/scripts.md`. As
  mensagens de `abortar(...)` já explicam o motivo a quem roda.
- **`schema.prisma`:** o significado de cada campo vai para a seção do modelo de dados em
  `docs/api/servidor.md`; ficam os avisos.

### 4.4 O que não muda

**Nenhum identificador é renomeado, nenhuma linha de código muda.** Se um nome só fazia
sentido com o comentário ao lado, ele é anotado no relatório da camada, para outra rodada. A
única exceção são os títulos de teste (4.3), que o verificador trata à parte.

## 5. O verificador

`scripts/so-comentarios.mjs`, rodado com `node scripts/so-comentarios.mjs`. Vive só na branch
e sai no último commit (seção 7); o que fica de prova é a saída dele no relatório de cada
camada.

- **Base:** o `merge-base` entre `HEAD` e `main`. Compara a versão da base (`git show`) com a
  da árvore de trabalho, para pegar também o que ainda não foi commitado.
- **Arquivos:** todo `.ts`, `.tsx` e `.mjs` alterado em `src/`, `scripts/`, `prisma/`, `e2e/` e
  na raiz, mais `prisma/schema.prisma`.
- **Como compara:** passa as duas versões pelo parser do TypeScript (`typescript`, já
  instalado) e imprime cada uma com `createPrinter({ removeComments: true })`. O printer
  reformata tudo, então espaço e quebra de linha não contam. Antes de comparar, normaliza
  duas coisas, e só elas:
  - a expressão JSX vazia `{}` que sobra de um `{/* … */}` removido;
  - nos arquivos de teste (`*.test.ts`, `*.test.tsx`, `e2e/*.spec.ts`), o primeiro argumento
    literal de `it`, `test` e `describe` (e de `.each`, `.skip`, `.only`).
- **`schema.prisma`:** tira os comentários `//` e as linhas vazias, apara as linhas e
  compara.
- **Acusa** todo arquivo cuja versão normalizada difere, todo arquivo de código removido e
  todo arquivo de código novo, menos os dois que esta mudança cria: o próprio verificador e o
  teste de cobertura. Sai com código 1 quando acusa algo.
- **Conta**, por arquivo e no total, as linhas de comentário antes e depois — é o número que
  vai no relatório.

O verificador não enxerga comentário que era diretiva: um `@ts-expect-error` ou
`eslint-disable` removido aparece no `tsc` ou no `lint`, que rodam junto (seção 7.2).

## 6. O teste de cobertura

`scripts/docs-api.test.ts`, que o Vitest já inclui (`scripts/**/*.test.ts`), sem banco nem
rede.

- **Lê** todo `.ts` de `src/domain/` e `src/server/` que não é `*.test.ts`, a fixture inclusive.
- **Extrai** os nomes exportados: `export [async] function|const|let|type|interface|class|enum
  Nome`; a desestruturação `export const { handlers, auth, signIn, signOut } =`; e
  `export { a, b as c }`, pelo nome exportado.
- **Casa** cada nome contra os trechos entre crases de `docs/api/*.md`: o nome tem que aparecer
  como palavra inteira dentro de algum deles. `` `limitesDeParcelas(alcance, totalAntigo)` ``
  conta.
- **Dois `it`**, um para o domínio e outro para o servidor. A falha lista todo `arquivo: nome`
  ausente, não só o primeiro.

O `it` do domínio entra no commit do domínio; o do servidor, no do servidor. `npm test` passa de
273 para **275**, e `npm run test:banco` de 375 para **377**.

O teste garante que todo export tem entrada, não que o texto está certo. Isso é da revisão.

## 7. Execução

### 7.1 Branch e commits

Branch `docs-api`, num **worktree** separado: o `docs/estado.md` modificado e a pasta
`linkedin/`, sem commit na `main`, não podem entrar nesta branch. Os subagentes commitam na
branch, como o `CLAUDE.md` permite durante um plano; o merge na `main` e o push são com o
usuário.

| # | Commit | Conteúdo |
|---|---|---|
| 1 | Verificador | `scripts/so-comentarios.mjs` |
| 2 | Domínio | `docs/api/README.md`, `docs/api/dominio.md`, a limpeza de `src/domain/`, o teste de cobertura com o `it` do domínio |
| 3 | Servidor | `docs/api/servidor.md`, a limpeza de `src/server/` e de `prisma/schema.prisma`, o `it` do servidor |
| 4 | Despesas | `docs/api/componentes.md` com a seção de `despesas/`, e a limpeza dela |
| 5 | Demais componentes | O resto de `componentes.md` e de `src/components/` |
| 6 | App | `docs/api/app.md`, `src/app/` e `src/middleware.ts` |
| 7 | Scripts e o que sobrou | `docs/api/scripts.md`, `scripts/`, `prisma/seed.ts`, `e2e/` e os configs da raiz |
| 8 | Fechamento | A coluna Interface de `arquitetura.md` trocada por links; no `CLAUDE.md`, as linhas de `docs/api/` e desta spec na tabela, a convenção de comentário (7.3) e as contagens de teste; `docs/estado.md`; a remoção do verificador, depois da última execução dele |

Os testes de cada camada vão no commit da camada.

### 7.2 Verificação

**Por camada:** o verificador sem acusação, `npm test`, `npm run lint` e `npx tsc --noEmit`; e
um revisor que confere o texto do `docs/api/` contra o código, porque nenhuma ferramenta pega
doc errado. O relatório da camada traz a contagem antes e depois, a lista de avisos que ficaram
e os nomes candidatos a renomear (4.4).

**No fim:** tudo isso mais `npm run build`, e a contagem total. A última execução do
verificador é a do commit 8 antes de ele se remover, contra a branch inteira; a saída dela vai
no relatório final. `npm run test:banco` é
dispensável — o verificador prova que nenhum código mudou —, e roda se o usuário pedir.

Não há número alvo: quem decide é o critério. Pela leitura, a expectativa é cair das 3.236
linhas para algumas dezenas.

### 7.3 A convenção nova

Em *Convenções* do `CLAUDE.md`:

> **Comentários.** Só o aviso que evita bug não óbvio, em `//` de até duas linhas, sem JSDoc
> descritivo e sem histórico. O contrato e o porquê de cada export vão para
> [`docs/api/`](docs/api/README.md), e o teste de cobertura cobra a entrada de todo export de
> `src/domain/` e `src/server/`.

## 8. Fora deste documento

- **Renomear identificadores ou refatorar.** Os candidatos saem nos relatórios, para outra
  rodada.
- **Regra de lint contra comentário.** Nenhuma regra do ESLint mede "comentário necessário"; a
  convenção e a revisão bastam.
- **TypeDoc ou site gerado.**
- **`src/components/ui/`** — primitivas do shadcn, código de terceiro.
- **As migrations em `prisma/migrations/`** — já aplicadas; editar o arquivo muda o checksum
  que o Prisma confere.
- **`next-env.d.ts` e `AGENTS.md`** — gerados pelo Next.
- **Reescrever `decisoes.md`, `regras-de-negocio.md` ou as specs.** Eles só recebem links.

## 9. Publicação

Como nada além de comentário muda no código, o deploy da `main` na Vercel não muda
comportamento nenhum. O merge e o push esperam a autorização do usuário, como sempre.
