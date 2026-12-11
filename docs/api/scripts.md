# Scripts e configuração

Os scripts de `scripts/`, o seed do banco e os arquivos de configuração da raiz. Nenhum deles
é código da aplicação: rodam à mão, e quatro mexem em banco (o runner dos testes de banco, o
importador, os dados fictícios e o seed), por isso o porquê deles está aqui e não em comentário.

## testar-banco.mjs

O runner de `npm run test:banco`. Roda a suíte inteira, com os testes de banco ligados,
contra a branch de teste do Neon. Uso: `npm run test:banco`; o que vem depois de `--` vai para
o Vitest (`npm run test:banco -- -t "nome do caso"`).

**Por que existe.** Os testes de banco ficam atrás de `TESTE_DESTRUTIVO=1` porque apagam
lançamento, parcela, rateio e fatura do banco apontado por `DATABASE_URL`. Antes do runner,
ligá-los exigia exportar as duas variáveis à mão, e errar a `DATABASE_URL` apagou dado real. O
runner existe para que apontar a suíte destrutiva para produção deixe de ser possível. O
porquê completo está em
[`decisoes.md`](../decisoes.md#a-suíte-de-banco-lê-database_url_teste-nunca-a-database_url).

**Recusa** (sai com código 1 e mensagem):

- `DATABASE_URL_TESTE` ausente do `.env`. Não cai num padrão.
- `DATABASE_URL_TESTE` e `DATABASE_URL` com o mesmo endpoint do Neon, que é o primeiro rótulo do
  host e o que distingue uma branch da outra.
- O `vitest.mjs` não estar em `node_modules`: pede `npm install`.
- A migration não aplicar no banco de teste: a suíte nem começa. Esta recusa vem depois do
  `migrate deploy`, que já rodou contra o banco de teste (nunca o de produção).

**Regra.**

- Lê `DATABASE_URL_TESTE` do `.env` e **ignora** a `DATABASE_URL` de verdade para o banco que a
  suíte usa. A `DATABASE_URL` só é lida para a comparação de endpoint.
- Passa ao filho `DATABASE_URL` igual à de teste e `TESTE_DESTRUTIVO=1`. É o único lugar onde
  essa variável é ligada.
- Repassa ao Vitest os argumentos da linha de comando.

**Duas guardas.** A suíte tem a própria guarda (recusa banco que já tem lançamento), e ela
protege o **conteúdo**; o runner protege o **endereço**. Elas erram de formas diferentes, então
as duas ficam.

**Migrations antes da suíte.** O runner roda `prisma migrate deploy` contra o banco de teste
antes de tudo. Sem isso, cada migration nova exigia lembrar de aplicá-la também lá, e o
esquecimento aparecia como dezenas de testes quebrando com "column does not exist", que parece
bug de código e é só banco atrasado. O comando é idempotente: sem migration pendente, não faz
nada.

- A URL direta sai da de teste tirando o `-pooler` do host, convenção do Neon. Migration não
  pode ir pelo pooler: ela usa advisory lock, que o PgBouncer em modo transação não sustenta.
- `DATABASE_URL` e `DIRECT_URL` são passadas explicitamente. O schema declara
  `directUrl = env("DIRECT_URL")`; sem sobrescrever, o CLI leria a `DIRECT_URL` do `.env`,
  que é a de **produção**.

**Em série.** O Vitest roda com `--no-file-parallelism`, e não é opcional: os arquivos de teste
de banco compartilham um banco só, e o `limpar()` de um apaga o que o outro está lendo, com
falhas que parecem bug de produção e não são. Ver
[`decisoes.md`](../decisoes.md#os-testes-de-banco-rodam-em-série-e-isso-não-é-desperdício).
Só vale trocar por paralelismo dando a cada arquivo o seu próprio banco.

**Sem dependência nova.** `dotenv` e `cross-env` não estão no projeto, e ler uma chave de um
arquivo de texto não justifica instalar nada. Por isso `lerDoEnv` lê o `.env` à mão: ignora
linha de comentário e linha sem `=`, corta no **primeiro** `=` (a URL tem `=` na query string)
e tira aspas em volta do valor.

**Vitest sem shell.** O runner chama o `vitest.mjs` pelo caminho, com o Node que já está
rodando, e não `npx` com `shell: true`. O Node avisa (DEP0190) que argumento passado com shell
não é escapado, e aqui chegam argumentos do usuário. O caminho sai da localização deste arquivo
e não de `import.meta.resolve('vitest/vitest.mjs')`: esse subcaminho não está nos `exports` do
pacote, e a resolução falha com `ERR_PACKAGE_PATH_NOT_EXPORTED`.

O shebang `#!/usr/bin/env node` da primeira linha é o que deixa o arquivo executável direto.

## importar-planilha.ts

Importa o mês corrente e as parcelas em aberto da planilha do Google Sheets. Script de uso
único: lê o CSV exportado da aba do mês e cria os lançamentos com as parcelas já posicionadas
nas competências certas, gravando pelo mesmo repositório que a aplicação usa
([`criarLancamento`](servidor.md#repositorioslancamentots)). Não vira tela nem funcionalidade.

Uso:

```
npx tsx scripts/importar-planilha.ts <caminho.csv> <competencia AAAA-MM> <contaCartaoId> <contaExternaId>
```

Sem os quatro argumentos, imprime o uso e sai com código 1. A parte pura (`interpretarLinha`,
`dividirLinhaCsv`, `interpretarPlanilha`) é testada sem banco; a rotina `importar` grava.

### O formato do CSV

Exportado como "Valores separados por vírgula". A planilha é **colunar**: os blocos ficam lado
a lado, em faixas de colunas, e não um embaixo do outro. Três linhas de cabeçalho descrevem o
arquivo:

- **Linha de grupos**, a primeira linha não vazia: os títulos `C6` e `OUTROS`, cada um na
  coluna onde seu primeiro bloco começa. `C6` vira lançamento de conta de cartão; `OUTROS`,
  de conta externa.
- **Linha de blocos**, a primeira linha não vazia acima da linha de colunas: `Nardy`, `Nick` e
  `Conjunto` sob `C6`, e sub-blocos como `Nardy > Nick` sob `OUTROS`, cada nome na coluna onde
  o bloco começa.
- **Linha de colunas**, a primeira linha com uma célula `Descricao`: repete `Descricao`,
  `Valor`, `Parcela` e `Categoria` para cada bloco. Nem todo bloco tem as quatro. Os
  sub-blocos de `OUTROS` variam entre si (um tem `Parcela`, outro não) e nenhum tem
  `Categoria`.

**Regra.** A faixa de cada bloco vai da coluna do seu nome até a coluna do próximo bloco (o
último vai até a maior largura do arquivo), e os campos que ele tem saem da linha de colunas.
**Nunca de posição fixa**, porque a planilha ganha coluna e muda de largura com o tempo.

- Linha de lançamento tem `Descricao` e `Valor` preenchidos.
- Linha `TOTAL:`, `TOTAL GERAL:`, `METADE:` ou `FATURA:` fecha um bloco e é ignorada. O texto
  decide, não a posição, porque células mescladas fazem essas linhas mudarem de coluna.
- A linha `FATURA:`, em qualquer ponto do arquivo, traz o valor total do cartão, na célula
  seguinte. Serve para conferir a soma importada dos blocos de `C6`. Sem ela, a importação
  falha.
- `Parcela` é `N/M` (a parcela atual e o total); vazia vale `1/1`.
- Cabeçalho de bloco é comparado sem acento, sem depender de caixa e tolerando espaço em volta
  do `>`.

### O bloco Outros

Significa despesa paga fora do cartão, e essas linhas viram lançamentos na conta externa. Não
é dívida entre o casal: dívidas e acertos entre Nardy e Nick estão fora de escopo (ver o
`CLAUDE.md`). Os nomes `Nardy > Nick` e `Nick > Nardy` são resquício do significado antigo, e
neles o **primeiro nome é o dono do gasto**: um lançamento sob `Nick > Nardy` é despesa de
Nick.

`DONO_DO_SUBBLOCO_OUTROS` é o mapa de cabeçalho para dono, e o script não adivinha essa
direção. Ele aceita só os cabeçalhos que a planilha usa hoje, sem especular sobre formato
futuro. Sub-bloco novo entra nele quando o dono estiver confirmado. O mapa de `C6`
(`DONO_DO_BLOCO_CARTAO`) tem os nomes `Nardy`, `Nick` e `Conjunto`.

### Categoria

Nenhum sub-bloco de `OUTROS` tem coluna `Categoria`, e linha de `C6` com a célula em branco
também não tem classificação. As duas situações caem em `Sem categoria`, criada pelo importador
se ainda não existir. É decisão do casal: não inventar classificação, mas deixar visível o que
falta reclassificar. O nome da categoria é comparado sem acento, porque o seed usa `Veículo` e
a planilha varia.

Tipos: `LinhaPlanilha`, `ItemPlanilha`, `PlanilhaInterpretada`, `ResultadoImportacao`.

### `interpretarLinha(colunas): LinhaPlanilha | null`

Interpreta as quatro células (`Descricao`, `Valor`, `Parcela`, `Categoria`) de um bloco numa
linha.

- **Regra:** Devolve `null` para linha que não é lançamento: descrição ou valor em branco, ou
  rótulo de total.

- **Lança:** `Parcela invalida: ...` quando a célula de parcela não é `N/M`. O valor passa por
  [`reaisParaCentavos`](dominio.md#moneyts).

### `dividirLinhaCsv(linha): string[]`

Divide uma linha de CSV em colunas, respeitando campo entre aspas com vírgula e aspas duplas
escapadas (`""`). Existe porque o valor vem como `"R$10,00"`, com vírgula dentro.

### `interpretarPlanilha(conteudoCsv, donoDoSubBlocoOutros?): PlanilhaInterpretada`

Lê o conteúdo inteiro do CSV colunar e devolve os itens prontos para virar lançamento, mais o
valor da linha `FATURA:` (`null` se não houver) para conferência.

- **Regra:** Função pura: nenhum I/O, nenhum banco, e por isso testável sem `TESTE_DESTRUTIVO`.
  O segundo argumento troca o mapa de donos de `OUTROS` (os testes passam o deles). Item de `C6`
  com dono `Conjunto` sai com escopo `CONJUNTO` e sem dono; os demais, `PESSOAL` com o dono do
  bloco.

- **Lança:** erro alto, e nunca descarta em silêncio, quando:
  - um bloco não tem grupo (`C6`/`OUTROS`) reconhecível à esquerda;
  - o grupo de um bloco não é nem `C6` nem `OUTROS`;
  - um bloco não tem coluna `Descricao` ou `Valor` reconhecida;
  - o nome de um bloco não está no mapa de donos do seu grupo. A mensagem diz o texto que
    apareceu, quantas linhas e que soma estão em risco de não ser importadas (linha malformada também conta como em risco),
    e para `OUTROS`
    manda completar `DONO_DO_SUBBLOCO_OUTROS`;
  - não acha a linha de colunas (`Descricao`), a linha de blocos acima dela, ou o CSV é vazio;
  - uma célula de parcela não casa com `N/M`.

### `importar(caminhoCsv, competencia, contaCartaoId, contaExternaId, donoDoSubBlocoOutros?): ResultadoImportacao`

Lê o CSV, cria um lançamento por item (`Nardy`, `Nick` e `Conjunto` na conta de cartão,
`Outros` na conta externa) e confere a soma do cartão contra a linha `FATURA:` do próprio CSV.

- **Regra:**
  - A competência da parcela 1 é `avancarCompetencia(competencia, -(parcelaAtual - 1))`
    ([`competencia.ts`](dominio.md#competenciats)). Uma linha `6/12` na aba de agosto tem a
    parcela 1 em março, e as parcelas 7 a 12 caem nos meses seguintes a agosto. É assim que o
    sistema já nasce sabendo o que está comprometido no futuro, sem redigitação.
  - O valor lido é o da parcela (`origemValor: 'POR_PARCELA'`), e a data da compra é o dia 1 da
    competência da parcela 1.
  - O total da conta externa só é impresso, para conferência manual contra o bloco `Outros`. A
    fatura nunca inclui despesa fora do cartão, então ele não entra na conferência.
  - `Sem categoria` é criada sob demanda, na primeira vez que um item precisa dela. Qualquer
    outra categoria ausente é erro fatal: só `Sem categoria` é destino que o importador tem
    autoridade para inventar.

- **Lança:** `Membro nao encontrado`, `Categoria nao encontrada`, `Lancamento recusado (motivo)`
  quando o repositório devolve `{ ok: false }`, `Nao encontrei uma linha FATURA` e
  `Divergencia no cartao` (com os dois valores) quando a soma do cartão não bate.

**Sem transação.** O repositório não aceita um cliente de transação, e mudar isso não vale a
pena por um script de uso único. Em qualquer falha (lançamento recusado, categoria ou membro
ausente, divergência na conferência), os lançamentos criados **nesta rodada** são apagados
antes do erro subir, para que "apagar tudo e refazer" não vire caçada manual. O apagamento é
real (`deleteMany`), e só dos ids que esta rodada criou.

**Só roda direto.** O `main` só dispara quando o arquivo é executado pelo `tsx`, comparando
`import.meta.url` com `process.argv[1]`. Quando o teste importa o módulo, nada roda e nenhuma
conexão com o banco é aberta.

## dados-ficticios.ts

Cria e apaga dados inventados para olhar a grade do mês com conteúdo realista. **Não são os
números reais do casal**: é tudo inventado, de propósito, para que nada financeiro de verdade
fique fora do `.env` e do banco de produção.

```
npx tsx scripts/dados-ficticios.ts criar
npx tsx scripts/dados-ficticios.ts limpar
```

- **Regra:** `criar` grava pelo repositório real, então parcelas e rateio saem do mesmo caminho
  que a aplicação usa. Os ids vão para `scripts/.dados-ficticios-ids.json`, e `limpar` apaga
  exatamente esses ids e nada mais.

  - `criar` recusa se o arquivo de ids já existe ("rode `limpar` antes") e exige ao menos dois
    membros no banco, isto é, o seed já rodou. O primeiro membro por `criadoEm` é o "A"; o
    segundo, o "B".
  - Lançamento recusado pelo repositório é impresso e pulado, sem abortar.
  - `limpar` sem o arquivo de ids **não apaga nada**: sem a lista, o script não sabe o que é
    fictício e o que é do casal.

**O que as sementes cobrem.** Compras à vista; parceladas, para ver o rótulo `x/y` e a projeção
nos meses seguintes; uma conjunta parcelada, em que o rateio tem de dividir o valor **da
parcela** e não o total; um reembolso de terceiro, que entra na fatura e sai do gasto do casal;
um lançamento na conta externa, que não entra em fatura e serve para testar o filtro dos chips;
e um estorno de valor negativo, para a fatura fechar quando houve devolução. Compra até o dia 4
cai na fatura do próprio mês, e depois disso na seguinte, pelo fechamento do cartão do seed. O
nome da categoria é casado sem acento.

**Terceiros.** O `criar` registra só os terceiros que **ele mesmo** cadastrou, isto é, nome que
ainda não existia: o que já existia não é dele para apagar. O `limpar` apaga os lançamentos
primeiro, porque eles apontam para os terceiros, e depois só os terceiros listados que nenhum
lançamento usa. O filtro conta também os da lixeira: terceiro que algum lançamento ainda usa
fica onde está. O arquivo de ids antigo, que era só a lista de lançamentos, ainda é lido, sem
terceiros.

## prisma/seed.ts

Cadastra o mínimo para o sistema abrir: os membros, as duas contas e as categorias. Rodar de
novo é seguro: tudo é `upsert` com `update: {}`, e nada existente é sobrescrito.

- **Regra:**
  - Os membros vêm de `EMAILS_AUTORIZADOS`, separados por vírgula, em minúsculas. Lista vazia
    lança `EMAILS_AUTORIZADOS vazio`. O nome sai da parte local do e-mail, com a inicial em
    maiúscula, e a cor vem de `CORES_MEMBRO` na ordem da lista.
  - O primeiro e-mail da lista absorve a sobra de centavos do rateio (`absorveSobra`). É uma
    escolha determinística para o primeiro seed; o porquê está em
    [`decisoes.md`](../decisoes.md#a-sobra-de-centavos-vai-sempre-para-o-mesmo-membro).
  - **O `update: {}` do membro nunca sobrescreve.** Se o membro já existe, a escolha de quem
    absorve a sobra, feita pelo seed ou depois à mão no banco, fica como está.
  - Contas `conta-c6` (cartão, fecha no dia 4, vence no dia 10) e `conta-externa`, com id fixo
    porque `dados-ficticios.ts` as referencia por ele e o `upsert` precisa de uma chave.
  - Categorias: as de `CATEGORIAS`, com cor.

## Configuração da raiz

### playwright.config.ts

Configuração mínima dos testes de fluxo em `e2e/`: `testDir: './e2e'` e `baseURL` em
`http://localhost:3000`. Não há `webServer` de propósito: os testes que dependem de sessão
autenticada estão marcados com `test.skip`, e subir o `next dev` (que exigiria banco
configurado) só para pular testes não compensa. Quando algum teste for habilitado com
`storageState`, adicione o `webServer` apontando para `npm run dev` e ajuste a `baseURL`.

### e2e/lancar-parcelado.spec.ts

O fluxo "lança uma compra parcelada e ela aparece nos meses seguintes". Está em `test.skip`
porque `/despesas` exige login com Google (Auth.js v5 com allowlist), e o OAuth interativo não
se completa num ambiente automatizado. Para habilitar:

1. Faça o login manualmente uma vez e salve a sessão, com
   `npx playwright codegen --save-storage=e2e/.auth/nardy.json <url>` (ou
   `context.storageState({ path: ... })` depois de logar por `page`).
2. Aponte `use.storageState`, em `playwright.config.ts` ou por projeto, para esse arquivo.
3. Troque `test.skip` por `test`.

O teste usa a competência `2026-08`, lança 5 parcelas e confere `1/5` no mês e `5/5` em
`2026-12`.

### eslint.config.mjs

O padrão do `create-next-app`: `eslint-config-next` em `core-web-vitals` e `typescript`, com
`globalIgnores` repetindo os ignorados por padrão do `eslint-config-next` (`.next/`, `out/`,
`build/` e `next-env.d.ts`), porque definir `globalIgnores` os substitui.

### next.config.ts

O `NextConfig` está vazio de propósito. Qualquer opção nova entra aqui.
