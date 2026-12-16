# Pago em lançamento de conta Externa — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development
> (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os
> passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** cada parcela de lançamento de conta Externa ganha a marca **pago**, gravada no
banco e trocada por um menu ⋯ novo na linha do Despesas; o menu substitui o lápis e a lixeira em
todas as linhas.

**Arquitetura:** coluna nova `Parcela.pago` com migration escrita à mão, que também marca como
pago o passado Externo. Uma gravação nova, `marcarPago`, com lock otimista como `marcarReembolso`.
A edição preserva a marca pelo número da parcela, como já preserva `cancelada`. A leitura da grade
devolve `pago` (ou `null` no cartão). Na tela, um menu ⋯ (primitiva nova `ui/dropdown-menu.tsx`)
com *Editar*, *Marcar como pago* e *Excluir*, e um selo só de leitura ao lado da descrição.

**Stack:** Next.js 16 App Router, React 19 (`useOptimistic`, `useTransition`), TypeScript estrito
(`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`), Prisma 6 no Postgres do Neon, Vitest,
Tailwind 4, shadcn/ui sobre `radix-ui`, lucide-react, sonner, zod.

**Desenho:** [`docs/specs/2026-12-16-pago-em-conta-externa-design.md`](../specs/2026-12-16-pago-em-conta-externa-design.md).
Leia antes de começar: este plano diz **como**, o desenho diz **o quê** e **por quê**. Leia
também a seção *Comentários* do [`CLAUDE.md`](../../CLAUDE.md) e a armadilha 23 de
[`docs/arquitetura.md`](../arquitetura.md).

## Restrições globais

- Dinheiro é `number` inteiro em centavos. Datas são `string`. Nenhum `float`, nenhum `Date` em
  regra.
- **Toda gravação de lançamento passa por lock otimista** (`WHERE versao = ?`), e a marca de pago
  também: ela incrementa a `versao` do lançamento.
- **O pago só existe em conta `EXTERNA`.** Em cartão, a gravação recusa com `NAO_E_EXTERNA`, a
  leitura devolve `null` e a tela não mostra selo nem item de menu.
- Identificadores de domínio em português sem acento; termos técnicos em inglês. **Textos de
  tela com acento**, comentários de código sem acento.
- **Comentários:** só o aviso que evita bug não óbvio, em `//` (ou `{/* */}` em JSX) de até duas
  linhas, sem JSDoc descritivo e sem histórico. O contrato e o porquê de cada export vão para
  `docs/api/`, e `scripts/docs-api.test.ts` (dentro do `npm test`) **falha** se um export de
  `src/domain/` ou `src/server/` não aparecer entre crases em algum arquivo de `docs/api/`. Toda
  tarefa que cria ou muda export escreve a entrada dele na mesma tarefa.
- `exactOptionalPropertyTypes` está ligado: prop opcional que pode receber `undefined` se
  declara `campo?: T | undefined`.
- **A `DATABASE_URL` do `.env` é a de produção.** Nunca rode `npm run dev`, `prisma migrate dev`,
  `prisma migrate deploy` nem `prisma db push`. A migration é **escrita à mão** (a Tarefa 1 traz o
  SQL). Depois de mudar o `schema.prisma`, rode `npx prisma generate` (só gera o cliente, não
  toca banco).
- Testes de banco **só** por `npm run test:banco`, que aplica as migrations no banco de teste e
  roda a suíte. **Nunca** ligue `TESTE_DESTRUTIVO=1` à mão. Se ele recusar com "Banco tem N
  lançamento(s)", pare e avise: não limpe a branch por conta própria.
- Antes deste plano: `npm test` dá `Tests  332 passed | 126 skipped (458)` e `npm run test:banco`
  dá `Tests  458 passed (458)`. A Tarefa 1 acrescenta 7 testes de banco e a Tarefa 2, 6; as
  outras, nenhum. Ao fim: `332 passed | 139 skipped (471)` e `471 passed (471)`.
- `npm test` imprime um aviso do Vite sobre `vitest.config.ts` que é anterior a este plano; não
  é seu.
- **Nenhum nome real de pessoa** em código, teste, comentário ou documento: o repositório é
  público. Nos exemplos, Nardy, Nick, Fulana, Beltrana; valores inventados.
- Commits em português, no imperativo, explicando o porquê, terminando com
  `Co-Authored-By: <o seu modelo> <noreply@anthropic.com>`. Na branch `pago-em-conta-externa` os
  commits por tarefa estão liberados; **merge na `main`, `migrate deploy` em produção e push só com
  a palavra do usuário.** Não commite a pasta `linkedin/`.
- `git` só pela ferramenta Bash (não está no PATH do PowerShell nesta máquina). Python não está
  instalado; para script, use Node.
- Verificação de tipos: `npx tsc --noEmit` (o Vitest não confere tipo). Lint: `npm run lint`.
- O Despesas exige login com Google, que os agentes não fazem: a conferência na tela é do usuário,
  pelo Passo 20 do roteiro. Não tente abrir a tela logada.

## Antes da Tarefa 1

A spec e este plano estão na `main` sem commit, por escolha do usuário. Crie a branch a partir
da `main`; os dois arquivos vão junto e entram no commit da Tarefa 5.

```bash
git switch main
git switch -c pago-em-conta-externa
```

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `prisma/schema.prisma` | modificar | `Parcela.pago` |
| `prisma/migrations/20261216120000_pago_da_parcela/migration.sql` | criar | A coluna, e o passado Externo marcado |
| `src/server/repositorios/lancamento.ts` | modificar | `marcarPago`; a marca preservada na edição |
| `src/server/actions/lancamento.ts` | modificar | `acaoMarcarPago` |
| `src/server/repositorios/resumo.ts` | modificar | `LinhaGrade.pago` na leitura da grade |
| `src/server/repositorios/pago.test.ts` | criar | Os 13 testes de banco do pago |
| `src/components/ui/dropdown-menu.tsx` | criar | A primitiva do menu, no padrão shadcn |
| `src/components/despesas/secao-pessoa.tsx` | modificar | O menu ⋯ na linha; o selo e a troca do pago |
| `src/components/despesas/dialogo-exclusao.tsx` | modificar | O diálogo aberto pelo menu, sem botão próprio |
| `docs/api/servidor.md`, `docs/api/componentes.md` | modificar | O contrato, na tarefa que muda o código |
| `docs/…`, `CLAUDE.md`, `README.md` | modificar | Regras, decisões, arquitetura, roteiro, estado, contagens |

---

### Tarefa 1: A coluna, a migration e marcar

**Arquivos:**
- Modificar: `prisma/schema.prisma` (modelo `Parcela`)
- Criar: `prisma/migrations/20261216120000_pago_da_parcela/migration.sql`
- Modificar: `src/server/repositorios/lancamento.ts` (depois de `marcarReembolso`)
- Modificar: `src/server/actions/lancamento.ts` (depois de `acaoMarcarReembolso`)
- Criar: `src/server/repositorios/pago.test.ts`
- Modificar: `docs/api/servidor.md`

**Interfaces:**
- Consome: `conflito(db, id)` e `prisma`, já em `lancamento.ts`; `criarRecorrente` e
  `lancarRecorrentes` de `./recorrente` (só no teste).
- Produz: `marcarPago(id: string, versao: number, numero: number, pago: boolean): Promise<ResultadoPago>`,
  com `ResultadoPago = { ok: true; versao: number } | { ok: false; motivo: 'CONFLITO'; atual: unknown } | { ok: false; motivo: 'NAO_E_EXTERNA' }`
  (tipo não exportado, como `ResultadoMarca`); `acaoMarcarPago(dados: unknown)`, com `dados`
  `{ id, versao, numero, pago }`; a coluna `Parcela.pago: boolean`.

- [ ] **Passo 1: A coluna no schema**

Em `prisma/schema.prisma`, no modelo `Parcela`, logo depois de `reembolsoRecebido`:

```prisma
  reembolsoRecebido Boolean @default(false)
  // So vale em conta EXTERNA: a leitura devolve null no cartao, nunca este false.
  pago              Boolean @default(false)
```

- [ ] **Passo 2: A migration, à mão**

Crie `prisma/migrations/20261216120000_pago_da_parcela/migration.sql`:

```sql
-- Bloco C: a marca de pago, por parcela, so em conta EXTERNA.
-- O passado Externo nasce pago; dezembro de 2026 em diante, a pagar.
ALTER TABLE "Parcela" ADD COLUMN "pago" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Parcela" p
SET "pago" = true
FROM "Lancamento" l
JOIN "Conta" c ON c."id" = l."contaId"
WHERE p."lancamentoId" = l."id"
  AND c."tipo" = 'EXTERNA'
  AND p."competencia" < '2026-12';
```

Não filtre `deletadoEm` nem `cancelada`: a spec quer o que está na lixeira marcado também.

Run: `npx prisma generate` — Expected: `Generated Prisma Client`.

- [ ] **Passo 3: O arquivo de teste, com os testes que falham**

Crie `src/server/repositorios/pago.test.ts`:

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import {
  criarLancamento,
  excluirLancamento,
  marcarPago,
  type EntradaLancamento,
} from './lancamento';
import { criarRecorrente, lancarRecorrentes } from './recorrente';

// Apaga dado do banco apontado: so roda pelo npm run test:banco, nunca com TESTE_DESTRUTIVO=1 a mao.
const podeDestruir = process.env.TESTE_DESTRUTIVO === '1';

describe.skipIf(!podeDestruir)('pago em conta externa', () => {
  let categoriaId: string;
  let membroA: string;
  let bancoLiberado = false;

  async function exigirBancoLivre(): Promise<void> {
    const existentes = await prisma.lancamento.count();
    if (existentes > 0) {
      throw new Error(
        `Banco tem ${existentes} lancamento(s) — recuso rodar TESTE_DESTRUTIVO aqui. ` +
          'Aponte DATABASE_URL para um banco vazio.',
      );
    }
    bancoLiberado = true;
  }

  async function limpar(): Promise<void> {
    if (!bancoLiberado) {
      throw new Error('limpar() chamada sem exigirBancoLivre() ter passado — nao apago nada.');
    }
    await prisma.parteRecebida.deleteMany();
    await prisma.parteDoLancamento.deleteMany();
    await prisma.parcela.deleteMany();
    await prisma.rateio.deleteMany();
    await prisma.lancamento.deleteMany();
    await prisma.recorrente.deleteMany();
    await prisma.terceiro.deleteMany();
    await prisma.fatura.deleteMany();
  }

  beforeAll(async () => {
    await exigirBancoLivre();
    categoriaId = (await prisma.categoria.findFirstOrThrow()).id;
    const [a] = await prisma.membro.findMany({ where: { ativo: true }, orderBy: { criadoEm: 'asc' } });
    if (!a) throw new Error('Preciso de um membro ativo para estes testes.');
    membroA = a.id;
  });

  beforeEach(async () => {
    await limpar();
  });

  afterAll(async () => {
    await limpar();
  });

  const entrada = (): EntradaLancamento => ({
    descricao: 'conta de luz',
    valorCentavos: 18000,
    origemValor: 'POR_PARCELA',
    dataCompra: '2026-08-10',
    numeroParcelas: 1,
    escopo: 'PESSOAL',
    contaId: 'conta-externa',
    categoriaId,
    membroId: membroA,
  });

  async function criarOk(dados: EntradaLancamento = entrada()): Promise<string> {
    const resultado = await criarLancamento(dados);
    if (!resultado.ok) throw new Error(`criarLancamento recusado: ${resultado.motivo}`);
    return resultado.id;
  }

  async function pagosDe(lancamentoId: string): Promise<boolean[]> {
    const parcelas = await prisma.parcela.findMany({
      where: { lancamentoId },
      orderBy: { numero: 'asc' },
      select: { pago: true },
    });
    return parcelas.map((p) => p.pago);
  }

  async function versaoDe(id: string): Promise<number> {
    return (await prisma.lancamento.findUniqueOrThrow({ where: { id } })).versao;
  }

  it('marca e desmarca a parcela, e a versao sobe', async () => {
    const id = await criarOk();

    expect(await marcarPago(id, 1, 1, true)).toEqual({ ok: true, versao: 2 });
    expect(await pagosDe(id)).toEqual([true]);

    expect(await marcarPago(id, 2, 1, false)).toEqual({ ok: true, versao: 3 });
    expect(await pagosDe(id)).toEqual([false]);
  });

  it('num parcelado, marca so a parcela do numero', async () => {
    const id = await criarOk({ ...entrada(), numeroParcelas: 3 });

    await marcarPago(id, 1, 2, true);

    expect(await pagosDe(id)).toEqual([false, true, false]);
  });

  it('recusa lancamento de cartao sem mudar nada', async () => {
    const id = await criarOk({ ...entrada(), contaId: 'conta-c6' });

    expect(await marcarPago(id, 1, 1, true)).toEqual({ ok: false, motivo: 'NAO_E_EXTERNA' });
    expect(await versaoDe(id)).toBe(1);
    expect(await pagosDe(id)).toEqual([false]);
  });

  it('versao velha e conflito, e a marca fica', async () => {
    const id = await criarOk();
    await marcarPago(id, 1, 1, true);

    const resultado = await marcarPago(id, 1, 1, false);

    expect(!resultado.ok && resultado.motivo).toBe('CONFLITO');
    expect(await pagosDe(id)).toEqual([true]);
  });

  it('lancamento na lixeira e conflito', async () => {
    const id = await criarOk();
    expect((await excluirLancamento(id, 1)).ok).toBe(true);

    const resultado = await marcarPago(id, await versaoDe(id), 1, true);

    expect(!resultado.ok && resultado.motivo).toBe('CONFLITO');
    expect(await pagosDe(id)).toEqual([false]);
  });

  it('parcela que nao existe lanca, e a versao nao se gasta', async () => {
    const id = await criarOk();

    await expect(marcarPago(id, 1, 9, true)).rejects.toThrow('nao tem parcela 9');
    expect(await versaoDe(id)).toBe(1);
  });

  it('nasce a pagar, pelo formulario e pela recorrente', async () => {
    const avulso = await criarOk({ ...entrada(), numeroParcelas: 2 });
    expect(await pagosDe(avulso)).toEqual([false, false]);

    await criarRecorrente({
      descricao: 'internet',
      valorCentavos: 12000,
      escopo: 'PESSOAL',
      membroId: membroA,
      contaId: 'conta-externa',
      categoriaId,
      diaDoMes: 5,
      competenciaInicio: '2026-08',
    });
    expect((await lancarRecorrentes('2026-08')).lancadas).toBe(1);
    const gerado = await prisma.lancamento.findFirstOrThrow({ where: { recorrenteId: { not: null } } });
    expect(await pagosDe(gerado.id)).toEqual([false]);
  });
});
```

- [ ] **Passo 4: Rodar e ver falhar**

Run: `npx tsc --noEmit`
Expected: FAIL — `marcarPago` não é exportado por `./lancamento`.

- [ ] **Passo 5: `marcarPago` no repositório**

Em `src/server/repositorios/lancamento.ts`, logo depois da função `marcarReembolso` (antes de
`restaurarLancamento`):

```ts
type ResultadoPago =
  | { ok: true; versao: number }
  | { ok: false; motivo: 'CONFLITO'; atual: unknown }
  | { ok: false; motivo: 'NAO_E_EXTERNA' };

export async function marcarPago(
  id: string,
  versao: number,
  numero: number,
  pago: boolean,
): Promise<ResultadoPago> {
  return prisma.$transaction(async (tx): Promise<ResultadoPago> => {
    const atual = await tx.lancamento.findUnique({
      where: { id },
      select: { conta: { select: { tipo: true } } },
    });
    if (atual && atual.conta.tipo !== 'EXTERNA') {
      return { ok: false, motivo: 'NAO_E_EXTERNA' };
    }

    const alteradas = await tx.lancamento.updateMany({
      where: { id, versao, deletadoEm: null },
      data: { versao: { increment: 1 } },
    });
    if (alteradas.count === 0) return conflito(tx, id);

    const marcadas = await tx.parcela.updateMany({
      where: { lancamentoId: id, numero },
      data: { pago },
    });
    if (marcadas.count === 0) {
      throw new Error(`Lancamento ${id} nao tem parcela ${numero}`);
    }
    return { ok: true, versao: versao + 1 };
  });
}
```

Trocar a conta exige editar, e editar sobe a `versao`: por isso o `updateMany` com a versão lida
basta, sem filtrar o tipo da conta de novo. O `throw` dentro da transação desfaz o incremento.
Não consulte trava: a trava é da fatura, e conta Externa não tem fatura.

- [ ] **Passo 6: `acaoMarcarPago` na action**

Em `src/server/actions/lancamento.ts`:

1. No import de `'../repositorios/lancamento'`, acrescente `marcarPago` (em ordem alfabética, logo
   depois de `excluirLancamento`).
2. Logo depois da função `acaoMarcarReembolso`:

```ts
const esquemaPago = z.object({
  id: z.string().min(1),
  versao: z.number().int().min(1),
  numero: z.number().int().min(1),
  pago: z.boolean(),
});

export async function acaoMarcarPago(dados: unknown) {
  await exigirSessao();
  const { id, versao, numero, pago } = esquemaPago.parse(dados);
  const resultado = await marcarPago(id, versao, numero, pago);
  if (resultado.ok) revalidatePath('/despesas');
  return resultado;
}
```

- [ ] **Passo 7: Rodar e ver passar**

Run: `npx tsc --noEmit` — Expected: sem erro.
Run: `npm run test:banco` — Expected: `Tests  465 passed (465)` (458 + 7). Ele aplica a
migration no banco de teste antes. Se recusar com "Banco tem N lançamento(s)", pare e avise.

- [ ] **Passo 8: O contrato em `docs/api/servidor.md`**

Leia as entradas vizinhas antes e siga o tom delas.

1. Na entrada `### \`Parcela\``, logo depois da frase sobre `reembolsoRecebido` (a que termina em
   `[regras de negócio](../regras-de-negocio.md#6-reembolso-de-terceiro)).`), acrescente:

```markdown
`pago` só tem sentido em conta Externa: a parcela daquele mês já foi paga. Nasce `false`, inclusive
pela recorrente, e não muda valor nenhum. Em cartão fica `false` e não é lido: quem se paga é a
fatura. A migration que a criou marcou como pagas as parcelas Externas anteriores a `2026-12`
([design](../specs/2026-12-16-pago-em-conta-externa-design.md)).
```

2. Logo depois da entrada inteira de `marcarReembolso` (antes de `### \`restaurarLancamento`):

```markdown
### `marcarPago(id, versao, numero, pago): Promise<ResultadoPago>`

`ResultadoPago` é `{ ok: true, versao }`, a recusa de conflito, ou `{ ok: false, motivo: 'NAO_E_EXTERNA' }`.

Liga ou desliga a marca de pago numa parcela de lançamento de conta Externa.

- **Regra:** por parcela, como o recebido: num boleto parcelado, pagar outubro não marca novembro.
  Numa compra dividida a marca é da parcela, e vale para todas as partes dela. **Não altera valor
  nenhum**, e não consulta trava: a trava é da fatura, e conta Externa não tem fatura.
- **Retorno:** no sucesso, `versao` é a versão nova do lançamento (a recebida mais 1).
- **Por quê:** o lock é o do lançamento, como em toda gravação dele, e lock e marca vão na mesma
  transação. Ver [o pago é da parcela](../decisoes.md#o-pago-é-da-parcela-e-só-em-conta-externa).
- **Recusa:** `NAO_E_EXTERNA`, para lançamento de cartão, sem mudar nada; `CONFLITO`, com `atual`,
  para versão velha ou lançamento na lixeira.
- **Lança:** `Lancamento <id> nao tem parcela <n>`, que é defeito da tela, e o `throw` desfaz o
  incremento da versão junto.
```

3. Logo depois da entrada inteira de `acaoMarcarReembolso` (antes de `### \`acaoRestaurarLancamento`):

```markdown
### `acaoMarcarPago(dados): Promise<ResultadoPago>`

Marca a parcela de um lançamento Externo como paga (ou desfaz) por
[`marcarPago`](#marcarpagoid-versao-numero-pago-promiseresultadopago).

- **Regra:** `dados` é `{ id, versao, numero, pago }`, com `numero` da parcela. Só revalida, e só
  quando grava, `/despesas`, onde o selo aparece.
- **Devolve à tela:** `ok` (com a `versao` nova), `CONFLITO` ou `NAO_E_EXTERNA`.
```

O link para `decisoes.md` aponta para a entrada que a Tarefa 5 cria; até lá ele não resolve, e
isso é esperado.

- [ ] **Passo 9: Lint e suíte sem banco**

Run: `npm run lint` — Expected: sem erro.
Run: `npm test` — Expected: `Tests  332 passed | 133 skipped (465)`.

- [ ] **Passo 10: Commit**

```bash
git add prisma/schema.prisma prisma/migrations/20261216120000_pago_da_parcela src/server/repositorios/lancamento.ts src/server/actions/lancamento.ts src/server/repositorios/pago.test.ts docs/api/servidor.md
git commit -m "Marca como paga a parcela de conta Externa

O casal precisava saber, os dois, o que da conta Externa ja foi pago
no mes; o conferido fica no navegador de quem clicou. A migration ja
nasce com o passado pago, para os meses antigos nao virarem pendencia.

Co-Authored-By: <o seu modelo> <noreply@anthropic.com>"
```

---

### Tarefa 2: A marca na edição e na leitura da grade

**Arquivos:**
- Modificar: `src/server/repositorios/lancamento.ts` (`Marcas`, `SEM_MARCAS`, `marcasDe`,
  `gravarParcelas`, `editarLancamento`)
- Modificar: `src/server/repositorios/resumo.ts` (`LinhaGrade`, `carregarLinhasDaGrade`)
- Modificar: `src/server/repositorios/pago.test.ts`
- Modificar: `docs/api/servidor.md`

**Interfaces:**
- Consome: `marcarPago` (Tarefa 1); a coluna `Parcela.pago`.
- Produz: `LinhaGrade.pago: boolean | null` — `null` em linha de conta de cartão. As Tarefas 3 e
  4 leem esse campo.

- [ ] **Passo 1: Os testes que falham**

Em `src/server/repositorios/pago.test.ts`:

1. Imports: acrescente `editarLancamento` ao import de `./lancamento` (em ordem alfabética), e uma
   linha nova: `import { carregarLinhasDaGrade } from './resumo';`
2. Ao lado de `let membroA: string;`, declare `let membroB: string;`, e troque o `beforeAll` pelo
   que pega os dois membros:

```ts
  beforeAll(async () => {
    await exigirBancoLivre();
    categoriaId = (await prisma.categoria.findFirstOrThrow()).id;
    const [a, b] = await prisma.membro.findMany({ where: { ativo: true }, orderBy: { criadoEm: 'asc' } });
    if (!a || !b) throw new Error('Preciso de dois membros ativos para estes testes.');
    membroA = a.id;
    membroB = b.id;
  });
```

3. No fim do `describe`, depois do último `it`, os seis testes:

```ts
  it('editar a descricao preserva o pago de cada parcela', async () => {
    const id = await criarOk({ ...entrada(), numeroParcelas: 3 });
    await marcarPago(id, 1, 1, true);
    await marcarPago(id, 2, 3, true);

    const editado = await editarLancamento(id, 3, { ...entrada(), numeroParcelas: 3, descricao: 'luz' });

    expect(editado.ok).toBe(true);
    expect(await pagosDe(id)).toEqual([true, false, true]);
  });

  it('editar esta e as seguintes preserva o pago dos dois pedacos', async () => {
    const id = await criarOk({ ...entrada(), numeroParcelas: 3 });
    await marcarPago(id, 1, 1, true);
    await marcarPago(id, 2, 3, true);

    const editado = await editarLancamento(
      id,
      3,
      { ...entrada(), numeroParcelas: 3, descricao: 'luz' },
      'ESTA_E_SEGUINTES',
      2,
    );

    expect(editado.ok).toBe(true);
    const parcelas = await prisma.parcela.findMany({
      orderBy: { numero: 'asc' },
      select: { numero: true, pago: true, lancamentoId: true },
    });
    expect(parcelas.map((p) => [p.numero, p.pago])).toEqual([
      [1, true],
      [2, false],
      [3, true],
    ]);
    expect(parcelas[0]?.lancamentoId).toBe(id);
    expect(parcelas[2]?.lancamentoId).not.toBe(id);
  });

  it('trocar a conta para cartao apaga o pago', async () => {
    const id = await criarOk({ ...entrada(), numeroParcelas: 2 });
    await marcarPago(id, 1, 1, true);

    const editado = await editarLancamento(id, 2, { ...entrada(), numeroParcelas: 2, contaId: 'conta-c6' });

    expect(editado.ok).toBe(true);
    expect(await pagosDe(id)).toEqual([false, false]);
  });

  it('de cartao para Externa, nasce a pagar', async () => {
    const id = await criarOk({ ...entrada(), contaId: 'conta-c6' });

    const editado = await editarLancamento(id, 1, entrada());

    expect(editado.ok).toBe(true);
    expect(await pagosDe(id)).toEqual([false]);
  });

  it('compra dividida: uma marca so, e a grade a mostra em todas as partes', async () => {
    const id = await criarOk({
      ...entrada(),
      valorCentavos: 30000,
      partes: [
        { destino: 'MEMBRO', membroId: membroA, valorCentavos: 21000 },
        { destino: 'MEMBRO', membroId: membroB, valorCentavos: 9000 },
      ],
    });

    expect(await marcarPago(id, 1, 1, true)).toEqual({ ok: true, versao: 2 });

    const linhas = (await carregarLinhasDaGrade('2026-08')).filter((l) => l.lancamentoId === id);
    expect(linhas).toHaveLength(2);
    expect(linhas.map((l) => l.pago)).toEqual([true, true]);
  });

  it('a grade traz o pago na Externa e null no cartao', async () => {
    const externa = await criarOk();
    const cartao = await criarOk({ ...entrada(), descricao: 'mercado', contaId: 'conta-c6' });
    await marcarPago(externa, 1, 1, true);

    const daExterna = (await carregarLinhasDaGrade('2026-08')).find((l) => l.lancamentoId === externa);
    expect(daExterna?.pago).toBe(true);

    const { competencia } = await prisma.parcela.findFirstOrThrow({ where: { lancamentoId: cartao } });
    const doCartao = (await carregarLinhasDaGrade(competencia)).find((l) => l.lancamentoId === cartao);
    expect(doCartao?.pago).toBeNull();
  });
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx tsc --noEmit`
Expected: FAIL — `Property 'pago' does not exist on type 'LinhaGrade'`.

- [ ] **Passo 3: A marca preservada na edição**

Em `src/server/repositorios/lancamento.ts`:

1. No tipo `Marcas`, depois de `recebidos: ReadonlySet<number>;`:

```ts
  pagos: ReadonlySet<number>;
```

2. `SEM_MARCAS` passa a ser:

```ts
const SEM_MARCAS: Marcas = {
  cancelados: new Set(),
  recebidos: new Set(),
  pagos: new Set(),
  recebidosPorTerceiro: new Map(),
};
```

3. `marcasDe` ganha o terceiro parâmetro e o campo novo. A assinatura vira
   `function marcasDe(original: Original, saem: Original['parcelas'], contaExterna: boolean): Marcas {`,
   e no objeto devolvido, depois de `recebidos,`:

```ts
    pagos: contaExterna ? new Set(saem.filter((l) => l.pago).map((l) => l.numero)) : new Set(),
```

4. Em `gravarParcelas`, no objeto de cada parcela, depois de `cancelada: marcas.cancelados.has(p.numero),`:

```ts
      pago: marcas.pagos.has(p.numero),
```

5. Em `editarLancamento`, troque a linha `const marcas = marcasDe(original, saem);` por:

```ts
    const contaNova = await tx.conta.findUnique({ where: { id: efetiva.contaId }, select: { tipo: true } });
    const marcas = marcasDe(original, saem, contaNova?.tipo === 'EXTERNA');
```

`separar` não muda: ele move as parcelas do pedaço que não foi editado (troca o `lancamentoId`),
e a coluna vai junto. `criarLancamento` continua com `SEM_MARCAS`: tudo nasce *a pagar*.

- [ ] **Passo 4: O pago na leitura da grade**

Em `src/server/repositorios/resumo.ts`:

1. No tipo `LinhaGrade`, logo depois de `contaNome: string;`:

```ts
  pago: boolean | null;
```

2. Em `carregarLinhasDaGrade`, no `include` do lançamento, troque
   `conta: { select: { nome: true } },` por `conta: { select: { nome: true, tipo: true } },`.
3. No objeto `base`, logo depois de `contaNome: l.conta.nome,`:

```ts
      pago: l.conta.tipo === 'EXTERNA' ? p.pago : null,
```

- [ ] **Passo 5: Rodar e ver passar**

Run: `npx tsc --noEmit` — Expected: sem erro.
Run: `npm run test:banco` — Expected: `Tests  471 passed (471)`.

- [ ] **Passo 6: O contrato em `docs/api/servidor.md`**

1. Na entrada `### \`editarLancamento(…)\``, a frase que começa com *As marcas de cada parcela
   (`cancelada` e `reembolsoRecebido`) são preservadas pelo…* passa a citar as três:
   *(`cancelada`, `reembolsoRecebido` e `pago`)*. E, logo depois do item que contém essa frase, um
   item novo:

```markdown
- **Regra, do pago:** só segue quando a conta **nova** é Externa. Trocar para cartão apaga o pago
  das parcelas regeradas; de cartão para Externa, elas nascem *a pagar*. O pedaço que `separar`
  leva sem editar mantém a marca, porque leva as próprias parcelas.
```

2. Na entrada `### \`LinhaGrade\``, um item novo no fim da lista:

```markdown
- `pago` é a marca de pago da parcela, só em conta Externa; `null` em conta de cartão, onde não
  existe. Numa compra dividida, todas as partes da mesma parcela trazem a mesma.
```

- [ ] **Passo 7: Lint e suíte sem banco**

Run: `npm run lint` — Expected: sem erro.
Run: `npm test` — Expected: `Tests  332 passed | 139 skipped (471)`.

- [ ] **Passo 8: Commit**

```bash
git add src/server/repositorios/lancamento.ts src/server/repositorios/resumo.ts src/server/repositorios/pago.test.ts docs/api/servidor.md
git commit -m "Preserva o pago ao editar, e o leva para a grade

Corrigir a descricao de uma conta paga nao pode faze-la voltar a ser
pendencia, e trocar para cartao nao pode deixar uma marca que o cartao
nao tem.

Co-Authored-By: <o seu modelo> <noreply@anthropic.com>"
```

---

### Tarefa 3: O menu ⋯ no lugar do lápis e da lixeira

Esta tarefa não tem teste automatizado: é tela, e a conferência é do usuário no Passo 20. O que
segura o comportamento está nos avisos de cada passo.

**Arquivos:**
- Criar: `src/components/ui/dropdown-menu.tsx`
- Modificar: `src/components/despesas/secao-pessoa.tsx` (`AcoesLinha`)
- Modificar: `src/components/despesas/dialogo-exclusao.tsx`
- Modificar: `docs/api/componentes.md`

**Interfaces:**
- Consome: `idBotaoEditar(chaveDaLinha)` de `./painel-lancamento` (o painel devolve o foco a esse
  id ao fechar); `descricaoDaLinha(linha)` de `./descricao-da-linha`.
- Produz: `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem` (com
  `variant?: 'default' | 'destructive'`) e `DropdownMenuSeparator`, de `@/components/ui/dropdown-menu`;
  `DialogoExclusao` com as props `linha`, `competencia`, `travadas`, `aberto: boolean`,
  `onMudarAberto: (aberto: boolean) => void` e `idDoFocoAoFechar: string`, sem gatilho próprio. A
  Tarefa 4 acrescenta um item ao menu de `AcoesLinha`.

- [ ] **Passo 1: A primitiva do menu**

Crie `src/components/ui/dropdown-menu.tsx`, no estilo dos outros arquivos de `ui/` (aspas duplas,
sem ponto e vírgula, `cn` de `"cn"`, `radix-ui` já instalado — **não rode `npx shadcn add`**, que
baixaria da rede):

```tsx
"use client"

import * as React from "react"
import { cn } from "cn"
import { DropdownMenu as DropdownMenuPrimitive } from "radix-ui"

function DropdownMenu({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Root>) {
  return <DropdownMenuPrimitive.Root data-slot="dropdown-menu" {...props} />
}

function DropdownMenuTrigger({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Trigger>) {
  return (
    <DropdownMenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />
  )
}

function DropdownMenuContent({
  className,
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Content>) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        data-slot="dropdown-menu-content"
        sideOffset={sideOffset}
        className={cn(
          "z-50 min-w-44 origin-(--radix-dropdown-menu-content-transform-origin) overflow-hidden rounded-caixa bg-superficie p-1 text-tinta shadow-flutuante ring-1 ring-tinta/10 duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  )
}

function DropdownMenuItem({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Item> & {
  variant?: "default" | "destructive"
}) {
  return (
    <DropdownMenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-variant={variant}
      className={cn(
        "relative flex cursor-default items-center gap-2 rounded-campo px-2 py-1.5 text-sm outline-hidden select-none focus:bg-realce focus:text-tinta data-disabled:pointer-events-none data-disabled:opacity-50 data-[variant=destructive]:text-negativo data-[variant=destructive]:focus:bg-negativo-fundo data-[variant=destructive]:focus:text-negativo [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  )
}

function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
  return (
    <DropdownMenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn("-mx-1 my-1 h-px bg-borda", className)}
      {...props}
    />
  )
}

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
}
```

Só os tokens da casa, nenhuma cor literal (armadilha 11 de `docs/arquitetura.md`): as classes são
as do `select.tsx` (conteúdo, item e separador) e as do `badge.tsx` destrutivo.

- [ ] **Passo 2: O diálogo de exclusão aberto pelo menu**

Em `src/components/despesas/dialogo-exclusao.tsx`, o diálogo deixa de ter o próprio botão de
lixeira e de guardar se está aberto: o `aberto` vem de `AcoesLinha`, que o abre pelo item
*Excluir* do menu.

1. `Props` ganha três campos:

```ts
type Props = {
  linha: LinhaGrade;
  competencia: string;
  travadas: readonly FaturaTravada[];
  aberto: boolean;
  onMudarAberto: (aberto: boolean) => void;
  idDoFocoAoFechar: string;
};
```

2. A assinatura passa a ser
   `export function DialogoExclusao({ linha, competencia, travadas, aberto, onMudarAberto, idDoFocoAoFechar }: Props) {`,
   e sai a linha `const [aberto, setAberto] = useState(false);`.

3. `aoMudarAberto` inteiro passa a ser:

```ts
  function aoMudarAberto(novoAberto: boolean) {
    if (!novoAberto && pendente) return;
    onMudarAberto(novoAberto);
  }
```

   Sai o recomeço do alcance ao abrir, e o do erro ao fechar, com o comentário deles: quem abre
   agora é o menu, e o `onOpenChange` do radix só é chamado para fechar. `AcoesLinha` remonta o
   diálogo a cada abertura (passo 3), e o alcance e o erro recomeçam com a montagem.

4. Em `excluir`, a linha `setAberto(false);` passa a ser `onMudarAberto(false);`.

5. No JSX, sai o bloco inteiro do `<AlertDialogTrigger asChild>…</AlertDialogTrigger>`, e o
   `AlertDialogContent` ganha o `onCloseAutoFocus`:

```tsx
    <AlertDialog open={aberto} onOpenChange={aoMudarAberto}>
      <AlertDialogContent
        onEscapeKeyDown={(evento) => {
          if (pendente) evento.preventDefault();
        }}
        onCloseAutoFocus={(evento) => {
          // Sem gatilho proprio, o radix deixaria o foco no body ao fechar.
          evento.preventDefault();
          document.getElementById(idDoFocoAoFechar)?.focus();
        }}
      >
```

   Daí para baixo o JSX continua **igual ao de hoje** (o `AlertDialogHeader`, o aviso de trava ou
   o `ControleAlcance`, o erro e o `AlertDialogFooter`).

6. Saem os imports que deixaram de ser usados: `AlertDialogTrigger`, `Button` e `Trash2`. O
   `useState` e o `useTransition` continuam.

- [ ] **Passo 3: O menu em `AcoesLinha`**

Em `src/components/despesas/secao-pessoa.tsx`:

1. Imports: `useState` entra no import de `'react'` (que já traz `useEffect` e `useRef`); o import
   de `lucide-react` passa a ser `import { ChevronDown, Ellipsis, Pencil, Trash2 } from 'lucide-react';`;
   e uma linha nova:

```ts
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
```

2. `AcoesLinha` inteiro passa a ser:

```tsx
function AcoesLinha({ linha, competencia, travadas, onEditar }: AcoesLinhaProps) {
  const [menuAberto, setMenuAberto] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  // A key nova a cada abertura remonta o dialogo: o alcance recomeca com as travadas de agora.
  const [aberturas, setAberturas] = useState(0);
  // Editar e Excluir levam o foco ao painel e ao dialogo: sem isto, o menu o puxa de volta ao gatilho.
  const levaFoco = useRef(false);
  const idGatilho = idBotaoEditar(linha.chaveDaLinha);

  return (
    // opacity-0, e nao hidden: hidden tiraria o botao do foco; o focus-within o revela no Tab.
    <div
      className={`flex items-center justify-end transition-opacity group-hover:opacity-100 focus-within:opacity-100 ${menuAberto ? 'opacity-100' : 'opacity-0'}`}
    >
      {/* modal={false}: o menu modal deixa o body sem clique quando o dialogo abre por cima dele. */}
      <DropdownMenu modal={false} open={menuAberto} onOpenChange={setMenuAberto}>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" id={idGatilho}>
            <Ellipsis aria-hidden="true" />
            <span className="sr-only">Ações de {descricaoDaLinha(linha)}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          onCloseAutoFocus={(evento) => {
            if (!levaFoco.current) return;
            levaFoco.current = false;
            evento.preventDefault();
          }}
        >
          <DropdownMenuItem
            onSelect={() => {
              levaFoco.current = true;
              onEditar();
            }}
          >
            <Pencil aria-hidden="true" />
            Editar
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              levaFoco.current = true;
              setAberturas((n) => n + 1);
              setExcluindo(true);
            }}
          >
            <Trash2 aria-hidden="true" />
            Excluir
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DialogoExclusao
        key={aberturas}
        linha={linha}
        competencia={competencia}
        travadas={travadas}
        aberto={excluindo}
        onMudarAberto={setExcluindo}
        idDoFocoAoFechar={idGatilho}
      />
    </div>
  );
}
```

O diálogo fica montado também fechado, como hoje, para a animação de saída rodar: desmontá-lo ao
fechar o faria sumir de uma vez. A `key` muda só ao abrir, então fechar não remonta.

O id `idBotaoEditar(...)` passa do lápis para o ⋯: o painel de edição já devolve o foco a esse id
ao fechar (`painel-lancamento.tsx`), e agora ele cai no ⋯. Não mude o painel.

- [ ] **Passo 4: Tipos, lint e suíte**

Run: `npx tsc --noEmit` — Expected: sem erro.
Run: `npm run lint` — Expected: sem erro.
Run: `npm test` — Expected: `Tests  332 passed | 139 skipped (471)`.
Run: `npm run build` — Expected: termina sem erro (é `prisma generate && next build`, não toca
banco).

- [ ] **Passo 5: O contrato em `docs/api/componentes.md`**

Leia as seções antes de editar e siga o tom delas.

1. Na seção `## despesas/secao-pessoa.tsx`, um parágrafo novo no fim:

```markdown
**O menu ⋯ de cada linha** (`AcoesLinha`) junta *Editar* e *Excluir*, que eram dois ícones
soltos, e é onde se troca o pago (abaixo). Aparece como eles: ao passar o mouse ou ao chegar pelo
teclado, e fica visível enquanto aberto. O gatilho tem o id `idBotaoEditar(chaveDaLinha)`, para o
painel devolver o foco a ele ao fechar. É `modal={false}`: o menu modal deixa o `body` sem clique
quando o diálogo de exclusão abre por cima. *Editar* e *Excluir* impedem o menu de devolver o foco
ao gatilho ao fechar, porque o painel e o diálogo o levam.
```

2. Na seção `## despesas/dialogo-exclusao.tsx`:
   - a frase *"Recebe `linha`, `competencia` e `travadas`. O gatilho é o próprio botão de lixeira
     da linha, e o `AlertDialog` cuida de abrir…"* passa a começar assim, e o resto dela, depois de
     *"cuida de abrir"*, continua igual:

```markdown
Recebe `linha`, `competencia`, `travadas`, `aberto`, `onMudarAberto` e `idDoFocoAoFechar`. Não tem
gatilho próprio: quem o abre é o item *Excluir* do menu ⋯ da linha, e ao fechar ele devolve o foco
ao ⋯ pelo id. O `AlertDialog` cuida de abrir…
```

   - o item **Reabrir recalcula o alcance.** passa a ser:

```markdown
- **Reabrir recalcula o alcance.** As faturas travadas podem ter mudado desde a última abertura:
  `AcoesLinha` troca a `key` do diálogo a cada abertura, e o alcance e o erro recomeçam com a
  montagem. Fechar não remonta, para a animação de saída rodar.
```

   - o item **Cor.** passa a ser:

```markdown
- **Cor.** `negativo` é reservado para mensagem de erro e para a exclusão: o item *Excluir* do menu
  ⋯ e o botão de confirmar aqui, o momento em que a ação destrutiva de fato acontece.
```

- [ ] **Passo 6: Commit**

```bash
git add src/components/ui/dropdown-menu.tsx src/components/despesas/secao-pessoa.tsx src/components/despesas/dialogo-exclusao.tsx docs/api/componentes.md
git commit -m "Junta editar e excluir num menu na linha

O pago precisa de um lugar na linha que nao seja um clique solto, e o
usuario escolheu um menu de verdade em vez de um terceiro icone.

Co-Authored-By: <o seu modelo> <noreply@anthropic.com>"
```

---

### Tarefa 4: O selo e a troca do pago

Sem teste automatizado: a regra está no servidor (Tarefas 1 e 2), e a tela é conferida pelo
usuário no Passo 20.

**Arquivos:**
- Modificar: `src/components/despesas/secao-pessoa.tsx` (`AcoesLinhaProps`, `AcoesLinha`,
  `LinhaDaSecao`)
- Modificar: `docs/api/componentes.md`

**Interfaces:**
- Consome: `acaoMarcarPago(dados)` de `@/server/actions/lancamento` (Tarefa 1), que devolve
  `{ ok: true; versao } | { ok: false; motivo: 'CONFLITO'; atual } | { ok: false; motivo: 'NAO_E_EXTERNA' }`;
  `LinhaGrade.pago: boolean | null` (Tarefa 2); o menu de `AcoesLinha` (Tarefa 3).

- [ ] **Passo 1: O estado otimista na linha**

Em `src/components/despesas/secao-pessoa.tsx`:

1. Imports: `useOptimistic` e `useTransition` entram no import de `'react'`; `CircleCheck` e
   `CircleDashed` entram no de `lucide-react` (em ordem alfabética); e duas linhas novas:

```ts
import { toast } from 'sonner';
import { acaoMarcarPago } from '@/server/actions/lancamento';
```

2. No começo do corpo de `LinhaDaSecao`, logo depois de `const descricao = descricaoDaLinha(linha);`:

```tsx
  // Otimista ate a pagina voltar revalidada; na recusa, volta sozinho ao valor gravado.
  const [pago, marcarOtimista] = useOptimistic(linha.pago);
  const [marcando, iniciar] = useTransition();

  function alternarPago() {
    if (pago === null) return;
    const proximo = !pago;
    iniciar(async () => {
      marcarOtimista(proximo);
      try {
        const resultado = await acaoMarcarPago({
          id: linha.lancamentoId,
          versao: linha.versao,
          numero: linha.numero,
          pago: proximo,
        });
        if (!resultado.ok) {
          toast.error(
            resultado.motivo === 'CONFLITO'
              ? 'Alguém mexeu neste lançamento. Recarregue a página.'
              : 'Não foi possível marcar.',
          );
        }
      } catch {
        toast.error('Não foi possível marcar.');
      }
    });
  }
```

Os textos dos avisos são os do interruptor *Recebido* (`resumo/secao-a-receber.tsx`). Não troque o
`useOptimistic` por `useState`: numa compra dividida, as outras partes da mesma parcela só mostram
a marca nova porque leem `linha.pago` quando a página volta revalidada, e o `useState` ficaria
preso ao valor inicial.

- [ ] **Passo 2: O selo ao lado da descrição**

Ainda em `LinhaDaSecao`, no `div` da célula da descrição, logo depois do `<span>` da descrição e
antes do selo *a receber*:

```tsx
          {pago === true && (
            <Badge variant="secondary" className="bg-positivo-fundo text-positivo">
              pago
            </Badge>
          )}
          {pago === false && (
            <Badge variant="outline" className="font-normal text-tinta-fraca">
              a pagar
            </Badge>
          )}
```

*a pagar* só com contorno, e não em âmbar: âmbar é o *a receber*, e uma linha Externa de reembolso
mostra os dois.

- [ ] **Passo 3: O item no menu**

1. `AcoesLinhaProps` ganha três campos:

```ts
type AcoesLinhaProps = {
  linha: LinhaGrade;
  competencia: string;
  travadas: readonly FaturaTravada[];
  pago: boolean | null;
  marcando: boolean;
  onEditar: () => void;
  onAlternarPago: () => void;
};
```

2. `AcoesLinha` recebe `pago`, `marcando` e `onAlternarPago` na desestruturação, e, no
   `DropdownMenuContent`, entre o item *Editar* e o `DropdownMenuSeparator`:

```tsx
          {pago !== null && (
            <DropdownMenuItem disabled={marcando} onSelect={onAlternarPago}>
              {pago ? <CircleDashed aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}
              {pago ? 'Marcar como a pagar' : 'Marcar como pago'}
            </DropdownMenuItem>
          )}
```

   Esse item **não** liga `levaFoco`: depois dele o foco volta ao ⋯, que é o certo.

3. Em `LinhaDaSecao`, a chamada de `AcoesLinha` passa a mandar os três:

```tsx
        <AcoesLinha
          linha={linha}
          competencia={competencia}
          travadas={travadas}
          pago={pago}
          marcando={marcando}
          onEditar={() => onEditar(linha)}
          onAlternarPago={alternarPago}
        />
```

- [ ] **Passo 4: Tipos, lint, suíte e build**

Run: `npx tsc --noEmit` — Expected: sem erro.
Run: `npm run lint` — Expected: sem erro.
Run: `npm test` — Expected: `Tests  332 passed | 139 skipped (471)`.
Run: `npm run build` — Expected: termina sem erro.

- [ ] **Passo 5: O contrato em `docs/api/componentes.md`**

Na seção `## despesas/secao-pessoa.tsx`, depois do parágrafo do menu ⋯ (Tarefa 3):

```markdown
**O pago**, só nas linhas de conta Externa (`linha.pago` não nulo). O selo ao lado da descrição
só mostra o estado: *pago* em verde, *a pagar* só com contorno, porque âmbar é o *a receber* e
uma linha Externa de reembolso mostra os dois. A troca é o item *Marcar como pago* ou *Marcar
como a pagar* do menu, que chama `acaoMarcarPago` ([`actions/lancamento.ts`](servidor.md#actionslancamentots)).

- **Otimista, com `useOptimistic`:** o selo muda na hora e, se o servidor recusar, volta sozinho
  ao valor gravado, com o aviso por `toast`. Não é `useState` porque, numa compra dividida, as
  outras partes da mesma parcela só mostram a marca nova lendo `linha.pago` quando a página volta
  revalidada.
- **O item fica desabilitado enquanto a marca grava.** As partes de uma compra dividem a versão:
  trocar a marca numa parte enquanto outra grava dá `CONFLITO`, e o aviso pede para recarregar.
```

- [ ] **Passo 6: Commit**

```bash
git add src/components/despesas/secao-pessoa.tsx docs/api/componentes.md
git commit -m "Mostra e troca o pago na linha da conta Externa

O selo diz o estado sem ser clicavel, para ninguem marcar sem querer;
a troca fica no menu, como o usuario escolheu.

Co-Authored-By: <o seu modelo> <noreply@anthropic.com>"
```

---

### Tarefa 5: Documentação

**Arquivos:**
- Modificar: `docs/regras-de-negocio.md`, `docs/decisoes.md`, `docs/arquitetura.md`,
  `docs/verificacao-visual.md`, `docs/estado.md`, `CLAUDE.md`, `README.md`
- Entram no commit também: `docs/specs/2026-12-16-pago-em-conta-externa-design.md` e este plano,
  `docs/plans/pago-em-conta-externa.md`

Leia cada arquivo antes de editar e siga o tom e o formato dele. Nada de dado financeiro real.
`docs/api/` não muda nesta tarefa.

- [ ] **Passo 1: Regras de negócio**

Em `docs/regras-de-negocio.md`:

1. No fim do arquivo, depois da seção 16 inteira, uma seção nova (com o `---` antes, como entre
   as outras):

```markdown
---

## 17. Pago em conta Externa

Cada parcela de lançamento de conta **Externa** pode ser marcada como **paga**. A marca fica no
banco, e a Nardy e o Nick veem a mesma — ao contrário do conferido (seção 14), que fica no
navegador de quem clicou.

- **É da parcela de cada mês**, como o recebido: num boleto parcelado, pagar outubro não marca
  novembro. Numa compra dividida, a marca é da parcela, e todas as partes dela mostram a mesma.
- **Só existe em conta Externa.** No cartão quem se paga é a fatura, e não cada compra: a linha
  de cartão não tem selo nem a troca.
- **Todo lançamento nasce *a pagar*** — pelo formulário, pelas Recorrentes, parcelado ou não.
- **O selo ao lado da descrição só mostra o estado**: *pago* em verde, *a pagar* só com
  contorno. A troca é pelo menu ⋯ da linha, *Marcar como pago* ou *Marcar como a pagar*.
- **Não muda número nenhum.** A despesa conta igual nos dois estados, e não há total do que falta
  pagar.
- **Editar o lançamento preserva o pago de cada parcela**, pelo número dela. Trocar a conta para
  cartão apaga a marca; de cartão para Externa, a parcela nasce *a pagar*. Excluir e restaurar
  mantêm a marca.
- Marcar passa pelo **lock otimista**, como toda gravação de lançamento.
- **O passado nasceu pago:** a migration que criou a marca deu como pagas as parcelas Externas de
  competência anterior a dezembro de 2026.
```

2. Na seção **14. Marca de conferido**, logo depois do item que começa com *"**Não muda número
   nenhum.**"*, um item novo:

```markdown
- **Não é o pago.** A marca de pago da conta Externa (seção 17) fica no banco e vale para os dois;
  o conferido é de quem está conferindo, e as duas marcas são independentes.
```

- [ ] **Passo 2: Decisões**

Em `docs/decisoes.md`, no fim do arquivo, uma entrada nova. O título tem de ser exatamente este:
`docs/api/servidor.md` aponta para a âncora `#o-pago-é-da-parcela-e-só-em-conta-externa`.

```markdown
## O pago é da parcela, e só em conta Externa

**Onde:** `Parcela.pago`, `marcarPago` em `src/server/repositorios/lancamento.ts`, e o menu ⋯ de
`src/components/despesas/secao-pessoa.tsx`.

**Decisão do usuário, 2026-12-16.** O pedido era marcar lançamento externo como pago, "útil só
para a conta Externa". O desenho foi decidido com o usuário, item por item:

- **A marca é da parcela de cada mês**, como o recebido, e não do lançamento: marcar o lançamento
  marcaria todos os meses de um parcelado de uma vez.
- **Tudo nasce *a pagar*.** As alternativas eram nascer pago pelo formulário, ou uma caixinha *Já
  pago* nele; o usuário preferiu a regra única.
- **O passado nasceu pago**, pela própria migration: sem isso, todos os meses antigos apareceriam
  como pendência.
- **Sem total do que falta pagar.** Dá para acrescentar depois, se fizer falta.
- **A troca é por um menu ⋯, que substituiu o lápis e a lixeira em todas as linhas.** A primeira
  proposta citava um menu que não existia; corrigido isso, o usuário escolheu criar o menu de
  verdade, e não um terceiro ícone solto, nem a troca no painel de edição. O selo na linha só
  mostra o estado, para ninguém marcar sem querer.

**Alternativa descartada:** o conferido virar o pago. O conferido é do navegador de quem está
conferindo o extrato, e o pago é do casal; misturar os dois apagaria a conferência de um na tela
do outro.
```

- [ ] **Passo 3: Arquitetura**

Em `docs/arquitetura.md`:
- Na seção `### \`ui/\` — as primitivas do shadcn`, a lista da primeira linha passa a incluir
  `dropdown-menu`, em ordem alfabética (depois de `button`).
- Na tabela de `despesas/`, a linha de `secao-pessoa.tsx` acrescenta ao fim do papel: *; em cada
  linha, o menu ⋯ (*Editar*, *Marcar como pago* nas linhas Externas, *Excluir*) e o selo *pago* ou
  *a pagar* nas linhas Externas*.
- Na mesma tabela, a linha de `dialogo-exclusao.tsx` acrescenta ao fim do papel: *, aberto pelo
  item* Excluir *do menu ⋯ da linha*.
- Na armadilha 23, depois do parágrafo **A migration dos terceiros também só soma…**, um
  parágrafo novo:

```markdown
    **A migration do pago também só soma, e também tem um limite na volta.** O código antigo não
    conhece `Parcela.pago`: ao editar um lançamento de conta Externa, ele apaga e regera as
    parcelas, e as regeradas nascem `false`. Entre o `migrate deploy` e o push, ou depois de um
    *rollback*, ninguém edita lançamento Externo; criar e excluir continuam seguros.
```

- [ ] **Passo 4: Roteiro visual**

Em `docs/verificacao-visual.md`, um passo novo depois do Passo 19, no formato dos outros:

```markdown
## Passo 20 — Pago em conta Externa e o menu ⋯

Feito **em produção (Vercel), logo depois do push**, que só acontece depois da migration aplicada
em produção. Os itens que marcam pago **gravam no banco**: desmarque no fim o que marcou só para
testar.

- [ ] No **Despesas**, passe o mouse numa linha qualquer: no lugar do lápis e da lixeira aparece
      um **⋯**. Clicar abre o menu com *Editar* e *Excluir*, este em vermelho e separado.
- [ ] *Editar* abre o painel de sempre; ao fechar, o foco volta ao ⋯ da mesma linha (Tab ou
      Enter mostram onde ele está). *Excluir* abre o diálogo de sempre; *Cancelar* não exclui.
- [ ] Com o filtro **Externa**, cada linha mostra o selo *a pagar* (contorno cinza) ou *pago*
      (verde). Nos meses anteriores a dezembro de 2026, todas as linhas Externas estão *pago*.
- [ ] Com o filtro **C6**, nenhuma linha tem selo, e o menu não tem o item de pago.
- [ ] Numa linha Externa *a pagar*, o menu tem *Marcar como pago*. Clicar muda o selo na hora para
      *pago*. Recarregue a página: continua *pago*. Abra o mesmo mês no navegador do outro: também.
- [ ] Na mesma linha, *Marcar como a pagar* volta o selo.
- [ ] Num parcelado Externo, marcar a parcela deste mês não marca a do mês seguinte.
- [ ] Edite a descrição de uma linha *pago*: depois de salvar, continua *pago*.
- [ ] A marca de conferido (a caixinha) continua funcionando à parte, e não muda o selo.
- [ ] Nenhum total, subtotal ou número do Resumo muda ao marcar ou desmarcar.
```

- [ ] **Passo 5: Estado, CLAUDE.md e README**

Para as contagens, rode `npm test` e `npm run test:banco` e copie os totais da linha `Tests` de
cada um (esperado: `332 passed | 139 skipped (471)` e `471 passed (471)`). Se `test:banco` recusar
com "Banco tem N lançamento(s)", pare e avise. Se falhar por outro motivo, registre só o que viu.

- `docs/estado.md`:
  - No topo de *Onde estamos*, **antes** do parágrafo do bloco B, um parágrafo novo: em 2026-12-16
    o bloco C da segunda lista (pago em lançamento de conta Externa) ficou pronto na branch
    `pago-em-conta-externa`, **sem merge, com a migration `20261216120000_pago_da_parcela` ainda
    não aplicada em produção e sem push**; o link para a spec e para o Passo 20; o que mudou (a
    marca de pago por parcela nas linhas Externas, e o menu ⋯ no lugar do lápis e da lixeira em
    todas as linhas); e a ordem da publicação: `migrate deploy` em produção com a palavra do
    usuário, a consulta de conferência do corte, e o push logo em seguida, sem editar lançamento
    Externo nessa janela. O próximo é o export do Despesas em PDF e Excel.
  - No parágrafo do bloco B, tire a frase que começa com *O próximo é o bloco C* (até *export do
    Despesas em PDF e Excel.*): a fila passa a morar no parágrafo do bloco C.
  - Em *O que já funciona*, a contagem do `npm test` (a saída literal) e a da suíte de banco.
- `CLAUDE.md`: a linha da spec nova na tabela de documentos, logo depois da do bloco B, no formato
  das outras (*Design do bloco C da segunda lista: o pago por parcela na conta Externa, a migration
  que marca o passado e o menu ⋯ da linha*), e as contagens de testes na seção *Convenções*.
- `README.md`: as contagens de testes; e, na linha da tabela de `docs/specs/`, a lista passa a
  terminar em *…, as recorrentes por pessoa com o desmarcar por seção, a mensagem de cobrança, e o
  pago na conta Externa*.

- [ ] **Passo 6: Commit**

```bash
git add docs CLAUDE.md README.md
git commit -m "Registra o pago em conta Externa e o menu da linha

Cada escolha do pago foi do usuario, e o registro guarda o porque de
cada uma, e a ordem da publicacao com a migration, para ninguem
desfaze-las achando que corrige.

Co-Authored-By: <o seu modelo> <noreply@anthropic.com>"
```

Confira com `git status` que a pasta `linkedin/`, se existir, ficou de fora.

---

## Fechamento

Depois das cinco tarefas: revisão final da branch inteira, `npx tsc --noEmit`, `npm run lint`,
`npm test`, `npm run test:banco` e `npm run build`. Depois, **com a palavra do usuário e nesta
ordem** (spec, seção 9):

1. `npx prisma migrate deploy` em produção (a `DATABASE_URL` do `.env`).
2. A consulta só de leitura que confere o corte:

```sql
SELECT p."competencia", p."pago", count(*)
FROM "Parcela" p
JOIN "Lancamento" l ON l."id" = p."lancamentoId"
JOIN "Conta" c ON c."id" = l."contaId"
WHERE c."tipo" = 'EXTERNA'
GROUP BY 1, 2
ORDER BY 1, 2;
```

   Esperado: até `2026-11`, cada competência só com `pago = true`; de `2026-12` em diante, só com
   `pago = false`.
3. Merge na `main` e push logo em seguida. No merge, o parágrafo do `estado.md` que diz "sem
   merge" passa a dizer que o bloco C entrou na `main`, com a migration aplicada, e foi publicado.

A conferência na tela é do usuário, pelo Passo 20 do roteiro, depois do push.
