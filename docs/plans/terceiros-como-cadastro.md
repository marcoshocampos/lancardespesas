# Terceiros como cadastro — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development
> (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os
> passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** quem vai devolver um reembolso deixa de ser o texto livre `devedorNome` e vira um
**terceiro** do cadastro — escolhido ou criado no painel por um campo com sugestões, mantido em
Configurações —, e a seção *A receber de terceiros* do Resumo passa a agrupar por terceiro, com
o total de cada um no mês.

**Arquitetura:** uma tabela `Terceiro` (nome, chave única sem acento e sem caixa, arquivado) e a
chave estrangeira `Lancamento.terceiroId`. A regra da chave é pura, no domínio, e existe também
em SQL, numa função da migration que liga os nomes de hoje aos terceiros novos. A gravação do
lançamento resolve o nome digitado num terceiro por *upsert* pela chave, dentro da transação, só
depois das recusas. As leituras (grade, A receber, busca) passam a ler o nome do cadastro, e o
agrupamento do A receber é uma função pura. `devedorNome` continua no banco e continua sendo
gravado, mas não é mais lido.

**Stack:** Next.js 16 App Router, React 19, TypeScript estrito (`exactOptionalPropertyTypes`,
`noUncheckedIndexedAccess`), Prisma 6 no Postgres do Neon, Vitest, Tailwind 4, shadcn/ui,
lucide-react.

**Desenho:** [`docs/specs/2026-12-09-terceiros-como-cadastro-design.md`](../specs/2026-12-09-terceiros-como-cadastro-design.md).
Leia antes de começar: este plano diz **como**, o desenho diz **o quê** e **por quê**. Leia
também as armadilhas de [`docs/arquitetura.md`](../arquitetura.md), em especial a 10, a 11, a
19, a 23 e a 25.

## Restrições globais

- Dinheiro é `number` inteiro em centavos. Nenhum `float`, nunca.
- `src/domain/` é puro: nada de Prisma, `fetch`, `Date.now()`, `new Date()` ou `window` ali.
- Identificadores de domínio em português sem acento; termos técnicos em inglês. **Textos de
  tela com acento**, comentários de código sem acento (convenção do repositório).
- `exactOptionalPropertyTypes` está ligado: prop opcional que pode receber `undefined` se
  declara `campo?: T | undefined`.
- **Este trabalho tem migration**, `prisma/migrations/20261210120000_terceiros`. Ela chega à
  branch de teste pelo `npm run test:banco`, que roda `migrate deploy` contra
  `DATABASE_URL_TESTE` antes da suíte. **Nunca rode `prisma migrate dev` nem `prisma migrate
  deploy` à mão**: a `DATABASE_URL` do `.env` é a de **produção**. Produção só no Fechamento,
  com a palavra do usuário. `npx prisma generate` e `npx prisma validate` não tocam no banco e
  estão liberados.
- Testes de banco **só** por `npm run test:banco`. **Nunca** ligue `TESTE_DESTRUTIVO=1` à mão.
  Se ele recusar com "Banco tem N lançamento(s)", pare e avise: não limpe a branch por conta
  própria.
- **Nenhum nome real de pessoa** em código, teste, comentário ou documento: o repositório é
  público. Use os inventados — Fulana, Beltrana, Ciclana, Tia Cida (que a suíte já usa).
- Commits em português, no imperativo, explicando o porquê, terminando com
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Na branch
  `terceiros-como-cadastro` os commits por tarefa estão liberados; **merge na `main` e push só
  com a palavra do usuário**.
- `git` só pela ferramenta Bash (não está no PATH do PowerShell nesta máquina).
- Verificação de tipos: `npx tsc --noEmit`. O Vitest não confere tipo nenhum. Lint:
  `npm run lint` — o `eslint-plugin-react-hooks` 7 recusa `setState` dentro de `useEffect`.
- Depois de mexer no `schema.prisma`, rode `npx prisma generate` antes do `tsc`. Se ele falhar
  com `EPERM` ao renomear o engine, há um `next dev` segurando o arquivo: avise, não mate
  processo que você não abriu.
- O Despesas, o Resumo e Configurações exigem login com Google, que os agentes não fazem: a
  conferência na tela é do usuário, pelo roteiro. Não tente abrir a tela logada.
- A descrição da linha **continua quebrando linha** quando não cabe. Nada de `truncate` nela.

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `src/domain/terceiro.ts` (+ `.test.ts`) | criar | Teto do nome, nome de exibição, chave, situação do nome digitado |
| `src/domain/a-receber.ts` (+ `.test.ts`) | criar | Os grupos do A receber por terceiro, com total e aberto |
| `prisma/schema.prisma` | modificar | `Terceiro`, `Lancamento.terceiroId` |
| `prisma/migrations/20261210120000_terceiros/migration.sql` | criar | Tabela, coluna, `chave_terceiro`, `ligar_terceiros()` e a ligação dos nomes de hoje |
| `src/server/repositorios/terceiro.ts` (+ `.test.ts`) | criar | `resolverTerceiro` (upsert) e `acharTerceiro`; o teste cobre também as funções SQL |
| `src/server/repositorios/resumo.ts` | modificar | Grade e A receber leem o terceiro |
| `src/domain/busca.ts` (+ `.test.ts`), `src/server/repositorios/busca.ts` | modificar | A busca casa pelo nome do terceiro |
| `src/components/despesas/descricao-da-linha.ts` (+ `.test.ts`), `resultados-busca.tsx` | modificar | O nome exibido vem do cadastro |
| `src/server/repositorios/lancamento.ts` (+ `.test.ts`) | modificar | A gravação resolve e grava o terceiro |
| `src/server/actions/lancamento.ts` | modificar | O esquema troca `devedorNome` por `terceiroNome` |
| `src/components/despesas/painel-lancamento.tsx` | modificar | O campo com sugestões, o aviso, a obrigatoriedade |
| `src/app/(app)/despesas/page.tsx`, `src/components/despesas/grade-lancamentos.tsx` | modificar | Levam a lista de terceiros ao painel |
| `src/components/resumo/secao-a-receber.tsx` | modificar | O A receber agrupado |
| `src/server/repositorios/configuracao.ts` (+ `.test.ts`), `src/server/actions/configuracao.ts` | modificar | Criar, renomear, arquivar terceiro |
| `src/components/configuracoes/lista-terceiros.tsx` | criar | A lista de Terceiros em Configurações |
| `src/components/configuracoes/campos-nome-e-cor.tsx` | modificar | O campo de nome do terceiro, com o teto dele |
| `src/app/(app)/configuracoes/page.tsx` | modificar | Carrega e mostra a lista |
| `scripts/dados-ficticios.ts` | modificar | Reembolso fictício grava terceiro |
| `docs/…`, `CLAUDE.md`, `README.md` | modificar | Regras, decisões, arquitetura, roteiro, estado, contagens |

---

### Tarefa 1: O domínio do terceiro e do A receber

**Arquivos:**
- Criar: `src/domain/terceiro.ts`, `src/domain/terceiro.test.ts`
- Criar: `src/domain/a-receber.ts`, `src/domain/a-receber.test.ts`

**Interfaces:**
- Consome: `normalizarTexto(texto: string): string`, de `src/domain/busca.ts` (sem acento, em
  minúsculas).
- Produz, em `src/domain/terceiro.ts`:
  - `MAXIMO_DO_NOME_DO_TERCEIRO = 80`
  - `nomeDoTerceiro(nome: string): string` — o nome gravado e exibido
  - `chaveDoTerceiro(nome: string): string` — a chave única; `''` para nome vazio
  - `type SituacaoDoNome = 'VAZIO' | 'CADASTRADO' | 'ARQUIVADO' | 'NOVO'`
  - `situacaoDoNome(nome: string, terceiros: readonly { nome: string; arquivado: boolean }[]): SituacaoDoNome`
- Produz, em `src/domain/a-receber.ts`:
  - `type LinhaParaAgrupar = { terceiroId: string | null; terceiroNome: string | null; valorCentavos: number; recebido: boolean }`
  - `type GrupoDoTerceiro<L extends LinhaParaAgrupar> = { terceiroId: string | null; terceiroNome: string | null; linhas: L[]; totalCentavos: number; abertoCentavos: number }`
  - `agruparPorTerceiro<L extends LinhaParaAgrupar>(linhas: readonly L[]): GrupoDoTerceiro<L>[]`

- [ ] **Passo 1: Escrever os testes do terceiro, que falham**

`src/domain/terceiro.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { chaveDoTerceiro, nomeDoTerceiro, situacaoDoNome } from './terceiro';

describe('nomeDoTerceiro', () => {
  it('apara as pontas e reduz os espacos do meio a um', () => {
    expect(nomeDoTerceiro('  Fulana   de  Tal ')).toBe('Fulana de Tal');
  });

  it('mantem maiuscula e acento como digitados', () => {
    expect(nomeDoTerceiro('Fulâna')).toBe('Fulâna');
  });

  it('trata tab e espaco nao separavel como espaco', () => {
    expect(nomeDoTerceiro('Fulana\tde\u00a0Tal')).toBe('Fulana de Tal');
  });
});

describe('chaveDoTerceiro', () => {
  it('ignora caixa, acento e espaco sobrando', () => {
    expect(chaveDoTerceiro('Fulana')).toBe('fulana');
    expect(chaveDoTerceiro('  FULÂNA ')).toBe('fulana');
    expect(chaveDoTerceiro('fulána')).toBe(chaveDoTerceiro('Fulana'));
  });

  it('mantem a separacao entre as palavras', () => {
    expect(chaveDoTerceiro('Fulana  de Tal')).toBe('fulana de tal');
    expect(chaveDoTerceiro('Fulana de Tal')).not.toBe(chaveDoTerceiro('Fulanade Tal'));
  });

  it('tira cedilha e til', () => {
    expect(chaveDoTerceiro('Conceição')).toBe('conceicao');
  });

  it('da vazio para nome so de espacos', () => {
    expect(chaveDoTerceiro('   ')).toBe('');
  });
});

describe('situacaoDoNome', () => {
  const terceiros = [
    { nome: 'Fulana', arquivado: false },
    { nome: 'Beltrana', arquivado: true },
  ];

  it('vazio quando nao ha nome', () => {
    expect(situacaoDoNome('   ', terceiros)).toBe('VAZIO');
  });

  it('cadastrado quando casa pela chave com um terceiro ativo', () => {
    expect(situacaoDoNome(' fulána ', terceiros)).toBe('CADASTRADO');
  });

  it('arquivado quando casa com um terceiro arquivado', () => {
    expect(situacaoDoNome('BELTRANA', terceiros)).toBe('ARQUIVADO');
  });

  it('novo quando nao casa com nenhum', () => {
    expect(situacaoDoNome('Ciclana', terceiros)).toBe('NOVO');
  });
});
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx vitest run src/domain/terceiro.test.ts`
Expected: FAIL — `Failed to resolve import "./terceiro"`.

- [ ] **Passo 3: Implementar `src/domain/terceiro.ts`**

```ts
import { normalizarTexto } from './busca';

/**
 * O terceiro: quem vai devolver um reembolso. E cadastro proprio desde o bloco 2
 * (docs/specs/2026-12-09-terceiros-como-cadastro-design.md). Antes era o texto
 * livre `Lancamento.devedorNome`, e somar por texto juntava errado: "Fulana",
 * "fulana" e "Fulana " eram tres devedores.
 */

/** O teto do nome: o mesmo do campo de texto de antes, para os nomes de hoje caberem. */
export const MAXIMO_DO_NOME_DO_TERCEIRO = 80;

/**
 * O nome como e gravado e exibido: pontas aparadas e espacos do meio reduzidos
 * a um. Maiuscula e acento ficam como a pessoa digitou.
 */
export function nomeDoTerceiro(nome: string): string {
  return nome.replace(/\s+/g, ' ').trim();
}

/**
 * A chave que decide se dois nomes sao o mesmo terceiro: o nome sem acento, em
 * minusculas e sem espaco sobrando. "Fulana", "fulana" e "  FULÂNA " dao a
 * mesma chave, que e coluna unica no banco.
 *
 * A migration repete esta regra em SQL, na funcao `chave_terceiro`, para ligar
 * os nomes que ja existiam. As duas tem que dar o mesmo resultado, e um teste de
 * banco compara (`repositorios/terceiro.test.ts`). Mudou aqui, muda la.
 */
export function chaveDoTerceiro(nome: string): string {
  return normalizarTexto(nomeDoTerceiro(nome));
}

export type SituacaoDoNome = 'VAZIO' | 'CADASTRADO' | 'ARQUIVADO' | 'NOVO';

/**
 * O que vai acontecer com o nome digitado no painel quando o lancamento for
 * salvo: nada a resolver, um terceiro que ja existe, um arquivado que volta para
 * a lista, ou um terceiro novo. Compara pela chave, como a gravacao.
 */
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

- [ ] **Passo 4: Rodar e ver passar**

Run: `npx vitest run src/domain/terceiro.test.ts`
Expected: PASS, 11 testes.

- [ ] **Passo 5: Escrever os testes do agrupamento, que falham**

`src/domain/a-receber.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { agruparPorTerceiro } from './a-receber';

const linha = (
  terceiroId: string | null,
  terceiroNome: string | null,
  valorCentavos: number,
  recebido = false,
) => ({ terceiroId, terceiroNome, valorCentavos, recebido });

describe('agruparPorTerceiro', () => {
  it('faz um grupo por terceiro, em ordem alfabetica', () => {
    const grupos = agruparPorTerceiro([
      linha('t2', 'Fulana', 1000),
      linha('t1', 'Beltrana', 700),
      linha('t2', 'Fulana', 500),
    ]);

    expect(grupos.map((g) => g.terceiroNome)).toEqual(['Beltrana', 'Fulana']);
    expect(grupos[1]?.linhas).toHaveLength(2);
  });

  it('soma o total e o que esta em aberto de cada grupo', () => {
    const [grupo] = agruparPorTerceiro([
      linha('t1', 'Fulana', 15000),
      linha('t1', 'Fulana', 7000, true),
      linha('t1', 'Fulana', 23000),
    ]);

    expect(grupo?.totalCentavos).toBe(45000);
    expect(grupo?.abertoCentavos).toBe(38000);
  });

  it('grupo todo devolvido fica com aberto zero e o total inteiro', () => {
    const [grupo] = agruparPorTerceiro([linha('t1', 'Fulana', 1500, true), linha('t1', 'Fulana', 500, true)]);

    expect(grupo?.abertoCentavos).toBe(0);
    expect(grupo?.totalCentavos).toBe(2000);
  });

  it('poe o grupo sem terceiro por ultimo', () => {
    const grupos = agruparPorTerceiro([linha(null, null, 300), linha('t1', 'Fulana', 100)]);

    expect(grupos.map((g) => g.terceiroId)).toEqual(['t1', null]);
    expect(grupos[1]?.terceiroNome).toBeNull();
    expect(grupos[1]?.totalCentavos).toBe(300);
  });

  it('ordena sem diferenca de acento nem de caixa', () => {
    const grupos = agruparPorTerceiro([linha('t1', 'beltrana', 1), linha('t2', 'Ágata', 1)]);

    expect(grupos.map((g) => g.terceiroNome)).toEqual(['Ágata', 'beltrana']);
  });

  it('mantem a ordem de chegada das linhas dentro do grupo', () => {
    const primeira = linha('t1', 'Fulana', 1);
    const segunda = linha('t1', 'Fulana', 2);

    const grupos = agruparPorTerceiro([primeira, linha('t2', 'Beltrana', 9), segunda]);

    expect(grupos[1]?.linhas).toEqual([primeira, segunda]);
  });

  it('mes sem reembolso da lista vazia', () => {
    expect(agruparPorTerceiro([])).toEqual([]);
  });
});
```

- [ ] **Passo 6: Rodar e ver falhar**

Run: `npx vitest run src/domain/a-receber.test.ts`
Expected: FAIL — `Failed to resolve import "./a-receber"`.

- [ ] **Passo 7: Implementar `src/domain/a-receber.ts`**

```ts
/**
 * A secao *A receber de terceiros* do Resumo, agrupada por terceiro: o total de
 * cada um para cobrar no mes (pedido 5; spec 2026-12-09-terceiros-como-cadastro,
 * 3.3). Puro porque e dinheiro somado, e o PDF do bloco 4 vai precisar do mesmo
 * agrupamento.
 */

/** O minimo de uma linha do A receber que o agrupamento olha. */
export type LinhaParaAgrupar = {
  /** `null` e reembolso antigo, de antes de o terceiro ser obrigatorio. */
  terceiroId: string | null;
  terceiroNome: string | null;
  /** O valor DA PARCELA, em centavos: e o que cai neste mes. */
  valorCentavos: number;
  /** Se ja devolveram esta parcela. */
  recebido: boolean;
};

export type GrupoDoTerceiro<L extends LinhaParaAgrupar> = {
  /** `null` no grupo *Sem terceiro*. */
  terceiroId: string | null;
  terceiroNome: string | null;
  /** Na ordem em que chegaram: a do repositorio, data da compra e depois parcela. */
  linhas: L[];
  totalCentavos: number;
  /** A soma das linhas ainda nao devolvidas. */
  abertoCentavos: number;
};

/**
 * Um grupo por terceiro, em ordem alfabetica do nome, sem diferenca de acento
 * nem de caixa; o grupo sem terceiro, se houver, por ultimo. O agrupamento e
 * pelo id, e nao pelo nome: dois terceiros nunca tem a mesma chave, mas o id e
 * o que a linha carrega de certo.
 */
export function agruparPorTerceiro<L extends LinhaParaAgrupar>(
  linhas: readonly L[],
): GrupoDoTerceiro<L>[] {
  const grupos = new Map<string | null, GrupoDoTerceiro<L>>();

  for (const linha of linhas) {
    let grupo = grupos.get(linha.terceiroId);
    if (!grupo) {
      grupo = {
        terceiroId: linha.terceiroId,
        terceiroNome: linha.terceiroId === null ? null : linha.terceiroNome,
        linhas: [],
        totalCentavos: 0,
        abertoCentavos: 0,
      };
      grupos.set(linha.terceiroId, grupo);
    }
    grupo.linhas.push(linha);
    grupo.totalCentavos += linha.valorCentavos;
    if (!linha.recebido) grupo.abertoCentavos += linha.valorCentavos;
  }

  return [...grupos.values()].sort(compararGrupos);
}

function compararGrupos(a: GrupoDoTerceiro<LinhaParaAgrupar>, b: GrupoDoTerceiro<LinhaParaAgrupar>): number {
  if (a.terceiroId === null) return b.terceiroId === null ? 0 : 1;
  if (b.terceiroId === null) return -1;
  return (a.terceiroNome ?? '').localeCompare(b.terceiroNome ?? '', 'pt-BR', { sensitivity: 'base' });
}
```

- [ ] **Passo 8: Rodar e ver passar**

Run: `npx vitest run src/domain/a-receber.test.ts src/domain/terceiro.test.ts`
Expected: PASS, 18 testes. Depois: `npx tsc --noEmit` sem erro.

- [ ] **Passo 9: Commit**

```bash
git add src/domain/terceiro.ts src/domain/terceiro.test.ts src/domain/a-receber.ts src/domain/a-receber.test.ts
git commit -m "Define a chave do terceiro e o agrupamento do A receber no dominio

A chave sem acento e sem caixa e o que decide se dois nomes sao a mesma
pessoa, e o total por terceiro e dinheiro somado: os dois ficam puros e
testados antes de o banco e a tela dependerem deles.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 2: O cadastro no banco e a ligação dos nomes de hoje

**Arquivos:**
- Modificar: `prisma/schema.prisma`
- Criar: `prisma/migrations/20261210120000_terceiros/migration.sql`
- Criar: `src/server/repositorios/terceiro.ts`, `src/server/repositorios/terceiro.test.ts`

**Interfaces:**
- Consome: `nomeDoTerceiro`, `chaveDoTerceiro` (Tarefa 1).
- Produz:
  - Modelo `Terceiro { id, nome, chave @unique, arquivado, criadoEm, lancamentos }` e
    `Lancamento.terceiroId String?` com a relação `terceiro`. O Prisma Client ganha
    `prisma.terceiro` e o campo `terceiroId` no lançamento.
  - Funções SQL no banco: `chave_terceiro(nome TEXT) RETURNS TEXT` e
    `ligar_terceiros() RETURNS integer` (quantos lançamentos ligou).
  - Em `src/server/repositorios/terceiro.ts`:
    - `type TerceiroGravado = { id: string; nome: string }`
    - `resolverTerceiro(db: Prisma.TransactionClient, nome: string): Promise<TerceiroGravado>` —
      upsert pela chave; lança para nome vazio
    - `acharTerceiro(db: Prisma.TransactionClient, nome: string): Promise<TerceiroGravado | null>` —
      só procura

- [ ] **Passo 1: O modelo no `schema.prisma`**

Depois do `model Categoria`, um modelo novo:

```prisma
// Quem vai devolver um reembolso. Cadastro proprio, como a categoria e sem cor
// (docs/specs/2026-12-09-terceiros-como-cadastro-design.md). Nao se exclui:
// arquivar tira das sugestoes do painel e deixa os lancamentos como estao.
model Terceiro {
  id        String   @id @default(cuid())
  // Como e exibido: aparado, com os espacos do meio reduzidos a um.
  nome      String
  // O nome sem acento, sem caixa e sem espaco sobrando: e o que decide se dois
  // nomes sao o mesmo terceiro. Calculada por `chaveDoTerceiro`
  // (src/domain/terceiro.ts) e, na migration, pela funcao SQL `chave_terceiro`.
  chave     String   @unique
  arquivado Boolean  @default(false)
  criadoEm  DateTime @default(now())

  lancamentos Lancamento[]
}
```

No `model Lancamento`:
- troque a linha `devedorNome     String?` por:

```prisma
  // Texto livre de antes do cadastro de terceiros. O codigo nao le mais: grava
  // nele o nome do terceiro so para a volta ao deploy anterior continuar
  // mostrando os nomes. Sai numa migration do bloco 3 (spec 4.3).
  devedorNome     String?
```

- depois de `membroId    String?`, acrescente `terceiroId  String?`;
- depois de `membro     Membro?     @relation(fields: [membroId], references: [id])`, acrescente
  `terceiro   Terceiro?   @relation(fields: [terceiroId], references: [id])`;
- depois de `@@index([contaId, deletadoEm])`, acrescente `@@index([terceiroId])`.

Run: `npx prisma validate` e `npx prisma generate`.
Expected: "The schema … is valid" e "Generated Prisma Client".

- [ ] **Passo 2: A migration**

Crie `prisma/migrations/20261210120000_terceiros/migration.sql` com exatamente:

```sql
-- O terceiro deixa de ser texto livre e vira cadastro
-- (docs/specs/2026-12-09-terceiros-como-cadastro-design.md). So de adicao: o
-- codigo de antes continua lendo e gravando "devedorNome", que fica (armadilha 23).

-- AlterTable
ALTER TABLE "Lancamento" ADD COLUMN     "terceiroId" TEXT;

-- CreateTable
CREATE TABLE "Terceiro" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "arquivado" BOOLEAN NOT NULL DEFAULT false,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Terceiro_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Terceiro_chave_key" ON "Terceiro"("chave");

-- CreateIndex
CREATE INDEX "Lancamento_terceiroId_idx" ON "Lancamento"("terceiroId");

-- AddForeignKey
ALTER TABLE "Lancamento" ADD CONSTRAINT "Lancamento_terceiroId_fkey" FOREIGN KEY ("terceiroId") REFERENCES "Terceiro"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A chave do terceiro, a mesma regra de `chaveDoTerceiro` (src/domain/terceiro.ts):
-- espacos reduzidos a um e aparados, sem acento (NFD sem as marcas combinantes)
-- e em minusculas. Um teste de banco compara as duas.
CREATE FUNCTION chave_terceiro(nome TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE
AS $$
  SELECT lower(
    regexp_replace(
      normalize(btrim(regexp_replace(coalesce(nome, ''), '[\s\u00a0]+', ' ', 'g')), NFD),
      '[\u0300-\u036f]', '', 'g'
    )
  )
$$;

-- Liga os reembolsos com nome e sem terceiro: cria um terceiro por chave que
-- ainda nao tem, com a grafia mais usada (no empate, a do lancamento mais
-- antigo), e aponta cada lancamento para o terceiro da sua chave. Inclui os da
-- lixeira. Devolve quantos lancamentos ligou. A migration do bloco 3 chama de
-- novo antes de apagar "devedorNome", para o que o codigo velho gravou na janela.
CREATE FUNCTION ligar_terceiros() RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  ligados integer;
BEGIN
  INSERT INTO "Terceiro" ("id", "nome", "chave")
  SELECT gen_random_uuid()::text, grafia, chave
  FROM (
    SELECT
      chave,
      grafia,
      row_number() OVER (PARTITION BY chave ORDER BY usos DESC, primeiro ASC, grafia ASC) AS ordem
    FROM (
      SELECT
        chave_terceiro(l."devedorNome") AS chave,
        btrim(regexp_replace(l."devedorNome", '[\s\u00a0]+', ' ', 'g')) AS grafia,
        count(*) AS usos,
        min(l."criadoEm") AS primeiro
      FROM "Lancamento" AS l
      WHERE l."statusReembolso" IS NOT NULL
        AND l."terceiroId" IS NULL
        AND chave_terceiro(l."devedorNome") <> ''
      GROUP BY 1, 2
    ) AS grafias
  ) AS escolhidas
  WHERE ordem = 1
  ON CONFLICT ("chave") DO NOTHING;

  UPDATE "Lancamento" AS l
  SET "terceiroId" = t."id"
  FROM "Terceiro" AS t
  WHERE l."statusReembolso" IS NOT NULL
    AND l."terceiroId" IS NULL
    AND t."chave" = chave_terceiro(l."devedorNome");

  GET DIAGNOSTICS ligados = ROW_COUNT;
  RETURN ligados;
END;
$$;

SELECT ligar_terceiros();
```

A parte de cima é a que o Prisma gera para o schema do Passo 1. Para conferir sem tocar em
banco nenhum:

```bash
git show HEAD:prisma/schema.prisma > schema-antes.tmp.prisma
npx prisma migrate diff --from-schema-datamodel schema-antes.tmp.prisma --to-schema-datamodel prisma/schema.prisma --script
rm schema-antes.tmp.prisma
```

A saída tem que ter os mesmos comandos do bloco até o `AddForeignKey`. Se divergir, vale a saída
do Prisma. **Não** rode `migrate dev` nem `migrate deploy`.

- [ ] **Passo 3: O repositório do terceiro**

`src/server/repositorios/terceiro.ts`:

```ts
import type { Prisma } from '@prisma/client';
import { chaveDoTerceiro, nomeDoTerceiro } from '@/domain/terceiro';

type ClienteBanco = Prisma.TransactionClient;

export type TerceiroGravado = { id: string; nome: string };

/**
 * O terceiro de um nome digitado: o que ja existe com a mesma chave — arquivado
 * inclusive, e entao desarquivado, porque alguem acabou de usa-lo —, ou um novo,
 * com o nome aparado.
 *
 * Um `upsert` pela chave, e nao "procura, e cria se nao achou": com duas pessoas
 * salvando o mesmo nome novo ao mesmo tempo, a segunda criacao violaria a chave
 * unica, e dentro de uma transacao do Postgres a violacao aborta a transacao
 * inteira — nao da para capturar e reler, como `configuracao.ts` faz fora de
 * transacao. O Prisma executa este upsert como `INSERT ... ON CONFLICT`,
 * atomico no banco.
 *
 * Recebe o cliente da transacao do lancamento: o terceiro nasce junto com ele,
 * ou nao nasce.
 */
export async function resolverTerceiro(db: ClienteBanco, nome: string): Promise<TerceiroGravado> {
  const limpo = nomeDoTerceiro(nome);
  const chave = chaveDoTerceiro(limpo);
  if (chave === '') throw new Error('Terceiro sem nome');

  return db.terceiro.upsert({
    where: { chave },
    create: { nome: limpo, chave },
    update: { arquivado: false },
    select: { id: true, nome: true },
  });
}

/**
 * O terceiro que ja existe com a chave do nome, sem criar nem desarquivar nada.
 * `null` quando o nome e novo ou vazio. A edicao usa para saber se salvar mudaria
 * alguma coisa antes de decidir escrever.
 */
export async function acharTerceiro(db: ClienteBanco, nome: string): Promise<TerceiroGravado | null> {
  const chave = chaveDoTerceiro(nome);
  if (chave === '') return null;
  return db.terceiro.findUnique({ where: { chave }, select: { id: true, nome: true } });
}
```

- [ ] **Passo 4: Os testes de banco**

`src/server/repositorios/terceiro.test.ts`. A guarda e a limpeza seguem, palavra por palavra, o
molde de `lancamento.test.ts` (leia o começo dele: `podeDestruir`, `exigirBancoLivre`,
`limpar`, `beforeAll`, `beforeEach`, `afterAll`):

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { chaveDoTerceiro } from '@/domain/terceiro';
import { prisma } from '../db';
import { criarLancamento, type EntradaLancamento } from './lancamento';
import { acharTerceiro, resolverTerceiro } from './terceiro';

// Este teste GRAVA e APAGA no banco apontado por DATABASE_URL. So roda pelo
// `npm run test:banco`, que aponta para a branch de teste do Neon.
const podeDestruir = process.env.TESTE_DESTRUTIVO === '1';

describe.skipIf(!podeDestruir)('terceiro no banco', () => {
  let bancoLiberado = false;
  let categoriaId: string;
  let membroId: string;

  /** Recusa banco com dado real. Roda uma vez, antes da primeira gravacao. */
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
    await prisma.parcela.deleteMany();
    await prisma.rateio.deleteMany();
    await prisma.lancamento.deleteMany();
    // Terceiro nao tem seed: no banco de teste, todo terceiro foi a suite que
    // criou. Depois dos lancamentos, que apontam para eles.
    await prisma.terceiro.deleteMany();
  }

  beforeAll(async () => {
    await exigirBancoLivre();
    categoriaId = (await prisma.categoria.findFirstOrThrow()).id;
    membroId = (await prisma.membro.findFirstOrThrow()).id;
  });

  beforeEach(async () => {
    await limpar();
  });

  afterAll(async () => {
    await limpar();
  });

  const entrada = (): EntradaLancamento => ({
    descricao: 'loja online',
    valorCentavos: 2500,
    origemValor: 'POR_PARCELA',
    dataCompra: '2026-08-01',
    numeroParcelas: 1,
    escopo: 'PESSOAL',
    contaId: 'conta-c6',
    categoriaId,
    membroId,
  });

  /**
   * Um reembolso como o codigo de antes gravava: marca ligada, nome em texto e
   * nenhum terceiro. Cria um lancamento comum e marca por fora, que e o estado
   * que a migration encontra em producao.
   */
  async function reembolsoAntigo(
    devedorNome: string | null,
    extras: { criadoEm?: Date; deletadoEm?: Date; comum?: boolean } = {},
  ): Promise<string> {
    const resultado = await criarLancamento(entrada());
    if (!resultado.ok) throw new Error(`criacao recusada: ${resultado.motivo}`);
    await prisma.lancamento.update({
      where: { id: resultado.id },
      data: {
        devedorNome,
        statusReembolso: extras.comum ? null : 'PENDENTE',
        ...(extras.criadoEm ? { criadoEm: extras.criadoEm } : {}),
        ...(extras.deletadoEm ? { deletadoEm: extras.deletadoEm } : {}),
      },
    });
    return resultado.id;
  }

  async function ligar(): Promise<number> {
    const [linha] = await prisma.$queryRaw<{ ligados: number }[]>`SELECT ligar_terceiros() AS ligados`;
    return linha?.ligados ?? -1;
  }

  const terceiroDe = async (id: string) =>
    (await prisma.lancamento.findUniqueOrThrow({ where: { id }, include: { terceiro: true } })).terceiro;

  describe('chave_terceiro', () => {
    it('da a mesma chave que chaveDoTerceiro', async () => {
      const nomes = [
        'Fulana',
        '  FULÂNA ',
        'Fulana\tde  Tal',
        'Fulana\u00a0de Tal',
        'Conceição',
        'Ciclana-João',
        '   ',
      ];
      for (const nome of nomes) {
        const [linha] = await prisma.$queryRaw<{ chave: string }[]>`SELECT chave_terceiro(${nome}) AS chave`;
        expect(linha?.chave, nome).toBe(chaveDoTerceiro(nome));
      }
    });
  });

  describe('ligar_terceiros', () => {
    it('junta as grafias pela chave e fica com a mais usada', async () => {
      const ids = [
        await reembolsoAntigo('fulana', { criadoEm: new Date('2026-01-01T12:00:00Z') }),
        await reembolsoAntigo('Fulana'),
        await reembolsoAntigo(' Fulana  '),
      ];

      expect(await ligar()).toBe(3);

      const terceiros = await prisma.terceiro.findMany();
      expect(terceiros).toHaveLength(1);
      expect(terceiros[0]?.nome).toBe('Fulana');
      expect(terceiros[0]?.chave).toBe('fulana');
      for (const id of ids) expect((await terceiroDe(id))?.id).toBe(terceiros[0]?.id);
    });

    it('no empate, fica com a grafia do lancamento mais antigo', async () => {
      await reembolsoAntigo('beltrana', { criadoEm: new Date('2026-02-01T12:00:00Z') });
      await reembolsoAntigo('Beltrana', { criadoEm: new Date('2026-01-01T12:00:00Z') });

      await ligar();

      expect((await prisma.terceiro.findFirstOrThrow()).nome).toBe('Beltrana');
    });

    it('liga tambem os da lixeira', async () => {
      const id = await reembolsoAntigo('Fulana', { deletadoEm: new Date() });

      await ligar();

      expect((await terceiroDe(id))?.nome).toBe('Fulana');
    });

    it('reusa o terceiro que ja existe com a chave, sem trocar o nome', async () => {
      const existente = await prisma.terceiro.create({ data: { nome: 'Fulana', chave: 'fulana' } });
      const id = await reembolsoAntigo('FULANA');

      expect(await ligar()).toBe(1);

      expect(await prisma.terceiro.count()).toBe(1);
      expect((await terceiroDe(id))?.id).toBe(existente.id);
      expect((await terceiroDe(id))?.nome).toBe('Fulana');
    });

    it('ignora reembolso sem nome e lancamento comum com nome', async () => {
      const semNome = await reembolsoAntigo(null);
      const soEspacos = await reembolsoAntigo('   ');
      const comum = await reembolsoAntigo('Ciclana', { comum: true });

      expect(await ligar()).toBe(0);

      expect(await prisma.terceiro.count()).toBe(0);
      for (const id of [semNome, soEspacos, comum]) expect(await terceiroDe(id)).toBeNull();
    });

    it('rodar de novo nao liga nada que ja esta ligado', async () => {
      await reembolsoAntigo('Fulana');
      expect(await ligar()).toBe(1);
      expect(await ligar()).toBe(0);
      expect(await prisma.terceiro.count()).toBe(1);
    });
  });

  describe('resolverTerceiro', () => {
    it('cria o terceiro de um nome novo, aparado, com a chave', async () => {
      const terceiro = await prisma.$transaction((tx) => resolverTerceiro(tx, '  Fulana   de Tal '));

      const salvo = await prisma.terceiro.findUniqueOrThrow({ where: { id: terceiro.id } });
      expect(salvo.nome).toBe('Fulana de Tal');
      expect(salvo.chave).toBe('fulana de tal');
      expect(salvo.arquivado).toBe(false);
    });

    it('reusa pela chave, com a grafia de quem nasceu primeiro', async () => {
      const primeiro = await prisma.$transaction((tx) => resolverTerceiro(tx, 'Fulana'));
      const segundo = await prisma.$transaction((tx) => resolverTerceiro(tx, 'fulána'));

      expect(segundo).toEqual(primeiro);
      expect(segundo.nome).toBe('Fulana');
      expect(await prisma.terceiro.count()).toBe(1);
    });

    it('desarquiva o terceiro arquivado que volta a ser usado', async () => {
      const arquivado = await prisma.terceiro.create({
        data: { nome: 'Beltrana', chave: 'beltrana', arquivado: true },
      });

      await prisma.$transaction((tx) => resolverTerceiro(tx, 'Beltrana'));

      expect((await prisma.terceiro.findUniqueOrThrow({ where: { id: arquivado.id } })).arquivado).toBe(false);
    });

    it('duas gravacoes do mesmo nome novo ao mesmo tempo dao um terceiro so', async () => {
      const [a, b] = await Promise.all([
        prisma.$transaction((tx) => resolverTerceiro(tx, 'Ciclana')),
        prisma.$transaction((tx) => resolverTerceiro(tx, 'ciclana')),
      ]);

      expect(a.id).toBe(b.id);
      expect(await prisma.terceiro.count()).toBe(1);
    });

    it('recusa nome vazio', async () => {
      await expect(prisma.$transaction((tx) => resolverTerceiro(tx, '   '))).rejects.toThrow('Terceiro sem nome');
    });
  });

  describe('acharTerceiro', () => {
    it('acha pela chave sem criar, e devolve null para nome novo ou vazio', async () => {
      const existente = await prisma.terceiro.create({ data: { nome: 'Fulana', chave: 'fulana' } });

      expect(await prisma.$transaction((tx) => acharTerceiro(tx, ' FULÁNA '))).toEqual({
        id: existente.id,
        nome: 'Fulana',
      });
      expect(await prisma.$transaction((tx) => acharTerceiro(tx, 'Ciclana'))).toBeNull();
      expect(await prisma.$transaction((tx) => acharTerceiro(tx, '  '))).toBeNull();
      expect(await prisma.terceiro.count()).toBe(1);
    });
  });
});
```

- [ ] **Passo 5: Rodar a suíte de banco**

Run: `npm run test:banco`
Expected: o runner aplica a migration na branch de teste ("Applying migration
`20261210120000_terceiros`") e a suíte passa inteira, com os 13 testes novos de
`terceiro.test.ts`. Rode também `npx tsc --noEmit` e `npm test` (sem banco: os testes novos
ficam *skipped*).

Se um teste de `chave_terceiro` divergir de `chaveDoTerceiro`, **não** mude o teste: ache qual
passo das duas regras difere e iguale a função SQL à do domínio.

**Atenção:** depois que o runner aplica a migration na branch de teste, editar o
`migration.sql` não a reaplica — o `migrate deploy` pula migration já registrada. Se a função SQL
precisar de correção depois da primeira rodada, pare e avise: não apague registro de migration
nem rode SQL na branch por conta própria.

- [ ] **Passo 6: Commit**

```bash
git add prisma/schema.prisma prisma/migrations/20261210120000_terceiros src/server/repositorios/terceiro.ts src/server/repositorios/terceiro.test.ts
git commit -m "Cria o cadastro de terceiros e liga a ele os nomes ja digitados

O nome de quem vai devolver era texto livre, e somar por texto juntava
errado. A migration so acrescenta: o codigo no ar continua com o texto, e
a ligacao dos nomes de hoje mora numa funcao do banco que o bloco 3 chama
de novo antes de apagar a coluna.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 3: O nome lido do cadastro

**Arquivos:**
- Modificar: `src/server/repositorios/resumo.ts`
- Modificar: `src/domain/busca.ts`, `src/domain/busca.test.ts`, `src/server/repositorios/busca.ts`
- Modificar: `src/components/despesas/descricao-da-linha.ts`, `src/components/despesas/descricao-da-linha.test.ts`
- Modificar: `src/components/despesas/resultados-busca.tsx`, `src/components/resumo/secao-a-receber.tsx`,
  `src/components/despesas/painel-lancamento.tsx`

**Interfaces:**
- Consome: a relação `Lancamento.terceiro` (Tarefa 2).
- Produz:
  - `LinhaGrade.terceiroNome: string | null` (sai `devedorNome`)
  - `LinhaAReceber.terceiroId: string | null` e `LinhaAReceber.terceiroNome: string | null`
    (sai `devedorNome`). `LinhaAReceber` satisfaz `LinhaParaAgrupar` da Tarefa 1.
  - `CandidatoDaBusca.terceiroNome: string | null` e `ItemDaBusca.terceiroNome: string | null`
    (sai `devedorNome`)
  - `descricaoDaLinha(linha: { descricao: string; ehReembolso: boolean; terceiroNome: string | null }): string`

- [ ] **Passo 1: Os testes puros, que falham**

Em `src/components/despesas/descricao-da-linha.test.ts`, troque toda ocorrência da chave
`devedorNome` por `terceiroNome` — são cinco, nos quatro casos. Nada mais muda.

Em `src/domain/busca.test.ts`, no `candidato` do topo troque `devedorNome: null` por
`terceiroNome: null`, e no caso `'procura tambem no nome do terceiro'` troque
`devedorNome: 'Joana'` por `terceiroNome: 'Fulana'`, e as duas buscas por `'fulana'` e
`'ingresso fulana'`:

```ts
  it('procura tambem no nome do terceiro', () => {
    const c = candidato({ descricao: 'Ingresso show', terceiroNome: 'Fulana' });
    expect(acha('fulana', c)).toBe(true);
    expect(acha('ingresso fulana', c)).toBe(true);
```

(mantenha o resto do caso como está). Run: `npx tsc --noEmit`.
Expected: erros de tipo nos dois arquivos de teste (`terceiroNome` não existe).

- [ ] **Passo 2: A busca e a descrição da linha**

Em `src/domain/busca.ts`, no tipo `CandidatoDaBusca`, troque `devedorNome: string | null;` por:

```ts
  /** O nome do terceiro do cadastro, quando o lancamento e reembolso e tem um. */
  terceiroNome: string | null;
```

e em `casaPorTexto` troque `candidato.devedorNome` por `candidato.terceiroNome`.

`src/components/despesas/descricao-da-linha.ts` inteiro:

```ts
type LinhaComTerceiro = { descricao: string; ehReembolso: boolean; terceiroNome: string | null };

/**
 * A descricao que a grade mostra: a gravada, mais o nome do terceiro quando o
 * lancamento e de terceiro e tem um — "presente 03/10 - Fulana".
 *
 * So exibicao: a descricao gravada nao muda, e o painel de edicao continua
 * mostrando descricao e terceiro nos seus campos. O nome vem do cadastro de
 * terceiros, entao renomear em Configuracoes muda a linha.
 */
export function descricaoDaLinha(linha: LinhaComTerceiro): string {
  const nome = linha.ehReembolso ? linha.terceiroNome?.trim() : '';
  return nome ? `${linha.descricao} - ${nome}` : linha.descricao;
}
```

- [ ] **Passo 3: Rodar os testes puros**

Run: `npx vitest run src/components/despesas/descricao-da-linha.test.ts src/domain/busca.test.ts`
Expected: PASS.

- [ ] **Passo 4: As leituras do Resumo**

Em `src/server/repositorios/resumo.ts`:

No tipo `LinhaGrade`, troque o par comentário + `devedorNome: string | null;` por:

```ts
  /**
   * O nome do terceiro do cadastro. Null em lancamento comum e em reembolso
   * antigo, gravado antes de o terceiro ser obrigatorio, sem nome.
   */
  terceiroNome: string | null;
```

Em `carregarLinhasDaGrade`, no `include` do lançamento acrescente
`terceiro: { select: { nome: true } },` e no `map` troque
`devedorNome: p.lancamento.devedorNome,` por
`terceiroNome: p.lancamento.terceiro?.nome ?? null,`.

No tipo `LinhaAReceber`, troque o par comentário + `devedorNome: string | null;` por:

```ts
  /** O terceiro que vai devolver. `null` em reembolso antigo sem terceiro. */
  terceiroId: string | null;
  terceiroNome: string | null;
```

Em `carregarReembolsosDaCompetencia`, no `select` do lançamento troque `devedorNome: true,` por
`terceiroId: true,` e `terceiro: { select: { nome: true } },`; no `map` troque
`devedorNome: p.lancamento.devedorNome,` por:

```ts
    terceiroId: p.lancamento.terceiroId,
    terceiroNome: p.lancamento.terceiro?.nome ?? null,
```

- [ ] **Passo 5: A busca no banco**

Em `src/server/repositorios/busca.ts`:
- no tipo `ItemDaBusca`, `devedorNome: string | null;` vira `terceiroNome: string | null;`;
- no `select`, `devedorNome: true,` vira `terceiro: { select: { nome: true } },`;
- o filtro passa a montar o candidato explicitamente:

```ts
  const encontrados = lancamentos.filter((l) =>
    correspondeABusca(busca, {
      descricao: l.descricao,
      terceiroNome: l.terceiro?.nome ?? null,
      parcelas: l.parcelas,
    }),
  );
```

- no `map` do resultado, `devedorNome: l.devedorNome,` vira
  `terceiroNome: l.terceiro?.nome ?? null,`.

- [ ] **Passo 6: As telas que liam o texto**

- `src/components/despesas/resultados-busca.tsx`: as duas ocorrências de `item.devedorNome`
  viram `item.terceiroNome` (o selo continua *a receber de ‹nome›*).
- `src/components/resumo/secao-a-receber.tsx`: `linha.devedorNome` vira `linha.terceiroNome`,
  nas duas ocorrências (o agrupamento é a Tarefa 6).
- `src/components/despesas/painel-lancamento.tsx`, só o que lê a linha:
  - em `camposDaLinha`, `linha.devedorNome` vira `linha.terceiroNome`, nas duas ocorrências da
    linha `...(linha.ehReembolso && linha.devedorNome ? { devedorNome: linha.devedorNome } : {})`
    — a chave do objeto continua `devedorNome` até a Tarefa 4:
    `...(linha.ehReembolso && linha.terceiroNome ? { devedorNome: linha.terceiroNome } : {}),`
  - no campo *Quem vai devolver*, `defaultValue={editando?.linha.devedorNome ?? ''}` vira
    `defaultValue={editando?.linha.terceiroNome ?? ''}`.

Run: `npx tsc --noEmit` e `npm run lint`.
Expected: sem erro. `grep -rn "devedorNome" src` só deve achar `lancamento.ts`,
`lancamento.test.ts`, `actions/lancamento.ts` e o `CamposComuns`/envio do painel — o lado da
gravação, que é a Tarefa 4.

- [ ] **Passo 7: Rodar as suítes**

Run: `npm test` e `npm run test:banco`.
Expected: tudo passa. Os testes de banco que criam reembolso ainda gravam pelo texto (o
repositório muda na Tarefa 4) e não leem `devedorNome` da grade.

- [ ] **Passo 8: Commit**

```bash
git add src/server/repositorios/resumo.ts src/domain/busca.ts src/domain/busca.test.ts src/server/repositorios/busca.ts src/components/despesas/descricao-da-linha.ts src/components/despesas/descricao-da-linha.test.ts src/components/despesas/resultados-busca.tsx src/components/resumo/secao-a-receber.tsx src/components/despesas/painel-lancamento.tsx
git commit -m "Le o nome do terceiro do cadastro na grade, no A receber e na busca

Com o nome vindo do cadastro, renomear um terceiro muda todas as telas de
uma vez, e o texto antigo deixa de ser lido antes de deixar de ser gravado.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 4: A gravação resolve o terceiro

**Arquivos:**
- Modificar: `src/server/repositorios/lancamento.ts`, `src/server/repositorios/lancamento.test.ts`
- Modificar: `src/server/actions/lancamento.ts`
- Modificar: `src/components/despesas/painel-lancamento.tsx` (só o envio)
- Modificar: `scripts/dados-ficticios.ts`

**Interfaces:**
- Consome: `resolverTerceiro`, `acharTerceiro` (Tarefa 2); `nomeDoTerceiro`,
  `MAXIMO_DO_NOME_DO_TERCEIRO` (Tarefa 1); `carregarLinhasDaGrade`,
  `carregarReembolsosDaCompetencia` com `terceiroNome`/`terceiroId` (Tarefa 3).
- Produz:
  - `EntradaLancamento.terceiroNome?: string | undefined` (sai `devedorNome`). Obrigatório com
    `ehReembolso`, fora de *só esta*: sem ele a gravação **lança**
    `Error('Reembolso sem terceiro: diga quem vai devolver.')`.
  - O esquema da action aceita `terceiroNome` (sai `devedorNome`).
  - Lançamento de reembolso gravado com `terceiroId` e `devedorNome = nome do terceiro`.

- [ ] **Passo 1: Os testes, que falham**

Em `src/server/repositorios/lancamento.test.ts`:

1. No `limpar()`, depois de `await prisma.lancamento.deleteMany();`, acrescente:

```ts
    // Terceiro nao tem seed: no banco de teste, todo terceiro foi a suite que
    // criou. Depois dos lancamentos, que apontam para eles.
    await prisma.terceiro.deleteMany();
```

2. Em toda a suíte, `devedorNome: 'Tia Cida'` vira `terceiroNome: 'Tia Cida'`, e todo objeto de
   entrada com `ehReembolso: true` **sem** nome ganha `terceiroNome: 'Tia Cida'` (procure por
   `ehReembolso: true`; são 12 ocorrências). Sem isso esses casos passam a lançar.

3. Substitua os três primeiros casos de reembolso (`'grava a marca de reembolso e o nome de quem
   vai devolver'`, `'nao grava nome de devedor quando a marca esta desligada'` e `'limpa o
   devedor ao desligar a marca numa edicao'`) por estes, e acrescente os novos logo depois deles:

```ts
  const comTerceiro = async (id: string) =>
    prisma.lancamento.findUniqueOrThrow({ where: { id }, include: { terceiro: true } });

  it('liga o reembolso a um terceiro novo, com o nome aparado, e grava o texto junto', async () => {
    const id = await criarOk({ ...entrada(), ehReembolso: true, terceiroNome: '  Tia   Cida  ' });

    const salvo = await comTerceiro(id);
    expect(salvo.statusReembolso).toBe('PENDENTE');
    expect(salvo.terceiro?.nome).toBe('Tia Cida');
    expect(salvo.terceiro?.chave).toBe('tia cida');
    // O texto vai junto so para a volta ao deploy anterior (spec 4.3).
    expect(salvo.devedorNome).toBe('Tia Cida');
  });

  it('reusa o terceiro de outra grafia do mesmo nome', async () => {
    const primeiro = await criarOk({ ...entrada(), ehReembolso: true, terceiroNome: 'Tia Cida' });
    const segundo = await criarOk({ ...entrada(), ehReembolso: true, terceiroNome: 'tia cída' });

    expect((await comTerceiro(segundo)).terceiroId).toBe((await comTerceiro(primeiro)).terceiroId);
    expect((await comTerceiro(segundo)).devedorNome).toBe('Tia Cida');
    expect(await prisma.terceiro.count()).toBe(1);
  });

  it('desarquiva o terceiro arquivado que volta a ser usado', async () => {
    const arquivado = await prisma.terceiro.create({
      data: { nome: 'Beltrana', chave: 'beltrana', arquivado: true },
    });

    const id = await criarOk({ ...entrada(), ehReembolso: true, terceiroNome: 'Beltrana' });

    expect((await comTerceiro(id)).terceiroId).toBe(arquivado.id);
    expect((await prisma.terceiro.findUniqueOrThrow({ where: { id: arquivado.id } })).arquivado).toBe(false);
  });

  it('recusa reembolso sem terceiro, sem gravar nada', async () => {
    await expect(
      criarLancamento({ ...entrada(), ehReembolso: true, terceiroNome: '   ' }),
    ).rejects.toThrow('Reembolso sem terceiro');

    expect(await prisma.lancamento.count()).toBe(0);
  });

  it('nao cria terceiro quando a fatura travada recusa o lancamento', async () => {
    await travarFatura('2026-08');

    const resultado = await criarLancamento({ ...entrada(), ehReembolso: true, terceiroNome: 'Ciclana' });

    expect(resultado.ok).toBe(false);
    expect(await prisma.terceiro.count()).toBe(0);
  });

  it('ignora o terceiro quando a marca esta desligada', async () => {
    const id = await criarOk({ ...entrada(), terceiroNome: 'Tia Cida' });

    const salvo = await comTerceiro(id);
    expect(salvo.statusReembolso).toBeNull();
    expect(salvo.terceiroId).toBeNull();
    expect(salvo.devedorNome).toBeNull();
    expect(await prisma.terceiro.count()).toBe(0);
  });

  it('desfaz a ligacao ao desligar a marca numa edicao, e o terceiro fica no cadastro', async () => {
    const id = await criarOk({ ...entrada(), ehReembolso: true, terceiroNome: 'Tia Cida' });

    const resultado = await editarLancamento(id, 1, { ...entrada(), ehReembolso: false });
    expect(resultado.ok).toBe(true);

    const salvo = await comTerceiro(id);
    expect(salvo.statusReembolso).toBeNull();
    // Sem isto, o terceiro ficaria pendurado num lancamento comum e
    // reapareceria do nada se alguem religasse a marca.
    expect(salvo.terceiroId).toBeNull();
    expect(salvo.devedorNome).toBeNull();
    expect(await prisma.terceiro.count()).toBe(1);
  });

  it('a grade e o A receber leem o nome do cadastro', async () => {
    const id = await criarOk({ ...entrada(), ehReembolso: true, terceiroNome: 'Tia Cida' });
    const salvo = await comTerceiro(id);
    const competencia = (await linhasDe(id))[0]?.competencia ?? '';

    const naGrade = (await carregarLinhasDaGrade(competencia)).find((l) => l.lancamentoId === id);
    expect(naGrade?.terceiroNome).toBe('Tia Cida');

    const aReceber = (await carregarReembolsosDaCompetencia(competencia)).find((l) => l.lancamentoId === id);
    expect(aReceber?.terceiroId).toBe(salvo.terceiroId);
    expect(aReceber?.terceiroNome).toBe('Tia Cida');
  });

  it('so esta mantem o terceiro do original sem pedir o nome', async () => {
    const id = await criarOk({ ...entrada(), numeroParcelas: 3, ehReembolso: true, terceiroNome: 'Tia Cida' });
    const { terceiroId } = await comTerceiro(id);

    // Sem `terceiroNome`, como o painel manda com o campo desabilitado.
    const resultado = await editarLancamento(
      id,
      1,
      { ...entrada(), numeroParcelas: 3, valorCentavos: 2600 },
      'SO_ESTA',
      2,
    );
    expect(resultado.ok).toBe(true);

    const pedacos = await prisma.lancamento.findMany();
    expect(pedacos).toHaveLength(3);
    for (const pedaco of pedacos) expect(pedaco.terceiroId).toBe(terceiroId);
  });

  it('so esta muda o valor de um reembolso antigo sem terceiro sem exigir o nome', async () => {
    const id = await criarOk({ ...entrada(), numeroParcelas: 3, ehReembolso: true, terceiroNome: 'Tia Cida' });
    // O reembolso de antes do terceiro obrigatorio: marca ligada, terceiro nenhum.
    await prisma.lancamento.update({ where: { id }, data: { terceiroId: null, devedorNome: null } });

    const resultado = await editarLancamento(
      id,
      1,
      { ...entrada(), numeroParcelas: 3, valorCentavos: 2600 },
      'SO_ESTA',
      2,
    );
    expect(resultado.ok).toBe(true);

    const pedacos = await prisma.lancamento.findMany();
    expect(pedacos).toHaveLength(3);
    for (const pedaco of pedacos) {
      expect(pedaco.statusReembolso).toBe('PENDENTE');
      expect(pedaco.terceiroId).toBeNull();
    }
  });

  it('dividir um reembolso leva o terceiro para os pedacos', async () => {
    const id = await criarOk({ ...entrada(), numeroParcelas: 3, ehReembolso: true, terceiroNome: 'Tia Cida' });
    const { terceiroId } = await comTerceiro(id);

    expect((await excluirLancamento(id, 1, 'SO_ESTA', 2)).ok).toBe(true);

    const pedacos = await prisma.lancamento.findMany();
    expect(pedacos).toHaveLength(3);
    for (const pedaco of pedacos) expect(pedaco.terceiroId).toBe(terceiroId);
  });
```

`excluirLancamento` e `carregarReembolsosDaCompetencia` já estão importados; acrescente
`carregarLinhasDaGrade` ao import de `./resumo`. `criarOk`, `travarFatura` e `linhasDe` são
helpers do próprio arquivo.

4. Perto do caso `'salvar esta e as seguintes sem mudar nada nao divide a compra'` (que agora leva
`terceiroNome: 'Tia Cida'`), acrescente:

```ts
  it('sem mudar nada nao divide, mesmo com o texto antigo em outra grafia', async () => {
    const reembolso = {
      ...entrada(),
      numeroParcelas: 4,
      competenciaManual: '2026-10',
      ehReembolso: true,
      terceiroNome: 'Tia Cida',
    };
    const id = await criarOk(reembolso);
    // Um lancamento migrado guarda a grafia que tinha; o terceiro ficou com a
    // mais usada. Quem diz se o terceiro mudou e o id, nao o texto.
    await prisma.lancamento.update({ where: { id }, data: { devedorNome: 'tia cida' } });
    const antes = await fotografia();

    const resultado = await editarLancamento(id, 1, reembolso, 'ESTA_E_SEGUINTES', 3);

    expect(resultado).toEqual({ ok: true });
    expect(await fotografia()).toEqual(antes);
  });
```

Run: `npx tsc --noEmit`.
Expected: erros de tipo — `terceiroNome` não existe em `EntradaLancamento`.

- [ ] **Passo 2: A gravação**

Em `src/server/repositorios/lancamento.ts`:

1. Imports: acrescente

```ts
import { nomeDoTerceiro } from '@/domain/terceiro';
import { acharTerceiro, resolverTerceiro } from './terceiro';
```

2. Em `EntradaLancamento`, troque o par comentário + `devedorNome?: string | undefined;` por:

```ts
  /**
   * Quem vai devolver, como a pessoa digitou. Obrigatorio com `ehReembolso`; a
   * gravacao o resolve num terceiro do cadastro, criando-o se o nome e novo
   * (`resolverTerceiro`). Sem `ehReembolso`, e ignorado.
   */
  terceiroNome?: string | undefined;
```

3. Substitua a função `camposDeReembolso` inteira (com o comentário dela) por:

```ts
/**
 * O terceiro ja resolvido para a gravacao: o id que o lancamento aponta, e o
 * texto que vai junto em `devedorNome`. O codigo nao le mais esse texto; ele e
 * gravado so para a volta ao deploy anterior continuar mostrando os nomes, ate
 * a coluna sair no bloco 3 (spec 4.3).
 */
type TerceiroResolvido = { terceiroId: string | null; devedorNome: string | null };

const SEM_TERCEIRO: TerceiroResolvido = { terceiroId: null, devedorNome: null };

/** O terceiro que o lancamento ja tem — o que "so esta" e os pedacos copiam, nulo inclusive. */
function terceiroDoOriginal(original: { terceiroId: string | null; devedorNome: string | null }): TerceiroResolvido {
  return { terceiroId: original.terceiroId, devedorNome: original.devedorNome };
}

/**
 * Os campos de reembolso, prontos para o Prisma.
 *
 * `statusReembolso` nulo e o que significa "nao e reembolso" — e o que
 * `carregarParcelasDaCompetencia` testa. O terceiro so sobrevive junto com o
 * status: desligar a marca e deixar a ligacao gravada produziria um lancamento
 * comum apontando para quem devia, que reapareceria do nada se alguem
 * religasse a marca.
 *
 * Sempre PENDENTE, nunca RECEBIDO: se ja devolveram e por parcela
 * (`Parcela.reembolsoRecebido`), e quem preserva isso na edicao sao
 * as marcas que `marcasDe` carrega para `gravarParcelas`.
 */
function camposDeReembolso(ehReembolso: boolean, terceiro: TerceiroResolvido) {
  if (!ehReembolso) return { statusReembolso: null, ...SEM_TERCEIRO };
  return { statusReembolso: 'PENDENTE' as const, ...terceiro };
}

/**
 * O terceiro da entrada, criado se o nome e novo — ver `resolverTerceiro`.
 * Escreve no banco: so chame depois de todas as recusas da gravacao, para uma
 * fatura travada nao deixar terceiro orfao no cadastro.
 */
async function terceiroDaEntrada(db: ClienteBanco, entrada: EntradaLancamento): Promise<TerceiroResolvido> {
  if (!entrada.ehReembolso) return SEM_TERCEIRO;
  const nome = nomeDoTerceiro(entrada.terceiroNome ?? '');
  if (nome === '') throw new Error('Reembolso sem terceiro: diga quem vai devolver.');
  const terceiro = await resolverTerceiro(db, nome);
  return { terceiroId: terceiro.id, devedorNome: terceiro.nome };
}

/**
 * O terceiro que a entrada apontaria, SEM criar nada: o que ja existe com a
 * chave do nome, ou `null` quando o nome e novo ou vazio — e entao a edicao
 * certamente muda alguma coisa. Serve a `semMudanca`, que decide antes das
 * recusas.
 */
async function terceiroPrevisto(db: ClienteBanco, entrada: EntradaLancamento): Promise<TerceiroResolvido | null> {
  if (!entrada.ehReembolso) return SEM_TERCEIRO;
  const achado = await acharTerceiro(db, entrada.terceiroNome ?? '');
  return achado ? { terceiroId: achado.id, devedorNome: achado.nome } : null;
}
```

4. `camposGravaveis` passa a receber o terceiro:

```ts
/** Os campos do lancamento que a tela escreve, prontos para o Prisma. */
function camposGravaveis(entrada: EntradaLancamento, terceiro: TerceiroResolvido) {
  return {
    descricao: entrada.descricao,
    valorCentavos: entrada.valorCentavos,
    origemValor: entrada.origemValor,
    dataCompra: entrada.dataCompra,
    numeroParcelas: entrada.numeroParcelas,
    escopo: entrada.escopo,
    contaId: entrada.contaId,
    categoriaId: entrada.categoriaId,
    membroId: entrada.escopo === 'PESSOAL' ? (entrada.membroId ?? null) : null,
    ...camposDeReembolso(entrada.ehReembolso === true, terceiro),
  };
}
```

5. Em `separar`, no `data` do `create`, a linha `devedorNome: original.devedorNome,` ganha a
   vizinha `terceiroId: original.terceiroId,`.

6. `semMudanca` recebe o terceiro e deixa `devedorNome` fora da comparação. Assinatura e
   início:

```ts
function semMudanca(
  original: Original,
  efetiva: EntradaLancamento,
  terceiro: TerceiroResolvido,
  alcance: Faixa,
  faixaNova: Faixa,
  saem: readonly LinhaComparavel[],
  entram: readonly LinhaComparavel[],
): boolean {
  if (faixaNova.inicial !== alcance.inicial || faixaNova.final !== alcance.final) return false;

  const campos = camposGravaveis(efetiva, terceiro);
  // `devedorNome` fica de fora: e copia do nome do terceiro, gravada so para a
  // volta ao deploy anterior, e um lancamento migrado guarda a grafia que
  // tinha. Quem diz se o terceiro mudou e o `terceiroId`.
  const chaves = (Object.keys(campos) as (keyof typeof campos)[]).filter((chave) => chave !== 'devedorNome');
  if (!chaves.every((chave) => campos[chave] === original[chave])) return false;
```

(o resto da função fica igual). No comentário acima dela, depois de "campo novo ali entra na
comparação sem ninguém lembrar.", acrescente: "A exceção é `devedorNome`, explicada no corpo."

7. Em `soOValor`, apague a linha `devedorNome: original.devedorNome ?? undefined,`.

8. Em `criarLancamento`, depois do `if (travada) return recusa(travada);` e antes do
   `tx.lancamento.create`, acrescente:

```ts
    // Depois da recusa da trava: o terceiro novo nasce com o lancamento, ou nao nasce.
    const terceiro = await terceiroDaEntrada(tx, entrada);
```

   e no `data`, `...camposGravaveis(entrada),` vira `...camposGravaveis(entrada, terceiro),`.

9. Em `editarLancamento`:
   - troque `const efetiva = alcance === 'SO_ESTA' ? soOValor(original, k, entrada.valorCentavos) : entrada;` por:

```ts
    const soEsta = alcance === 'SO_ESTA';
    const efetiva = soEsta ? soOValor(original, k, entrada.valorCentavos) : entrada;
```

   - antes do `if (plano.tipo === 'DIVIDIR' && semMudanca(...))`, acrescente:

```ts
    // "So esta" copia o terceiro do original, nulo inclusive: o campo nem e
    // editavel ali, e exigir o nome travaria o valor de um reembolso antigo.
    const previsto = soEsta ? terceiroDoOriginal(original) : await terceiroPrevisto(tx, efetiva);
```

   - a condição vira
     `if (plano.tipo === 'DIVIDIR' && previsto !== null && semMudanca(original, efetiva, previsto, plano.alcance, faixaNova, saem, entram)) {`
   - depois do `if (travada) return recusa(travada);`, acrescente:

```ts
    // Depois das recusas, como na criacao. Um conflito de versao no
    // `updateMany` logo abaixo ainda pode deixar um terceiro novo no cadastro:
    // e a corrida entre a leitura e a escrita, rara, e a nova tentativa o reusa.
    const terceiro = soEsta ? terceiroDoOriginal(original) : await terceiroDaEntrada(tx, efetiva);
```

   - as duas chamadas `camposGravaveis(efetiva)` (no `updateMany` do caminho `NO_LUGAR` e no
     `create` do pedaço novo) viram `camposGravaveis(efetiva, terceiro)`.

10. Atualize o comentário de `soOValor` se ele citar o devedor.

- [ ] **Passo 3: A action e o envio do painel**

Em `src/server/actions/lancamento.ts`, troque a linha
`devedorNome: z.string().trim().max(80).optional(),` por
`terceiroNome: z.string().trim().max(MAXIMO_DO_NOME_DO_TERCEIRO).optional(),` e importe
`MAXIMO_DO_NOME_DO_TERCEIRO` de `@/domain/terceiro`. A obrigatoriedade **não** entra no esquema:
o esquema é o mesmo de criar e de editar, e em *só esta* o reembolso antigo sem terceiro é
válido. Quem recusa é o repositório.

Em `src/components/despesas/painel-lancamento.tsx`:
- no tipo `CamposComuns`, `devedorNome?: string;` vira `terceiroNome?: string;`;
- em `camposDaLinha`, a linha vira
  `...(linha.ehReembolso && linha.terceiroNome ? { terceiroNome: linha.terceiroNome } : {}),`;
- em `enviar`, a linha do devedor e o comentário dela viram:

```ts
            // O nome so viaja junto com a marca ligada. Desligar e salvar tem que
            // desfazer a ligacao no banco, nao deixa-la pendurada num lancamento comum.
            ...(ehReembolso ? { terceiroNome: String(dados.get('terceiroNome') ?? '') } : {}),
```

- no campo *Quem vai devolver*, `name="devedorNome"` vira `name="terceiroNome"`, e o
  `id`/`htmlFor` `campo-devedor` vira `campo-terceiro`. O resto do campo é a Tarefa 5.

- [ ] **Passo 4: Os dados fictícios**

Em `scripts/dados-ficticios.ts`, na montagem de `entrada` dentro do `for`, acrescente como
última propriedade:

```ts
      ...(s.reembolso ? { ehReembolso: true, terceiroNome: s.reembolso } : {}),
```

e apague o bloco `if (s.reembolso) { await prisma.lancamento.update(...) }` logo depois do
`ids.push(resultado.id);` — a marca agora vai pela gravação, como na tela.

- [ ] **Passo 5: Rodar**

Run: `npx tsc --noEmit`, `npm run lint`, `npm test` e `npm run test:banco`.
Expected: tudo passa. `grep -rn "devedorNome" src` só acha `lancamento.ts` (a gravação do texto,
`separar` e o comentário de `semMudanca`) e `lancamento.test.ts`.

- [ ] **Passo 6: Commit**

```bash
git add src/server/repositorios/lancamento.ts src/server/repositorios/lancamento.test.ts src/server/actions/lancamento.ts src/components/despesas/painel-lancamento.tsx scripts/dados-ficticios.ts
git commit -m "Liga cada reembolso gravado a um terceiro do cadastro

O nome digitado vira um terceiro pela chave, criado so depois das recusas
para uma fatura travada nao deixar orfao, e o reembolso passa a exigir
quem vai devolver. So esta continua copiando o terceiro do original, para
o reembolso antigo sem nome nao travar a edicao do valor.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 5: O campo com sugestões no painel

**Arquivos:**
- Modificar: `src/app/(app)/despesas/page.tsx`
- Modificar: `src/components/despesas/grade-lancamentos.tsx`
- Modificar: `src/components/despesas/painel-lancamento.tsx`

**Interfaces:**
- Consome: `situacaoDoNome`, `SituacaoDoNome`, `nomeDoTerceiro`,
  `MAXIMO_DO_NOME_DO_TERCEIRO` (Tarefa 1); o campo `terceiroNome` do envio (Tarefa 4).
- Produz: a prop `terceiros: { id: string; nome: string; arquivado: boolean }[]` em
  `GradeLancamentos` e `PainelLancamento`.

Sem teste automático: a regra do aviso é `situacaoDoNome`, já testada na Tarefa 1, e a tela é
conferida pelo usuário (Tarefa 8, roteiro).

- [ ] **Passo 1: A página carrega os terceiros**

Em `src/app/(app)/despesas/page.tsx`, no `Promise.all`, acrescente um nono item, e `terceiros`
no fim da desestruturação:

```ts
      // Para o campo de terceiro do painel: as sugestoes (so os nao arquivados,
      // o painel filtra) e o aviso de nome novo ou arquivado, que precisa dos
      // arquivados tambem. Com termo, o painel nao abre — nao carrega.
      buscando
        ? Promise.resolve([])
        : prisma.terceiro.findMany({ orderBy: { nome: 'asc' }, select: { id: true, nome: true, arquivado: true } }),
```

e passe `terceiros={terceiros}` à `GradeLancamentos`.

- [ ] **Passo 2: A grade repassa ao painel**

Em `src/components/despesas/grade-lancamentos.tsx`:
- um tipo `type Terceiro = { id: string; nome: string; arquivado: boolean };` junto dos outros;
- em `Props`, depois de `categorias`:

```ts
  /** TODOS os terceiros, arquivados incluidos: o painel sugere so os ativos e avisa quando o nome digitado e de um arquivado. */
  terceiros: Terceiro[];
```

- desestruture `terceiros` e passe `terceiros={terceiros}` ao `PainelLancamento`.

- [ ] **Passo 3: O painel recebe a lista**

Em `src/components/despesas/painel-lancamento.tsx`:
- import: `import { MAXIMO_DO_NOME_DO_TERCEIRO, nomeDoTerceiro, situacaoDoNome, type SituacaoDoNome } from '@/domain/terceiro';`
- um tipo `type Terceiro = { id: string; nome: string; arquivado: boolean };` junto de
  `Categoria`;
- `terceiros: Terceiro[];` em `FormularioProps` e em `Props`, depois de `categorias`, e o
  repasse `terceiros={terceiros}` de `PainelLancamento` para `Formulario` (procure onde
  `categorias={categorias}` é repassado e faça igual).
- logo acima de `function Formulario`, as frases do aviso:

```ts
/** O aviso abaixo do campo de terceiro. So o que muda alguma coisa ao salvar tem frase. */
const AVISO_DO_TERCEIRO: Partial<Record<SituacaoDoNome, string>> = {
  NOVO: 'Novo: será cadastrado ao salvar.',
  ARQUIVADO: 'Arquivado: volta para a lista ao salvar.',
};
```

- [ ] **Passo 4: O estado do que foi digitado**

Dentro de `Formulario`, logo depois do `useState` de `ehReembolso`:

```ts
  /**
   * O que esta digitado no campo de terceiro, so para o aviso de nome novo ou
   * arquivado. O campo continua NAO controlado: este estado acompanha o
   * `onInput`, e nunca volta para o campo (docs/decisoes.md, "O seletor de
   * categoria e controlado, e so ele").
   */
  const [terceiroDigitado, setTerceiroDigitado] = useState(editando?.linha.terceiroNome ?? '');
```

Em `alternarReembolso`, acrescente no começo da função:

```ts
    // Ligar remonta o campo com o valor gravado; o aviso tem que partir dele,
    // e nao do que estava digitado antes de desligar.
    if (ligado) setTerceiroDigitado(editando?.linha.terceiroNome ?? '');
```

Depois de `const categoriaTerceiros = ...`, as duas derivações:

```ts
  // Ordem alfabetica de gente, e nao a do banco: a collation do Postgres pode
  // mandar minuscula e acento para o fim.
  const terceirosSugeridos = terceiros
    .filter((t) => !t.arquivado)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }));
  // Em "so esta" o campo esta desabilitado e o terceiro vem do original: nao ha o que avisar.
  const avisoDoTerceiro = soValor ? null : (AVISO_DO_TERCEIRO[situacaoDoNome(terceiroDigitado, terceiros)] ?? null);
```

- [ ] **Passo 5: A obrigatoriedade na tela**

Em `enviar`, logo depois do bloco `try { valorCentavos = reaisParaCentavos(...) } catch { ... }`:

```ts
    // O servidor recusa tambem, mas com um erro que em producao chega sem
    // mensagem. Em "so esta" o terceiro vem do original, e reembolso antigo sem
    // terceiro e valido ali.
    if (ehReembolso && !soValor && nomeDoTerceiro(String(dados.get('terceiroNome') ?? '')) === '') {
      setErro('Diga quem vai devolver.');
      document.getElementById('campo-terceiro')?.focus();
      return;
    }
```

- [ ] **Passo 6: O campo**

Substitua o bloco `{ehReembolso && ( ... )}` do campo *Quem vai devolver* inteiro por:

```tsx
          {ehReembolso && (
            <div className="space-y-1.5">
              <Label htmlFor="campo-terceiro" className="text-xs font-normal text-tinta-fraca">
                Quem vai devolver
              </Label>
              {/* Nao controlado, como os demais campos de texto: o `key` so
                  existe para o campo reler o valor gravado ao trocar de
                  lancamento sem desmontar o painel. As sugestoes sao do
                  proprio navegador, pelo `<datalist>`; o aviso le o que foi
                  digitado pelo `onInput`, sem controlar o campo. */}
              <Input
                key={editando?.linha.lancamentoId ?? 'novo'}
                id="campo-terceiro"
                name="terceiroNome"
                list="terceiros-sugeridos"
                autoComplete="off"
                disabled={soValor}
                maxLength={MAXIMO_DO_NOME_DO_TERCEIRO}
                placeholder="Nome"
                defaultValue={editando?.linha.terceiroNome ?? ''}
                onInput={(evento) => setTerceiroDigitado(evento.currentTarget.value)}
                aria-describedby={avisoDoTerceiro ? 'aviso-terceiro' : undefined}
              />
              <datalist id="terceiros-sugeridos">
                {terceirosSugeridos.map((t) => (
                  <option key={t.id} value={t.nome} />
                ))}
              </datalist>
              {avisoDoTerceiro && (
                <p id="aviso-terceiro" className="text-xs text-tinta-fraca">
                  {avisoDoTerceiro}
                </p>
              )}
            </div>
          )}
```

- [ ] **Passo 7: Rodar**

Run: `npx tsc --noEmit`, `npm run lint` e `npm test`.
Expected: sem erro.

- [ ] **Passo 8: Commit**

```bash
git add "src/app/(app)/despesas/page.tsx" src/components/despesas/grade-lancamentos.tsx src/components/despesas/painel-lancamento.tsx
git commit -m "Sugere os terceiros cadastrados no painel e avisa quando o nome e novo

Com o terceiro obrigatorio, o campo precisa mostrar quem ja existe e dizer
antes de salvar que um nome novo vai entrar no cadastro. O campo segue nao
controlado: as sugestoes sao do navegador e o aviso so acompanha a
digitacao.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 6: O A receber agrupado por terceiro

**Arquivos:**
- Modificar: `src/components/resumo/secao-a-receber.tsx`

**Interfaces:**
- Consome: `agruparPorTerceiro`, `GrupoDoTerceiro` (Tarefa 1); `LinhaAReceber` com
  `terceiroId` e `terceiroNome` (Tarefa 3).

Sem teste automático novo: o agrupamento e as somas estão testados na Tarefa 1; o componente só
os desenha.

- [ ] **Passo 1: O componente**

Em `src/components/resumo/secao-a-receber.tsx`:

1. Imports: acrescente `import { agruparPorTerceiro, type GrupoDoTerceiro } from '@/domain/a-receber';`.

2. Um componente para o "em aberto, de", que o cabeçalho da seção já desenha e o de cada grupo
   passa a desenhar também:

```tsx
/** Quanto esta em aberto e, quando parte ja foi devolvida, de quanto. */
function ValorEmAberto({ aberto, total }: { aberto: number; total: number }) {
  return aberto === total ? (
    <>
      <span className="tabular-nums">{formatarBRL(total)}</span> em aberto
    </>
  ) : (
    <>
      <span className="tabular-nums">{formatarBRL(aberto)}</span> em aberto, de{' '}
      <span className="tabular-nums">{formatarBRL(total)}</span>
    </>
  );
}
```

3. Em `SecaoAReceber`, o `<p>` do cabeçalho passa a usar
   `<ValorEmAberto aberto={aberto} total={total} />` no lugar da expressão condicional, e a
   `<ul>` inteira vira:

```tsx
      <div className="mt-3 space-y-4">
        {agruparPorTerceiro(linhas).map((grupo) => (
          <GrupoAReceber key={grupo.terceiroId ?? 'sem-terceiro'} grupo={grupo} />
        ))}
      </div>
```

4. O grupo:

```tsx
/**
 * Os reembolsos de um terceiro no mes, com o total para cobrar dele. O grupo
 * sem terceiro junta os reembolsos antigos, de antes de o nome ser obrigatorio.
 */
function GrupoAReceber({ grupo }: { grupo: GrupoDoTerceiro<LinhaAReceber> }) {
  const idTitulo = `a-receber-de-${grupo.terceiroId ?? 'sem-terceiro'}`;

  return (
    <section aria-labelledby={idTitulo}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-borda-suave pb-1.5">
        <h3 id={idTitulo} className="text-sm font-medium text-tinta">
          {grupo.terceiroNome ?? 'Sem terceiro'}
        </h3>
        <p className="text-xs text-tinta-fraca">
          <ValorEmAberto aberto={grupo.abertoCentavos} total={grupo.totalCentavos} />
        </p>
      </div>

      <ul className="divide-y divide-borda-suave">
        {grupo.linhas.map((linha) => (
          <ItemAReceber key={`${linha.lancamentoId}-${linha.numero}`} linha={linha} />
        ))}
      </ul>
    </section>
  );
}
```

5. Em `ItemAReceber`, a segunda linha deixa de repetir o nome, que já está no cabeçalho do
   grupo. O `<p>` com o comentário "Sem nome do devedor a lista ainda serve..." vira:

```tsx
        <p className="mt-0.5 text-xs text-tinta-fraca">
          pago por {dono} no {linha.contaNome}
        </p>
```

- [ ] **Passo 2: Rodar**

Run: `npx tsc --noEmit`, `npm run lint` e `npm test`.
Expected: sem erro.

- [ ] **Passo 3: Commit**

```bash
git add src/components/resumo/secao-a-receber.tsx
git commit -m "Agrupa o A receber do Resumo por terceiro, com o total de cada um

Para cobrar, o que importa e quanto cada pessoa deve no mes, e nao a lista
de compras misturada. O nome sai da linha porque ja esta no cabecalho do
grupo.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 7: Terceiros em Configurações

**Arquivos:**
- Modificar: `src/server/repositorios/configuracao.ts`, `src/server/repositorios/configuracao.test.ts`
- Modificar: `src/server/actions/configuracao.ts`
- Modificar: `src/components/configuracoes/campos-nome-e-cor.tsx`
- Criar: `src/components/configuracoes/lista-terceiros.tsx`
- Modificar: `src/app/(app)/configuracoes/page.tsx`

**Interfaces:**
- Consome: `nomeDoTerceiro`, `chaveDoTerceiro`, `MAXIMO_DO_NOME_DO_TERCEIRO` (Tarefa 1); o
  modelo `Terceiro` (Tarefa 2); `carregarLinhasDaGrade` com `terceiroNome` (Tarefa 3);
  `criarLancamento` com `terceiroNome` (Tarefa 4).
- Produz:
  - `criarTerceiro(dados: { nome: string }): Promise<ResultadoConfiguracao<Terceiro>>`
  - `editarTerceiro(id: string, dados: { nome: string }): Promise<ResultadoConfiguracao<Terceiro>>`
  - `arquivarTerceiro(id: string, arquivado: boolean): Promise<ResultadoConfiguracao<Terceiro>>`
  - `acaoCriarTerceiro(dados: unknown)`, `acaoEditarTerceiro(id: string, dados: unknown)`,
    `acaoArquivarTerceiro(id: string, arquivado: boolean)`
  - `CampoNomeDoTerceiro` e `ListaTerceiros({ terceiros })`

- [ ] **Passo 1: Os testes, que falham**

Em `src/server/repositorios/configuracao.test.ts`:
- imports: acrescente `arquivarTerceiro`, `criarTerceiro` e `editarTerceiro` à lista de
  `./configuracao`, e `import { carregarLinhasDaGrade } from './resumo';`;
- no `limpar()`, depois de `await prisma.lancamento.deleteMany();`:

```ts
    // Terceiro nao tem seed: no banco de teste, todo terceiro foi a suite que
    // criou. Depois dos lancamentos, que apontam para eles.
    await prisma.terceiro.deleteMany();
```

- no fim do `describe` principal, um `describe` novo:

```ts
  describe('terceiros', () => {
    it('cria com o nome aparado e a chave', async () => {
      const resultado = await criarTerceiro({ nome: '  Fulana   de Tal ' });

      expect(resultado.ok).toBe(true);
      if (!resultado.ok) return;
      expect(resultado.registro.nome).toBe('Fulana de Tal');
      expect(resultado.registro.chave).toBe('fulana de tal');
    });

    it('recusa nome repetido pela chave', async () => {
      await criarTerceiro({ nome: 'Fulana' });

      expect(await criarTerceiro({ nome: 'FULÁNA' })).toEqual({ ok: false, motivo: 'NOME_DUPLICADO' });
    });

    it('deixa renomear para outra grafia do mesmo nome', async () => {
      const criado = await criarTerceiro({ nome: 'fulana' });
      if (!criado.ok) throw new Error('criacao recusada');

      const resultado = await editarTerceiro(criado.registro.id, { nome: 'Fulána' });

      expect(resultado.ok).toBe(true);
      if (!resultado.ok) return;
      expect(resultado.registro.nome).toBe('Fulána');
      expect(resultado.registro.chave).toBe('fulana');
    });

    it('recusa renomear para o nome de outro terceiro', async () => {
      await criarTerceiro({ nome: 'Fulana' });
      const outro = await criarTerceiro({ nome: 'Beltrana' });
      if (!outro.ok) throw new Error('criacao recusada');

      expect(await editarTerceiro(outro.registro.id, { nome: 'fulana' })).toEqual({
        ok: false,
        motivo: 'NOME_DUPLICADO',
      });
    });

    it('arquiva e desarquiva', async () => {
      const criado = await criarTerceiro({ nome: 'Fulana' });
      if (!criado.ok) throw new Error('criacao recusada');

      const arquivado = await arquivarTerceiro(criado.registro.id, true);
      expect(arquivado.ok && arquivado.registro.arquivado).toBe(true);

      const devolvido = await arquivarTerceiro(criado.registro.id, false);
      expect(devolvido.ok && devolvido.registro.arquivado).toBe(false);
    });

    it('renomear muda o nome na grade, sem reescrever o texto antigo', async () => {
      const resultado = await criarLancamento({
        descricao: 'presente',
        valorCentavos: 5000,
        origemValor: 'POR_PARCELA',
        dataCompra: '2026-08-01',
        numeroParcelas: 1,
        escopo: 'PESSOAL',
        contaId: 'conta-c6',
        categoriaId: (await prisma.categoria.findFirstOrThrow()).id,
        membroId: membroA,
        ehReembolso: true,
        terceiroNome: 'Fulana',
      });
      if (!resultado.ok) throw new Error('criacao recusada');
      const lancamento = await prisma.lancamento.findUniqueOrThrow({ where: { id: resultado.id } });
      if (!lancamento.terceiroId) throw new Error('lancamento sem terceiro');

      expect((await editarTerceiro(lancamento.terceiroId, { nome: 'Fulana de Tal' })).ok).toBe(true);

      const competencia = (await prisma.parcela.findFirstOrThrow({ where: { lancamentoId: resultado.id } }))
        .competencia;
      const linha = (await carregarLinhasDaGrade(competencia)).find((l) => l.lancamentoId === resultado.id);
      expect(linha?.terceiroNome).toBe('Fulana de Tal');
      // O texto so serve a volta ao deploy anterior (spec 4.3): renomear nao o reescreve.
      expect((await prisma.lancamento.findUniqueOrThrow({ where: { id: resultado.id } })).devedorNome).toBe('Fulana');
    });
  });
```

`membroA` é a variável que o `beforeAll` do arquivo já preenche; se o nome for outro, use o
dele.

Run: `npx tsc --noEmit`.
Expected: erro — `criarTerceiro` não existe.

- [ ] **Passo 2: O repositório**

Em `src/server/repositorios/configuracao.ts`:
- import: o tipo `Terceiro` junto de `Categoria, Conta, Membro` de `@prisma/client`, e
  `import { chaveDoTerceiro, nomeDoTerceiro } from '@/domain/terceiro';`;
- no comentário de `traduzirErroDoPrisma`, o P2002 passa a dizer que os campos únicos que este
  arquivo grava são `Categoria.nome` e `Terceiro.chave`, e que nos dois o P2002 é colisão de
  nome;
- depois de `arquivarCategoria`:

```ts
/**
 * O terceiro grava o nome aparado e a chave que decide quem e a mesma pessoa
 * (`chaveDoTerceiro`). Nome repetido pela chave volta como NOME_DUPLICADO, pela
 * constraint unica, como a categoria.
 */
export async function criarTerceiro(dados: { nome: string }): Promise<ResultadoConfiguracao<Terceiro>> {
  const nome = nomeDoTerceiro(dados.nome);
  return gravar(() => prisma.terceiro.create({ data: { nome, chave: chaveDoTerceiro(nome) } }));
}

/**
 * Renomear muda o nome em todo lugar, porque os lancamentos apontam para o
 * terceiro. Outra grafia do mesmo nome passa: a chave e a do proprio registro.
 * `Lancamento.devedorNome` nao e reescrito — ele so serve a volta ao deploy
 * anterior (spec 4.3).
 */
export async function editarTerceiro(
  id: string,
  dados: { nome: string },
): Promise<ResultadoConfiguracao<Terceiro>> {
  const nome = nomeDoTerceiro(dados.nome);
  return gravar(() => prisma.terceiro.update({ where: { id }, data: { nome, chave: chaveDoTerceiro(nome) } }));
}

/** Arquivar tira o terceiro das sugestoes do painel; os lancamentos continuam mostrando o nome. */
export async function arquivarTerceiro(
  id: string,
  arquivado: boolean,
): Promise<ResultadoConfiguracao<Terceiro>> {
  return gravar(() => prisma.terceiro.update({ where: { id }, data: { arquivado } }));
}
```

Run: `npm run test:banco`.
Expected: os seis casos novos passam, e o resto também.

- [ ] **Passo 3: As actions**

Em `src/server/actions/configuracao.ts`:
- imports: `Terceiro` no import de tipos de `@prisma/client`; `arquivarTerceiro`,
  `criarTerceiro`, `editarTerceiro` no import de `../repositorios/configuracao`;
  `import { MAXIMO_DO_NOME_DO_TERCEIRO } from '@/domain/terceiro';`
- depois de `const esquemaNomeECor = ...`:

```ts
/** O nome do terceiro tem teto proprio: o do campo de texto de antes, para os nomes de hoje caberem. */
const esquemaTerceiro = z.object({
  nome: z
    .string()
    .trim()
    .min(1, 'Nome obrigatório')
    .max(MAXIMO_DO_NOME_DO_TERCEIRO, `Nome com no máximo ${MAXIMO_DO_NOME_DO_TERCEIRO} caracteres`),
});
```

- depois de `acaoArquivarCategoria`:

```ts
export async function acaoCriarTerceiro(dados: unknown): Promise<ResultadoConfiguracao<Terceiro>> {
  await exigirSessao();
  const entrada = esquemaTerceiro.parse(dados);
  return comRevalidacao(await criarTerceiro(entrada));
}

export async function acaoEditarTerceiro(
  id: string,
  dados: unknown,
): Promise<ResultadoConfiguracao<Terceiro>> {
  await exigirSessao();
  const alvo = identificador.parse(id);
  const entrada = esquemaTerceiro.parse(dados);
  return comRevalidacao(await editarTerceiro(alvo, entrada));
}

export async function acaoArquivarTerceiro(
  id: string,
  arquivado: boolean,
): Promise<ResultadoConfiguracao<Terceiro>> {
  await exigirSessao();
  const alvo = identificador.parse(id);
  return comRevalidacao(await arquivarTerceiro(alvo, booleano.parse(arquivado)));
}
```

`comRevalidacao` já revalida `/despesas`, `/resumo` e `/configuracoes`: renomear aparece na
grade e no Resumo.

- [ ] **Passo 4: O campo de nome do terceiro**

Em `src/components/configuracoes/campos-nome-e-cor.tsx`, depois de `CampoNome`:

```tsx
/**
 * O campo de nome da lista de terceiros: as mesmas travas de `CampoNome`, com o
 * teto do terceiro (`MAXIMO_DO_NOME_DO_TERCEIRO`, 80) no lugar do 40 — o teto
 * do texto livre de antes, para os nomes que ja existiam caberem.
 */
export function CampoNomeDoTerceiro(props: PropsDoNome) {
  return (
    <Input
      {...props}
      name="nome"
      required
      maxLength={MAXIMO_DO_NOME_DO_TERCEIRO}
      pattern={PADRAO_ALEM_DE_ESPACO}
      title={AVISO_DO_PADRAO}
    />
  );
}
```

com `import { MAXIMO_DO_NOME_DO_TERCEIRO } from '@/domain/terceiro';` no topo. No comentário do
começo do arquivo, onde fala das "três listas", acrescente que a lista de terceiros usa
`CampoNomeDoTerceiro`, com teto próprio.

- [ ] **Passo 5: A lista**

`src/components/configuracoes/lista-terceiros.tsx`. É a lista de categorias sem a cor: leia
`lista-categorias.tsx` antes, porque os comentários de lá explicam o `onSubmit` com
`preventDefault`, o foco ao sair da edição e ao arquivar, e valem aqui igual.

```tsx
'use client';

import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { Archive, ArchiveRestore, Pencil } from 'lucide-react';
import { CampoNomeDoTerceiro } from '@/components/configuracoes/campos-nome-e-cor';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  acaoArquivarTerceiro,
  acaoCriarTerceiro,
  acaoEditarTerceiro,
} from '@/server/actions/configuracao';
import type { ResultadoConfiguracao } from '@/server/repositorios/configuracao';

type Terceiro = { id: string; nome: string; arquivado: boolean };

type MotivoDeRecusa = Extract<ResultadoConfiguracao<unknown>, { ok: false }>['motivo'];

type ErroDeFormulario = { mensagem: string; noCampoNome: boolean };

function mensagemDeRecusa(motivo: MotivoDeRecusa): string {
  switch (motivo) {
    case 'NOME_DUPLICADO':
      return 'Já existe um terceiro com esse nome.';
    case 'NAO_ENCONTRADO':
      return 'Esse terceiro não existe mais. Atualize a página para ver a lista como ela está agora.';
  }
}

function mensagemDeFalha(erro: unknown): string {
  return erro instanceof Error ? erro.message : 'Não foi possível salvar.';
}

function idBotaoEditarTerceiro(terceiroId: string): string {
  return `editar-terceiro-${terceiroId}`;
}

function idBotaoArquivarTerceiro(terceiroId: string): string {
  return `arquivar-terceiro-${terceiroId}`;
}

type PropsFormulario =
  | { modo: 'criar' }
  | { modo: 'editar'; terceiro: Terceiro; onFechar: () => void };

/**
 * Criar e renomear. `onSubmit` com `preventDefault`, e nao `action={...}`: com
 * `action` o React 19 reseta o formulario antes da resposta, e a recusa de nome
 * repetido chegaria com o campo em branco (ver `lista-categorias.tsx`).
 */
function FormularioTerceiro(props: PropsFormulario) {
  const [erro, setErro] = useState<ErroDeFormulario | null>(null);
  const [pendente, iniciar] = useTransition();

  const editando = props.modo === 'editar' ? props : null;
  const idBase = editando ? `terceiro-${editando.terceiro.id}` : 'terceiro-novo';
  const idNome = `${idBase}-nome`;
  const idErro = `${idBase}-erro`;

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    // Lido agora, sincronamente: `currentTarget` e nulo depois que o handler retorna.
    const formulario = evento.currentTarget;
    const entrada = { nome: String(new FormData(formulario).get('nome') ?? '') };

    setErro(null);
    iniciar(async () => {
      try {
        const resultado = editando
          ? await acaoEditarTerceiro(editando.terceiro.id, entrada)
          : await acaoCriarTerceiro(entrada);

        if (!resultado.ok) {
          // Recusa nunca fecha o formulario nem limpa o campo.
          setErro({
            mensagem: mensagemDeRecusa(resultado.motivo),
            noCampoNome: resultado.motivo === 'NOME_DUPLICADO',
          });
          return;
        }

        if (editando) {
          editando.onFechar();
          return;
        }

        formulario.reset();
        document.getElementById(idNome)?.focus();
      } catch (e) {
        setErro({ mensagem: mensagemDeFalha(e), noCampoNome: false });
      }
    });
  }

  const rotuloDoBotao = pendente
    ? editando
      ? 'Salvando…'
      : 'Adicionando…'
    : editando
      ? 'Salvar'
      : 'Adicionar';

  return (
    <form onSubmit={enviar} className="flex flex-wrap items-end gap-2">
      <div className={`min-w-0 flex-1 ${editando ? '' : 'space-y-1.5'}`}>
        <Label
          htmlFor={idNome}
          className={editando ? 'sr-only' : 'text-xs font-normal text-tinta-fraca'}
        >
          {editando ? `Nome do terceiro ${editando.terceiro.nome}` : 'Nome'}
        </Label>
        <CampoNomeDoTerceiro
          id={idNome}
          defaultValue={editando?.terceiro.nome ?? ''}
          autoFocus={editando !== null}
          placeholder="Ex.: Fulana"
          aria-invalid={erro?.noCampoNome ? true : undefined}
          aria-describedby={erro ? idErro : undefined}
        />
      </div>

      <Button type="submit" disabled={pendente}>
        {rotuloDoBotao}
      </Button>

      {editando && (
        <Button type="button" variant="outline" onClick={editando.onFechar} disabled={pendente}>
          Cancelar
        </Button>
      )}

      {erro && (
        <p id={idErro} role="alert" className="w-full text-sm text-negativo">
          {erro.mensagem}
        </p>
      )}
    </form>
  );
}

type PropsLinha = {
  terceiro: Terceiro;
  /** Anota na lista qual linha acabou de trocar de bloco, para o foco a reencontrar. */
  onArquivado: () => void;
  /** Ausente no bloco de arquivados: la a unica acao e desarquivar. */
  onEditar?: () => void;
};

function LinhaTerceiro({ terceiro, onArquivado, onEditar }: PropsLinha) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const arquivando = !terceiro.arquivado;
  const acao = arquivando ? 'Arquivar' : 'Desarquivar';
  const rotuloDoBotao = pendente ? (arquivando ? 'Arquivando…' : 'Desarquivando…') : acao;

  function alternarArquivamento() {
    setErro(null);
    iniciar(async () => {
      try {
        const resultado = await acaoArquivarTerceiro(terceiro.id, arquivando);
        if (!resultado.ok) {
          setErro(mensagemDeRecusa(resultado.motivo));
          return;
        }
        onArquivado();
      } catch (e) {
        setErro(mensagemDeFalha(e));
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span
        className={`min-w-0 flex-1 truncate text-sm ${terceiro.arquivado ? 'text-tinta-fraca' : 'text-tinta'}`}
      >
        {terceiro.nome}
      </span>

      <div className="flex shrink-0 items-center gap-1">
        {onEditar && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            id={idBotaoEditarTerceiro(terceiro.id)}
            onClick={onEditar}
            disabled={pendente}
            aria-label={`Editar ${terceiro.nome}`}
          >
            <Pencil aria-hidden="true" />
            Editar
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          id={idBotaoArquivarTerceiro(terceiro.id)}
          onClick={alternarArquivamento}
          disabled={pendente}
          aria-label={`${acao} ${terceiro.nome}`}
        >
          {arquivando ? <Archive aria-hidden="true" /> : <ArchiveRestore aria-hidden="true" />}
          {rotuloDoBotao}
        </Button>
      </div>

      {erro && (
        <p role="alert" className="w-full text-sm text-negativo">
          {erro}
        </p>
      )}
    </div>
  );
}

const CLASSE_LINHA = 'border-b border-borda-suave px-5 py-2.5 last:border-0';

/**
 * A lista de terceiros: criar, renomear, arquivar e desarquivar. Recebe TODOS,
 * arquivados inclusive — esta e a unica tela que os mostra. Nao se exclui um
 * terceiro, como nao se exclui categoria: arquivar tira das sugestoes do painel
 * e deixa os lancamentos como estao.
 */
export function ListaTerceiros({ terceiros }: { terceiros: Terceiro[] }) {
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const ultimaEdicaoRef = useRef<string | null>(null);
  const ultimoArquivamentoRef = useRef<string | null>(null);

  // Sair da edicao desmonta o campo com foco: devolve ao "Editar" da linha.
  useEffect(() => {
    if (editandoId !== null) {
      ultimaEdicaoRef.current = editandoId;
      return;
    }
    const alvo = ultimaEdicaoRef.current;
    if (alvo === null) return;
    ultimaEdicaoRef.current = null;
    document.getElementById(idBotaoEditarTerceiro(alvo))?.focus();
  }, [editandoId]);

  // Arquivar muda a linha de bloco: reencontra o botao depois que a lista nova chega.
  useEffect(() => {
    const alvo = ultimoArquivamentoRef.current;
    if (alvo === null) return;
    ultimoArquivamentoRef.current = null;
    document.getElementById(idBotaoArquivarTerceiro(alvo))?.focus();
  }, [terceiros]);

  const ativos = terceiros.filter((t) => !t.arquivado);
  const arquivados = terceiros.filter((t) => t.arquivado);

  return (
    <section aria-labelledby="titulo-terceiros" className="rounded-caixa border border-borda bg-superficie">
      <div className="border-b border-borda px-5 py-4">
        <h2 id="titulo-terceiros" className="text-sm font-medium text-tinta">
          Terceiros
        </h2>
        <p className="mt-1 text-xs text-tinta-fraca">
          Quem vai devolver um reembolso. Renomear muda o nome em todos os lançamentos; arquivar
          tira o terceiro das sugestões do painel e não mexe no que já foi lançado.
        </p>
      </div>

      {ativos.length === 0 ? (
        <p className="px-5 py-4 text-sm text-tinta-fraca">Nenhum terceiro em uso.</p>
      ) : (
        <ul>
          {ativos.map((terceiro) => (
            <li key={terceiro.id} className={CLASSE_LINHA}>
              {editandoId === terceiro.id ? (
                <FormularioTerceiro modo="editar" terceiro={terceiro} onFechar={() => setEditandoId(null)} />
              ) : (
                <LinhaTerceiro
                  terceiro={terceiro}
                  onArquivado={() => {
                    ultimoArquivamentoRef.current = terceiro.id;
                  }}
                  onEditar={() => setEditandoId(terceiro.id)}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="border-t border-borda px-5 py-4">
        <h3 className="text-xs font-medium tracking-wide text-tinta-fraca uppercase">Novo terceiro</h3>
        <div className="mt-2">
          <FormularioTerceiro modo="criar" />
        </div>
      </div>

      {arquivados.length > 0 && (
        <div className="border-t border-borda">
          <h3 className="px-5 pt-4 pb-1 text-xs font-medium tracking-wide text-tinta-fraca uppercase">
            Arquivados
          </h3>
          <ul>
            {arquivados.map((terceiro) => (
              <li key={terceiro.id} className={`${CLASSE_LINHA} opacity-60`}>
                <LinhaTerceiro
                  terceiro={terceiro}
                  onArquivado={() => {
                    ultimoArquivamentoRef.current = terceiro.id;
                  }}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
```

- [ ] **Passo 6: A página**

Em `src/app/(app)/configuracoes/page.tsx`:
- `import { ListaTerceiros } from '@/components/configuracoes/lista-terceiros';`
- no `Promise.all`, um quarto item
  `prisma.terceiro.findMany({ orderBy: { nome: 'asc' }, select: { id: true, nome: true, arquivado: true } })`, e
  `terceiros` na desestruturação; no comentário de cima, "Nenhuma das três leituras" vira
  "Nenhuma das quatro leituras", e acrescente "terceiro arquivado" à lista do que só esta tela
  mostra;
- `<ListaTerceiros terceiros={terceiros} />` logo depois de `<ListaCategorias … />`.

- [ ] **Passo 7: Rodar**

Run: `npx tsc --noEmit`, `npm run lint`, `npm test` e `npm run test:banco`.
Expected: tudo passa.

- [ ] **Passo 8: Commit**

```bash
git add src/server/repositorios/configuracao.ts src/server/repositorios/configuracao.test.ts src/server/actions/configuracao.ts src/components/configuracoes/campos-nome-e-cor.tsx src/components/configuracoes/lista-terceiros.tsx "src/app/(app)/configuracoes/page.tsx"
git commit -m "Poe os terceiros em Configuracoes, para renomear e arquivar

O painel cria o terceiro, mas corrigir a grafia de um nome ou tirar das
sugestoes quem nao vai mais aparecer pede um lugar proprio, como o da
categoria. Renomear muda todas as telas porque os lancamentos apontam
para o cadastro.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 8: Documentação

**Arquivos:**
- Modificar: `docs/regras-de-negocio.md`, `docs/decisoes.md`, `docs/arquitetura.md`,
  `docs/verificacao-visual.md`, `docs/estado.md`, `CLAUDE.md`, `README.md`

Leia cada arquivo antes de editar e siga o tom e o formato dele. Nada de dado financeiro real
nem nome real: os exemplos são inventados.

- [ ] **Passo 1: Regras de negócio**

Em `docs/regras-de-negocio.md`:
- Seção **6. Reembolso de terceiro**: a frase "Guarda o nome do devedor e o status." vira
  "Aponta para um **terceiro** do cadastro e guarda o status." Logo depois da lista de três
  itens, uma subseção nova **O terceiro**, com: o cadastro (nome, chave sem acento e sem caixa,
  arquivado; sem cor; não se exclui); a obrigatoriedade com a marca ligada, e a exceção de *só
  esta*; a resolução do nome digitado pela chave, arquivado incluído e desarquivado, ou criado
  junto com o lançamento, só depois das recusas; renomear e arquivar em Configurações; os
  reembolsos antigos sem nome, que ficam sem terceiro.
- Em *A seção A receber de terceiros*: a seção agrupa por terceiro, em ordem alfabética, com o
  grupo *Sem terceiro* por último; cada grupo mostra quanto está em aberto e, quando parte foi
  devolvida, de quanto; a segunda linha do item não repete o nome.
- Seção **13. Busca**: onde diz que casa pelo nome do terceiro, deixe claro que é o nome do
  cadastro.
- Seção **15**: o nome na linha vem do cadastro, e renomear muda a linha.

- [ ] **Passo 2: Decisões**

Em `docs/decisoes.md`, entradas no formato das outras (título que afirma a escolha, **Onde:**
quando houver, o porquê e a alternativa descartada):
- **Decisão do usuário, 2026-12-09:**
  - **O total de cada terceiro é do mês, no Resumo** — a seção agrupa por terceiro; a tela própria
    com o acumulado de todos os meses foi descartada, e a dívida continua sem passar para o mês
    seguinte.
  - **Terceiro obrigatório no reembolso** — o agrupamento não ganha um *Sem terceiro* crescendo;
    o reembolso antigo sem nome continua válido até ser editado, e *só esta* não exige.
  - **A junção de grafias é só a automática** — maiúscula, acento e espaço; apelido e nome
    completo ficam dois terceiros. A ação *Juntar com…* foi descartada.
  - **O terceiro novo nasce do painel, pelo campo com sugestões** — e não por uma lista fechada
    com *Novo terceiro…*, que criaria o terceiro mesmo se a pessoa desistisse do lançamento.
- Escolhas técnicas, sem a linha de decisão do usuário:
  - **`devedorNome` continua gravado até o bloco 3** (**Onde:** `camposDeReembolso` em
    `repositorios/lancamento.ts`) — é o que deixa voltar ao deploy anterior pela Vercel sem
    perder os nomes; o código não lê mais a coluna, e `semMudanca` a deixa fora da comparação.
  - **O terceiro se resolve por upsert, e não por procura e criação** (**Onde:**
    `resolverTerceiro` em `repositorios/terceiro.ts`) — dentro da transação, a violação da chave
    única aborta tudo; e o terceiro só é resolvido depois das recusas.
  - **A regra da chave existe duas vezes, no domínio e em SQL** (**Onde:** `chaveDoTerceiro` e a
    função `chave_terceiro` da migration) — a migration precisa ligar os nomes no banco, e um
    teste de banco compara as duas.
  - **O campo de terceiro continua não controlado** — sugestões pelo `<datalist>`, aviso pelo
    `onInput`; a exceção da categoria controlada continua sendo a única. Cite a entrada *O
    seletor de categoria é controlado, e só ele*.

- [ ] **Passo 3: Arquitetura**

Em `docs/arquitetura.md`:
- Tabela do domínio: linhas de `terceiro.ts` (`MAXIMO_DO_NOME_DO_TERCEIRO`, `nomeDoTerceiro`,
  `chaveDoTerceiro`, `SituacaoDoNome`, `situacaoDoNome`) e `a-receber.ts`
  (`LinhaParaAgrupar`, `GrupoDoTerceiro`, `agruparPorTerceiro`).
- Tabela dos repositórios: a linha de `repositorios/terceiro.ts` (`TerceiroGravado`,
  `resolverTerceiro`, `acharTerceiro`); a de `configuracao.ts` ganha `criarTerceiro`,
  `editarTerceiro`, `arquivarTerceiro`. No texto dos helpers de `lancamento.ts`, cite
  `terceiroDaEntrada` (escreve, depois das recusas), `terceiroPrevisto` (só lê, para
  `semMudanca`) e `terceiroDoOriginal` (*só esta* e `separar`).
- Tabela de `configuracoes/`: a linha de `lista-terceiros.tsx`; a de `campos-nome-e-cor.tsx`
  cita `CampoNomeDoTerceiro`. Tabela de `resumo/`: `secao-a-receber.tsx` agrupa por terceiro.
- Seção `prisma/`: a migration `20261210120000_terceiros` cria as funções `chave_terceiro` e
  `ligar_terceiros()`, que não aparecem no `schema.prisma`, e que a migration do bloco 3 vai
  chamar e apagar.
- Uma armadilha nova, a **29**, no formato das outras: **Violação de chave única dentro de
  `$transaction` aborta a transação inteira.** Capturar o P2002 e reler, como
  `configuracao.ts` faz fora de transação, não funciona dentro dela: o Postgres recusa qualquer
  comando seguinte. Dentro da transação do lançamento, o terceiro se resolve por `upsert` pela
  chave (`INSERT … ON CONFLICT`). Quem precisar de "procura ou cria" dentro de uma gravação de
  lançamento usa o mesmo caminho.

- [ ] **Passo 4: Roteiro visual**

Em `docs/verificacao-visual.md`, um passo novo depois do último, **Passo 16 — Terceiros como
cadastro**, no formato dos outros. Comece dizendo que o passo é feito **em produção, logo depois do
push**, e que a primeira parte só vale **logo depois da migration**; ele só cria e mexe num
lançamento e num terceiro de teste (conferir localmente antes exige a ordem `migrate deploy`,
Passo 16 local, merge e push, sem ninguém editar reembolso no app publicado):
- Em **Configurações → Terceiros**: a lista tem os nomes que já existiam. Procure a mesma pessoa
  em duas grafias que a junção automática não pegou (apelido e nome completo): se houver, anote;
  dá para arquivar uma, e os lançamentos dela continuam com o nome.
- No **Resumo** de um mês com reembolso: a seção *A receber de terceiros* aparece agrupada por
  terceiro, em ordem alfabética, cada grupo com o em aberto; a soma dos grupos bate com o
  cabeçalho da seção.
- No **Despesas**, abra um reembolso existente: o campo *Quem vai devolver* mostra o nome.
  Digite o mesmo nome com outra caixa: nenhum aviso aparece.
- Crie um lançamento de teste de terceiro com o nome **Teste Terceiro**: as sugestões aparecem
  ao digitar; o aviso *Novo: será cadastrado ao salvar* aparece; salve. A linha mostra
  "descrição - Teste Terceiro", e o terceiro aparece em Configurações.
- Tente salvar um reembolso com o campo vazio: o painel recusa com *Diga quem vai devolver.*
- Em Configurações, renomeie *Teste Terceiro* para *Teste Terceiro 2*: a linha da grade e o
  grupo do Resumo mudam. Arquive-o: ele some das sugestões do painel; digite o nome dele num
  reembolso e veja o aviso *Arquivado: volta para a lista ao salvar*.
- Exclua o lançamento de teste, todas as parcelas, e deixe *Teste Terceiro 2* arquivado (não
  há como excluir terceiro).

- [ ] **Passo 5: Estado, CLAUDE.md e README**

- `docs/estado.md`, no topo de *Onde estamos*, antes do parágrafo do bloco 1: um parágrafo
  dizendo que o bloco 2 (terceiros como cadastro e o A receber agrupado) está na branch
  `terceiros-como-cadastro`, **sem merge e com migration** — `20261210120000_terceiros`, que vai
  para produção com `prisma migrate deploy` **antes** do push, com a palavra do usuário
  (armadilha 23) —, com o link para a spec e para o Passo 16; e que o próximo é o bloco 3,
  dividir um lançamento entre vários terceiros, que também apaga `devedorNome`.
- `CLAUDE.md`: a linha da spec nova na tabela de documentos, no formato da do bloco 1; no
  vocabulário, depois de **Reembolso**, um termo novo: "**Terceiro** — quem vai devolver um
  reembolso. Cadastro em Configurações, como a categoria, sem cor; o lançamento de reembolso
  aponta para um."; as contagens de testes.
- `README.md`: as contagens de testes; a linha de `docs/specs/` cita os terceiros como cadastro;
  "28 entradas" vira "29 entradas".

Para as contagens, rode `npm test` e `npm run test:banco` e copie os totais da linha `Tests` de
cada um. Se `test:banco` recusar com "Banco tem N lançamento(s)", pare e avise: não limpe a
branch por conta própria.

- [ ] **Passo 6: Commit**

```bash
git add docs CLAUDE.md README.md
git commit -m "Registra o cadastro de terceiros e o A receber agrupado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Fechamento

Depois das oito tarefas: revisão final da branch inteira, `npx tsc --noEmit`, `npm run lint`,
`npm test`, `npm run test:banco` e `npm run build`.

**A publicação tem ordem, e cada passo pede a palavra do usuário** (armadilha 23):

1. `npx prisma migrate deploy` contra **produção** (a `DATABASE_URL` e a `DIRECT_URL` do
   `.env`), **antes** do push. O código no ar não lê nada do que ela cria. A saída tem que dizer
   que aplicou `20261210120000_terceiros`.
2. Merge na `main` e push; a Vercel publica. No merge, o parágrafo do `estado.md` que diz "sem
   merge" passa a dizer que o bloco 2 entrou na `main` e que a migration foi aplicada.
3. Conferir o deploy na Vercel e pedir ao usuário o Passo 16 do roteiro, a começar pela lista de
   Terceiros em Configurações.
4. **Opcional, com a palavra do usuário:** rodar `SELECT ligar_terceiros();` uma vez em produção
   depois do push (e de novo depois de uma volta-e-retorno pela Vercel). É idempotente e só toca
   reembolso com nome e sem terceiro: religa o que o código velho criou ou dividiu na janela.

A volta para o deploy anterior pela Vercel continua possível: o código de antes lê o
`devedorNome`, que o código novo continua gravando.
