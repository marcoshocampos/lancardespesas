# Total por pessoa, seções minimizáveis e terceiro na linha — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development
> (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os
> passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** o Resumo e a faixa do Despesas passam a mostrar o total que cada pessoa paga no
mês (*Cabe a* + *A receber*); cada seção do Despesas ganha uma seta para minimizar, lembrada por
cookie; e a linha de um lançamento de terceiro mostra o nome dele depois da descrição.

**Arquitetura:** nada muda no banco nem nas actions. O total novo é um campo a mais de
`ResumoMes`, calculado em `calcularResumo` (domínio puro, com teste), e as três telas só o leem.
As seções minimizadas são um cookie que a página do Despesas lê no servidor e a grade grava no
cliente; as regras de ler, alternar e serializar são puras, num módulo sem `'use client'`. O
nome na linha sai de uma função pura que o bloco 2 vai trocar de fonte.

**Stack:** Next.js 16 App Router, React 19, TypeScript estrito (`exactOptionalPropertyTypes`,
`noUncheckedIndexedAccess`), Vitest, Tailwind 4, shadcn/ui, lucide-react.

**Desenho:** [`docs/specs/2026-12-09-total-secoes-e-terceiro-design.md`](../specs/2026-12-09-total-secoes-e-terceiro-design.md).
Leia antes de começar: este plano diz **como**, o desenho diz **o quê** e **por quê**. Leia
também as armadilhas de [`docs/arquitetura.md`](../arquitetura.md), em especial a 22 e a 26.

## Restrições globais

- Dinheiro é `number` inteiro em centavos. Nenhum `float`, nunca.
- `src/domain/` é puro: nada de Prisma, `fetch`, `Date.now()`, `new Date()` ou `window` ali.
- Identificadores de domínio em português sem acento; termos técnicos em inglês. **Textos de
  tela com acento**, comentários de código sem acento (convenção do repositório).
- `exactOptionalPropertyTypes` está ligado: prop opcional que pode receber `undefined` se
  declara `campo?: T | undefined`.
- **Este trabalho não tem migration.** Nunca rode `prisma migrate dev` nem `prisma migrate
  deploy`: a `DATABASE_URL` do `.env` é a de **produção**.
- Testes de banco **só** por `npm run test:banco`. **Nunca** ligue `TESTE_DESTRUTIVO=1` à mão.
- Commits em português, no imperativo, explicando o porquê, terminando com
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Na branch
  `total-secoes-e-terceiro` os commits por tarefa estão liberados; **merge na `main` e push só
  com a palavra do usuário**.
- `git` só pela ferramenta Bash (não está no PATH do PowerShell nesta máquina).
- Verificação de tipos: `npx tsc --noEmit`. O Vitest não confere tipo nenhum. Lint:
  `npm run lint` — o `eslint-plugin-react-hooks` 7 recusa `setState` dentro de `useEffect`.
- O Despesas e o Resumo exigem login com Google, que os agentes não fazem: a conferência na tela
  é do usuário, pelo roteiro. Não tente abrir a tela logada.
- A descrição da linha **continua quebrando linha** quando não cabe. Nada de `truncate`, nada de
  reticências (decisão do usuário).

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `src/domain/totais.ts` (+ `.test.ts`) | modificar | `ResumoMes.totalComReembolso`, calculado em `calcularResumo` |
| `src/components/resumo/cartoes-resumo.tsx` | modificar | O cartão mostra o Total e a conta com o *a receber* |
| `src/components/resumo/matriz-resumo.tsx` | modificar | As linhas *Total de ‹pessoa›* no mês com reembolso |
| `src/app/(app)/despesas/page.tsx` | modificar | A faixa lê o Total; lê o cookie das seções e passa à grade |
| `src/components/despesas/secoes-minimizadas.ts` (+ `.test.ts`) | criar | Nome do cookie, chave do Conjunto, ler, alternar e serializar |
| `src/components/despesas/grade-lancamentos.tsx` | modificar | Estado das seções minimizadas, a exceção do destaque, gravar o cookie |
| `src/components/despesas/secao-pessoa.tsx` | modificar | Cabeçalho-botão com a seta; esconde as linhas; o nome do terceiro |
| `src/components/despesas/descricao-da-linha.ts` (+ `.test.ts`) | criar | A descrição exibida, com o nome do terceiro |
| `docs/…`, `CLAUDE.md`, `README.md` | modificar | Regras, decisões, arquitetura, roteiro, estado, contagens |

---

### Tarefa 1: O total por pessoa no domínio

**Arquivos:**
- Modificar: `src/domain/totais.ts`
- Teste: `src/domain/totais.test.ts`

**Interfaces:**
- Produz: `ResumoMes.totalComReembolso: Record<string, LinhaMatriz>` — por membro, por conta e
  na coluna `COLUNA_TOTAL`, igual a `totalGeral + reembolso`. As tarefas 2 e a faixa leem
  `resumo.totalComReembolso[membroId]?.[coluna] ?? 0`.

- [ ] **Passo 1: Escrever os testes que falham**

No fim de `src/domain/totais.test.ts`, um `describe` novo. Ele usa as constantes que o arquivo
já importa (`C6`, `EXTERNA`, `NARDY`, `NICK`, `PARCELAS_DO_MES`, `COLUNA_TOTAL`) e as listas
`MEMBROS` e `CONTAS` do topo do arquivo:

```ts
describe('calcularResumo, total com o a receber', () => {
  // O que cada pessoa paga no mes: o que cabe a ela mais o que ela vai receber
  // de terceiros. Ver a spec 2026-12-09-total-secoes-e-terceiro-design.md, 3.1.
  const pessoalDeNick = { contaId: C6, escopo: 'PESSOAL' as const, membroId: NICK };

  it('soma o a receber ao que cabe a pessoa, conta por conta', () => {
    const resumo = calcularResumo(
      [
        { ...pessoalDeNick, valorCentavos: 30000 },
        { ...pessoalDeNick, valorCentavos: 21000, ehReembolso: true },
      ],
      MEMBROS,
      CONTAS,
    );
    expect(resumo.totalComReembolso[NICK]?.[C6]).toBe(51000);
    expect(resumo.totalComReembolso[NICK]?.[EXTERNA]).toBe(0);
    expect(resumo.totalComReembolso[NICK]?.[COLUNA_TOTAL]).toBe(51000);
    expect(resumo.totalComReembolso[NARDY]?.[COLUNA_TOTAL]).toBe(0);
  });

  it('divide o reembolso de conjunto pelas cotas', () => {
    const resumo = calcularResumo(
      [
        {
          contaId: C6,
          escopo: 'CONJUNTO',
          valorCentavos: 10101,
          ehReembolso: true,
          cotas: [
            { membroId: NARDY, valorCentavos: 5050 },
            { membroId: NICK, valorCentavos: 5051 },
          ],
        },
      ],
      MEMBROS,
      CONTAS,
    );
    expect(resumo.totalComReembolso[NARDY]?.[C6]).toBe(5050);
    expect(resumo.totalComReembolso[NICK]?.[C6]).toBe(5051);
  });

  it('sem reembolso, e igual ao que cabe a pessoa', () => {
    const resumo = calcularResumo(PARCELAS_DO_MES, MEMBROS, CONTAS);
    for (const membroId of MEMBROS) {
      for (const coluna of [...CONTAS, COLUNA_TOTAL]) {
        expect(resumo.totalComReembolso[membroId]?.[coluna]).toBe(resumo.totalGeral[membroId]?.[coluna]);
      }
    }
  });

  it('fecha com o somado em cada coluna', () => {
    const resumo = calcularResumo(
      [
        { ...pessoalDeNick, valorCentavos: 30000 },
        { ...pessoalDeNick, valorCentavos: 21000, ehReembolso: true },
        { contaId: EXTERNA, escopo: 'PESSOAL', membroId: NARDY, valorCentavos: 10000 },
        {
          contaId: EXTERNA,
          escopo: 'CONJUNTO',
          valorCentavos: 10101,
          ehReembolso: true,
          cotas: [
            { membroId: NARDY, valorCentavos: 5050 },
            { membroId: NICK, valorCentavos: 5051 },
          ],
        },
        {
          contaId: C6,
          escopo: 'CONJUNTO',
          valorCentavos: 5000,
          cotas: [
            { membroId: NARDY, valorCentavos: 2500 },
            { membroId: NICK, valorCentavos: 2500 },
          ],
        },
      ],
      MEMBROS,
      CONTAS,
    );
    for (const coluna of [...CONTAS, COLUNA_TOTAL]) {
      const soma = MEMBROS.reduce((acc, m) => acc + (resumo.totalComReembolso[m]?.[coluna] ?? 0), 0);
      expect(soma).toBe(resumo.somado[coluna]);
    }
  });

  it('existe zerado no mes vazio', () => {
    const resumo = calcularResumo([], MEMBROS, CONTAS);
    expect(resumo.totalComReembolso[NARDY]?.[C6]).toBe(0);
    expect(resumo.totalComReembolso[NICK]?.[COLUNA_TOTAL]).toBe(0);
  });
});
```

`PARCELAS_DO_MES` (em `src/domain/fixtures/mes-de-referencia.ts`) não tem reembolso, e é isso
que o terceiro teste usa.

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx vitest run src/domain/totais.test.ts`
Esperado: os cinco testes novos falham (`totalComReembolso` é `undefined`); os antigos passam.

- [ ] **Passo 3: Implementar**

Em `src/domain/totais.ts`, no tipo `ResumoMes`, depois de `reembolso` e antes de `somado`:

```ts
  /**
   * O que cada pessoa paga no mes: `totalGeral + reembolso`, por conta e no
   * total. E o numero do cartao do Resumo e da faixa do Despesas.
   *
   * Existe porque o reembolso sai do gasto do casal mas nao sai do bolso de
   * quem pagou: a pessoa paga agora e recebe do terceiro depois. Com ele, a
   * identidade da planilha volta a fechar a vista:
   * `somado` = soma dos `totalComReembolso`, coluna por coluna.
   */
  totalComReembolso: Record<string, LinhaMatriz>;
```

Em `calcularResumo`, depois do laço que preenche `totalGeral` e antes do `return`:

```ts
  const totalComReembolso: Record<string, LinhaMatriz> = {};
  for (const membroId of membroIds) {
    const linha = linhaZerada(contaIds);
    for (const coluna of colunas) {
      linha[coluna] = (totalGeral[membroId]?.[coluna] ?? 0) + (reembolso[membroId]?.[coluna] ?? 0);
    }
    totalComReembolso[membroId] = linha;
  }
```

E no `return`, `totalComReembolso` entre `reembolso` e `somado`:

```ts
  return { contas: [...contaIds], pessoal, conjunto, metade, totalGeral, reembolso, totalComReembolso, somado };
```

No comentário de `calcularResumo` que fala da identidade (`somado = soma dos totalGeral + soma
dos reembolso`), acrescente uma frase: e por isso `somado = soma dos totalComReembolso`.

- [ ] **Passo 4: Rodar e ver passar**

Run: `npx vitest run src/domain/totais.test.ts`
Esperado: todos passam.

Run: `npx tsc --noEmit`
Esperado: sem erro. (Nenhum outro arquivo monta `ResumoMes` à mão; todos o recebem de
`calcularResumo`.)

- [ ] **Passo 5: Commit**

```bash
git add src/domain/totais.ts src/domain/totais.test.ts
git commit -m "Calcula o total de cada pessoa com o que ela vai receber de terceiros

A pessoa paga o reembolso agora e so recebe depois; o Cabe a sozinho
escondia isso. Com o total novo, a soma por pessoa volta a fechar com o
Somado, como na planilha.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 2: O total no cartão, na matriz e na faixa

**Arquivos:**
- Modificar: `src/components/resumo/cartoes-resumo.tsx`
- Modificar: `src/components/resumo/matriz-resumo.tsx`
- Modificar: `src/app/(app)/despesas/page.tsx` (só o objeto `totais`)

**Interfaces:**
- Consome: `ResumoMes.totalComReembolso` (Tarefa 1).

- [ ] **Passo 1: O cartão**

Em `cartoes-resumo.tsx`, `CartaoMembro` passa a ler:

```tsx
  const total = resumo.totalComReembolso[membro.id]?.[COLUNA_TOTAL] ?? 0;
  const proprio = resumo.pessoal[membro.id]?.[COLUNA_TOTAL] ?? 0;
  const metade = resumo.metade[membro.id]?.[COLUNA_TOTAL] ?? 0;
  const aReceber = resumo.reembolso[membro.id]?.[COLUNA_TOTAL] ?? 0;
```

E a linha de baixo do cartão vira:

```tsx
      <p className="mt-1 text-right text-xs text-tinta-fraca">
        {formatarBRL(proprio)} próprio + {formatarBRL(metade)} da metade
        {/* So no mes com reembolso: sem ele o total e o proprio Cabe a, e a
            parcela "+ R$ 0,00 a receber" seria ruido. */}
        {aReceber !== 0 ? <> + {formatarBRL(aReceber)} a receber</> : null}
      </p>
```

No comentário grande acima de `CartaoMembro`, o exemplo de leitura do leitor de tela continua
valendo no mês sem reembolso; acrescente uma linha dizendo que, no mês com reembolso, a leitura
termina com "mais R$ X a receber". No comentário de `CartoesResumo`, troque "o total de cada
membro" por "o total que cada membro paga no mes (o Cabe a mais o a receber)".

- [ ] **Passo 2: A matriz**

Em `matriz-resumo.tsx`, na banda `Resultado`, o bloco condicional das linhas *A receber* passa a
trazer também as linhas *Total de ‹pessoa›*, depois delas:

```tsx
        // Entre os "Cabe a" e o "Somado" de proposito: e nessa posicao que as
        // linhas respondem por que o Somado e maior que a soma dos dois acima.
        // As linhas "Total de" fecham a conta: somam exatamente o Somado.
        ...(temReembolso
          ? [
              ...membros.map((membro) => ({
                chave: `reembolso-${membro.id}`,
                rotulo: `A receber por ${membro.nome}`,
                valores: resumo.reembolso[membro.id] ?? {},
                cor: membro.cor,
              })),
              ...membros.map((membro) => ({
                chave: `total-com-reembolso-${membro.id}`,
                rotulo: `Total de ${membro.nome}`,
                valores: resumo.totalComReembolso[membro.id] ?? {},
                cor: membro.cor,
                forte: true,
              })),
            ]
          : []),
```

A chave é `total-com-reembolso-`, e não `total-`: `total-${membro.id}` já é a chave do *Cabe a*.

Na `caption` sr-only, a frase condicional do reembolso passa a ser:
`' O bloco de resultado traz o que cada pessoa tem a receber de terceiros, que está na fatura e fora do gasto do casal, e o total que cada pessoa paga no mês.'`

No comentário grande acima de `MatrizResumo`, onde diz que as linhas "A receber" só aparecem no
mês com reembolso, diga que as linhas "Total de" seguem a mesma regra e pelo mesmo motivo: sem
reembolso o Total é igual ao *Cabe a*.

- [ ] **Passo 3: A faixa do Despesas**

Em `src/app/(app)/despesas/page.tsx`, no objeto `totais`:

```ts
    membros: membros.map((m) => ({
      membroId: m.id,
      nome: m.nome,
      cor: m.cor,
      // O mesmo numero do cartao do Resumo: o que a pessoa paga no mes, com o
      // que ela vai receber de terceiros. Com o Cabe a, "Nardy" teria um
      // numero aqui e outro la, no mesmo mes.
      centavos: resumo.totalComReembolso[m.id]?.[COLUNA_TOTAL] ?? 0,
    })),
```

- [ ] **Passo 4: Verificar**

Run: `npx tsc --noEmit` — sem erro.
Run: `npm run lint` — sem erro.
Run: `npm test` — tudo passa.

- [ ] **Passo 5: Commit**

```bash
git add src/components/resumo/cartoes-resumo.tsx src/components/resumo/matriz-resumo.tsx "src/app/(app)/despesas/page.tsx"
git commit -m "Mostra no Resumo e na faixa o total que cada pessoa paga no mes

O cartao passa a somar o que a pessoa vai receber de terceiros, porque
ela paga agora e recebe depois. A faixa do Despesas acompanha, para o
mesmo nome nao ter dois numeros no mesmo mes.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 3: A seta para minimizar uma seção

**Arquivos:**
- Criar: `src/components/despesas/secoes-minimizadas.ts`
- Teste: `src/components/despesas/secoes-minimizadas.test.ts`
- Modificar: `src/app/(app)/despesas/page.tsx`
- Modificar: `src/components/despesas/grade-lancamentos.tsx`
- Modificar: `src/components/despesas/secao-pessoa.tsx`

**Interfaces:**
- Produz, em `secoes-minimizadas.ts` (sem `'use client'`):
  - `COOKIE_SECOES_MINIMIZADAS = 'secoes-minimizadas'`
  - `CHAVE_CONJUNTO = 'CONJUNTO'` (sai de `grade-lancamentos.tsx`, que passa a importá-la)
  - `lerSecoesMinimizadas(valor: string | null | undefined): string[]`
  - `definirMinimizada(atuais: ReadonlySet<string>, chave: string, minimizada: boolean): Set<string>`
  - `serializarSecoesMinimizadas(chaves: Iterable<string>): string`
- Produz, em `GradeLancamentos`: prop nova `minimizadasIniciais: string[]`.
- Produz, em `SecaoPessoa`: props novas `minimizada: boolean` e `onAlternarMinimizada: () => void`.

- [ ] **Passo 1: Escrever os testes que falham**

Crie `src/components/despesas/secoes-minimizadas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  CHAVE_CONJUNTO,
  COOKIE_SECOES_MINIMIZADAS,
  definirMinimizada,
  lerSecoesMinimizadas,
  serializarSecoesMinimizadas,
} from './secoes-minimizadas';

describe('constantes', () => {
  it('nomeia o cookie e a secao do conjunto', () => {
    expect(COOKIE_SECOES_MINIMIZADAS).toBe('secoes-minimizadas');
    expect(CHAVE_CONJUNTO).toBe('CONJUNTO');
  });
});

describe('lerSecoesMinimizadas', () => {
  it('le as chaves separadas por ponto', () => {
    expect(lerSecoesMinimizadas('cm1abc.CONJUNTO')).toEqual(['cm1abc', 'CONJUNTO']);
  });

  it('trata ausencia e vazio como nenhuma secao', () => {
    expect(lerSecoesMinimizadas(undefined)).toEqual([]);
    expect(lerSecoesMinimizadas(null)).toEqual([]);
    expect(lerSecoesMinimizadas('')).toEqual([]);
  });

  it('descarta pedaco malformado e repetido', () => {
    expect(lerSecoesMinimizadas('cm1abc..<script>.cm1abc.CONJUNTO')).toEqual(['cm1abc', 'CONJUNTO']);
    expect(lerSecoesMinimizadas('%%%')).toEqual([]);
  });

  it('nao confere se a chave existe: chave de membro que sumiu so nunca casa com secao', () => {
    expect(lerSecoesMinimizadas('membroQueSumiu')).toEqual(['membroQueSumiu']);
  });
});

describe('definirMinimizada', () => {
  it('minimiza e abre sem mexer nas outras', () => {
    const atuais = new Set(['a']);
    expect([...definirMinimizada(atuais, 'b', true)].sort()).toEqual(['a', 'b']);
    expect([...definirMinimizada(atuais, 'a', false)]).toEqual([]);
  });

  it('nao altera o conjunto recebido', () => {
    const atuais = new Set(['a']);
    definirMinimizada(atuais, 'b', true);
    expect([...atuais]).toEqual(['a']);
  });

  it('minimizar o que ja esta minimizado nao duplica', () => {
    expect([...definirMinimizada(new Set(['a']), 'a', true)]).toEqual(['a']);
  });
});

describe('serializarSecoesMinimizadas', () => {
  it('junta por ponto, em ordem, para o mesmo conjunto dar o mesmo cookie', () => {
    expect(serializarSecoesMinimizadas(new Set(['CONJUNTO', 'cm1abc']))).toBe('CONJUNTO.cm1abc');
  });

  it('volta pelo leitor', () => {
    const chaves = new Set(['cm1abc', 'CONJUNTO']);
    expect(new Set(lerSecoesMinimizadas(serializarSecoesMinimizadas(chaves)))).toEqual(chaves);
  });
});
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx vitest run src/components/despesas/secoes-minimizadas.test.ts`
Esperado: FAIL, o módulo não existe.

- [ ] **Passo 3: Implementar o módulo**

Crie `src/components/despesas/secoes-minimizadas.ts`:

```ts
/**
 * As secoes do Despesas que a pessoa minimizou, guardadas num cookie.
 *
 * Cookie, e nao `localStorage` como a marca de conferido: o servidor le o
 * cookie, e a pagina ja chega com a secao fechada. Com `localStorage` a secao
 * apareceria aberta e fecharia meio segundo depois, a cada carregamento (ver
 * a armadilha 26 de arquitetura.md e a spec 2026-12-09, secao 3.2).
 *
 * Arquivo sem `'use client'`, porque a pagina, que e componente de servidor,
 * le o mesmo nome de cookie que a grade grava — o mesmo arranjo de
 * `tema-compartilhado.ts`.
 */

export const COOKIE_SECOES_MINIMIZADAS = 'secoes-minimizadas';

/**
 * A chave da secao Conjunto. Literal: nao colide com um membroId, que e
 * sempre cuid(). E tambem o destino de lancamento PESSOAL sem membro, que nao
 * deveria existir.
 */
export const CHAVE_CONJUNTO = 'CONJUNTO';

/**
 * Ponto, e nao virgula: a virgula nao e caractere valido em valor de cookie
 * (RFC 6265), e as chaves sao cuid ou CONJUNTO, so letras e numeros.
 */
const SEPARADOR = '.';
const CHAVE_VALIDA = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Le o valor do cookie. Pedaco malformado e repetido e descartado; ausencia e
 * lixo viram nenhuma secao minimizada. Nao confere se a chave e de um membro
 * que existe: uma chave sem secao so nunca casa com nada.
 */
export function lerSecoesMinimizadas(valor: string | null | undefined): string[] {
  if (!valor) return [];
  const chaves: string[] = [];
  for (const pedaco of valor.split(SEPARADOR)) {
    if (CHAVE_VALIDA.test(pedaco) && !chaves.includes(pedaco)) chaves.push(pedaco);
  }
  return chaves;
}

/** Um conjunto novo, com a secao minimizada ou aberta. Nao altera o recebido. */
export function definirMinimizada(
  atuais: ReadonlySet<string>,
  chave: string,
  minimizada: boolean,
): Set<string> {
  const proximas = new Set(atuais);
  if (minimizada) proximas.add(chave);
  else proximas.delete(chave);
  return proximas;
}

/** Em ordem, para o mesmo conjunto dar sempre o mesmo valor. */
export function serializarSecoesMinimizadas(chaves: Iterable<string>): string {
  return [...chaves].sort().join(SEPARADOR);
}
```

Run: `npx vitest run src/components/despesas/secoes-minimizadas.test.ts`
Esperado: PASS.

- [ ] **Passo 4: A página lê o cookie**

Em `src/app/(app)/despesas/page.tsx`:

```ts
import { cookies } from 'next/headers';
import { COOKIE_SECOES_MINIMIZADAS, lerSecoesMinimizadas } from '@/components/despesas/secoes-minimizadas';
```

Dentro de `Despesas`, logo depois de ler `searchParams`:

```ts
  // As secoes que a pessoa minimizou. Lidas aqui, no servidor, para a pagina
  // ja chegar com elas fechadas — ver `secoes-minimizadas.ts`.
  const minimizadas = lerSecoesMinimizadas((await cookies()).get(COOKIE_SECOES_MINIMIZADAS)?.value);
```

E `minimizadasIniciais={minimizadas}` na `<GradeLancamentos …>`, depois de `hoje`.

- [ ] **Passo 5: A grade guarda o estado e grava o cookie**

Em `src/components/despesas/grade-lancamentos.tsx`:

1. Apague a constante `CHAVE_CONJUNTO` e o comentário dela, e importe-a:

```ts
import {
  CHAVE_CONJUNTO,
  COOKIE_SECOES_MINIMIZADAS,
  definirMinimizada,
  serializarSecoesMinimizadas,
} from './secoes-minimizadas';
```

2. Em `Props`, depois de `hoje`:

```ts
  /** Secoes minimizadas, lidas do cookie pela pagina. So o valor inicial: depois, o estado manda. */
  minimizadasIniciais: string[];
```

3. Uma função no módulo, fora do componente:

```ts
/**
 * Grava as secoes minimizadas no cookie, para o PROXIMO carregamento: este ja
 * esta com o estado certo. Um ano, `SameSite=Lax`, sem `Secure` — em
 * `localhost` o navegador descartaria o cookie, e isto nao e segredo. Vazio
 * apaga o cookie.
 */
function gravarSecoesMinimizadas(chaves: ReadonlySet<string>): void {
  const valor = serializarSecoesMinimizadas(chaves);
  document.cookie =
    valor === ''
      ? `${COOKIE_SECOES_MINIMIZADAS}=; path=/; max-age=0; SameSite=Lax`
      : `${COOKIE_SECOES_MINIMIZADAS}=${valor}; path=/; max-age=31536000; SameSite=Lax`;
}
```

4. No componente, receba `minimizadasIniciais` e, junto dos outros estados:

```ts
  // Inicializado pelo cookie que a pagina leu: servidor e cliente partem do
  // mesmo valor, entao nao ha divergencia de hidratacao.
  const [minimizadas, setMinimizadas] = useState<ReadonlySet<string>>(() => new Set(minimizadasIniciais));
  // O destaque cuja secao a pessoa minimizou de proposito — dai em diante ele
  // nao a reabre mais. Ver `secaoDoDestaque` abaixo.
  const [destaqueDispensado, setDestaqueDispensado] = useState<string | null>(null);
```

5. Dentro do bloco que monta a tabela, depois de `const grupos = agrupar(…)`:

```ts
    // A busca mandou mostrar uma linha (`?destaque=`): a secao dela fica aberta
    // enquanto o destaque estiver na URL, sem mudar o que esta guardado. Trocar
    // de mes solta o destaque e a secao volta ao guardado. Clicar na seta dessa
    // secao dispensa o destaque e minimiza de verdade.
    const linhaDestacada = destaque ? linhas.find((l) => l.lancamentoId === destaque) : undefined;
    const secaoDoDestaque =
      linhaDestacada && destaque !== destaqueDispensado ? chaveDe(linhaDestacada) : null;
    const estaMinimizada = (chave: string) => minimizadas.has(chave) && chave !== secaoDoDestaque;

    function alternarSecao(chave: string) {
      if (chave === secaoDoDestaque && destaque) setDestaqueDispensado(destaque);
      const proximas = definirMinimizada(minimizadas, chave, !estaMinimizada(chave));
      setMinimizadas(proximas);
      gravarSecoesMinimizadas(proximas);
    }
```

6. Na `<SecaoPessoa …>`, depois de `onAlternarConferido`:

```tsx
                minimizada={estaMinimizada(secao.chave)}
                onAlternarMinimizada={() => alternarSecao(secao.chave)}
```

- [ ] **Passo 6: A seção desenha a seta e esconde as linhas**

Em `src/components/despesas/secao-pessoa.tsx`:

1. Importe `ChevronDown` junto de `Pencil`: `import { ChevronDown, Pencil } from 'lucide-react';`

2. Em `Props`, depois de `onAlternarConferido`:

```ts
  /** Minimizada: o cabecalho fica, as linhas somem. Ver `secoes-minimizadas.ts`. */
  minimizada: boolean;
  onAlternarMinimizada: () => void;
```

3. Receba as duas props em `SecaoPessoa` e troque o conteúdo do `<th>` do cabeçalho por um
botão do tamanho da faixa inteira. A faixa de cor, o nome, a contagem e o subtotal continuam os
mesmos, dentro dele:

```tsx
      <tr className="bg-superficie-alta">
        <th scope="rowgroup" colSpan={colSpan} className="p-0 text-left align-middle font-normal">
          {/* O cabecalho inteiro e o alvo, e nao so a seta, que e pequena.
              `aria-expanded` diz ao leitor de tela se as linhas estao a vista. */}
          <button
            type="button"
            onClick={onAlternarMinimizada}
            aria-expanded={!minimizada}
            className="flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left hover:bg-realce focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-acento"
          >
            <ChevronDown
              aria-hidden="true"
              className={`size-4 shrink-0 text-tinta-fraca transition-transform ${minimizada ? '-rotate-90' : ''}`}
            />
            <FaixaCor cores={cores} />
            <span className="text-sm font-semibold text-tinta">{titulo}</span>
            <span className={`text-xs ${vazia ? 'text-tinta-apagada' : 'text-tinta-fraca'}`}>
              {grupo.quantidade} {grupo.quantidade === 1 ? 'lançamento' : 'lançamentos'}
            </span>
            <span
              className={`ml-auto text-sm font-semibold tabular-nums ${vazia ? 'text-tinta-apagada' : 'text-tinta'}`}
            >
              {formatarBRL(grupo.subtotalCentavos)}
            </span>
          </button>
        </th>
      </tr>
      {!minimizada &&
        grupo.itens.map((item, indice) => {
          /* o corpo do map continua exatamente como esta hoje */
        })}
```

O `{/* o corpo do map … */}` acima é só para encurtar este plano: **não apague nada do corpo do
`map` atual**, apenas envolva a expressão inteira em `{!minimizada && …}`.

- [ ] **Passo 7: Verificar**

Run: `npx vitest run src/components/despesas/secoes-minimizadas.test.ts` — PASS.
Run: `npx tsc --noEmit` — sem erro.
Run: `npm run lint` — sem erro. Se o lint recusar a função `alternarSecao` declarada dentro do
bloco, troque por `const alternarSecao = (chave: string) => { … }` com o mesmo corpo.
Run: `npm test` — tudo passa.
Run: `npm run build` — conclui. (Confirma que `cookies()` na página não quebra a renderização.)

- [ ] **Passo 8: Commit**

```bash
git add src/components/despesas/secoes-minimizadas.ts src/components/despesas/secoes-minimizadas.test.ts src/components/despesas/grade-lancamentos.tsx src/components/despesas/secao-pessoa.tsx "src/app/(app)/despesas/page.tsx"
git commit -m "Deixa minimizar uma secao do Despesas e lembra a escolha por cookie

Quem confere so a parte do Nick nao precisa rolar as linhas da Nardy. O
cookie e lido no servidor para a pagina ja chegar com a secao fechada, sem
o salto que o localStorage causaria.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 4: O nome do terceiro na linha

**Arquivos:**
- Criar: `src/components/despesas/descricao-da-linha.ts`
- Teste: `src/components/despesas/descricao-da-linha.test.ts`
- Modificar: `src/components/despesas/secao-pessoa.tsx`

**Interfaces:**
- Produz: `descricaoDaLinha(linha: { descricao: string; ehReembolso: boolean; devedorNome: string | null }): string`.
  `LinhaGrade` (de `@/server/repositorios/resumo`) já tem os três campos.

- [ ] **Passo 1: Escrever os testes que falham**

Crie `src/components/despesas/descricao-da-linha.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { descricaoDaLinha } from './descricao-da-linha';

describe('descricaoDaLinha', () => {
  it('poe o nome do terceiro depois da descricao', () => {
    expect(descricaoDaLinha({ descricao: 'presente 03/10', ehReembolso: true, devedorNome: 'Fulana' })).toBe(
      'presente 03/10 - Fulana',
    );
  });

  it('fica so com a descricao quando o terceiro nao tem nome', () => {
    expect(descricaoDaLinha({ descricao: 'farmacia', ehReembolso: true, devedorNome: null })).toBe('farmacia');
    expect(descricaoDaLinha({ descricao: 'farmacia', ehReembolso: true, devedorNome: '   ' })).toBe('farmacia');
  });

  it('ignora um nome que sobrou num lancamento que nao e de terceiro', () => {
    expect(descricaoDaLinha({ descricao: 'presente', ehReembolso: false, devedorNome: 'Fulana' })).toBe('presente');
  });
});
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx vitest run src/components/despesas/descricao-da-linha.test.ts`
Esperado: FAIL, o módulo não existe.

- [ ] **Passo 3: Implementar**

Crie `src/components/despesas/descricao-da-linha.ts`:

```ts
type LinhaComTerceiro = { descricao: string; ehReembolso: boolean; devedorNome: string | null };

/**
 * A descricao que a grade mostra: a gravada, mais o nome do terceiro quando o
 * lancamento e de terceiro e o nome foi anotado — "presente 03/10 - Fulana".
 *
 * So exibicao: a descricao gravada nao muda, e o painel de edicao continua
 * mostrando descricao e nome nos seus campos. O nome vem hoje do texto livre
 * `devedorNome`; quando terceiro virar cadastro, muda so a origem, aqui.
 */
export function descricaoDaLinha(linha: LinhaComTerceiro): string {
  const nome = linha.ehReembolso ? linha.devedorNome?.trim() : '';
  return nome ? `${linha.descricao} - ${nome}` : linha.descricao;
}
```

Run: `npx vitest run src/components/despesas/descricao-da-linha.test.ts`
Esperado: PASS.

- [ ] **Passo 4: Usar na linha**

Em `src/components/despesas/secao-pessoa.tsx`, importe `descricaoDaLinha` de
`./descricao-da-linha`. Em `LinhaDaSecao`, calcule uma vez, antes do `return`:

```ts
  const descricao = descricaoDaLinha(linha);
```

e use `descricao` no lugar de `linha.descricao` em **dois** lugares: o `aria-label` da caixinha
(`` `Conferido: ${descricao}` ``) e o `<span>` da descrição. O `<span>` continua com as mesmas
classes: o riscado da linha conferida risca o nome junto, e a descrição continua quebrando
linha — **não** acrescente `truncate`. O selo *a receber* continua como está.

- [ ] **Passo 5: Verificar**

Run: `npx tsc --noEmit` — sem erro.
Run: `npm run lint` — sem erro.
Run: `npm test` — tudo passa.

- [ ] **Passo 6: Commit**

```bash
git add src/components/despesas/descricao-da-linha.ts src/components/despesas/descricao-da-linha.test.ts src/components/despesas/secao-pessoa.tsx
git commit -m "Mostra na grade de quem cobrar cada lancamento de terceiro

O nome so aparecia no painel de edicao e no Resumo; na grade, quem
conferia precisava abrir a linha para saber de quem era.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 5: Documentação

**Arquivos:**
- Modificar: `docs/regras-de-negocio.md`, `docs/decisoes.md`, `docs/arquitetura.md`,
  `docs/verificacao-visual.md`, `docs/estado.md`, `CLAUDE.md`, `README.md`

Leia cada arquivo antes de editar e siga o tom e o formato dele. Nada de dado financeiro real:
os valores de exemplo são inventados.

- [ ] **Passo 1: Regras de negócio**

Em `docs/regras-de-negocio.md`:
- Na seção **6. Reembolso de terceiro**, em *Onde ele aparece no Resumo*: as linhas **Total de
  ‹pessoa›** (`Cabe a` + `A receber por`), abaixo das *A receber*, só no mês com reembolso; com
  elas a soma por pessoa volta a fechar com o `Somado`, e a identidade vira também
  `somado = soma dos totalComReembolso`. O cartão do Resumo e a faixa do Despesas mostram esse
  Total, e a conta do cartão ganha *+ a receber* quando não é zero.
- Onde as regras descrevem a grade do Despesas (procure a seção que fala das seções por pessoa;
  se não houver, na seção 14 *Marca de conferido* ou numa seção nova no fim): a seta para
  minimizar, lembrada por cookie para todos os meses, o cabeçalho que fica, a exceção do
  destaque da busca; e o nome do terceiro depois da descrição, só exibição, sem reticências.

- [ ] **Passo 2: Decisões**

Em `docs/decisoes.md`, duas entradas no formato das outras (título que afirma a escolha,
**Decisão do usuário, 2026-12-09.**, o porquê e a alternativa descartada):
- **O cartão de cada pessoa mostra o que ela paga no mês, com o a receber** — a pessoa paga
  agora e recebe do terceiro depois; a alternativa era manter o *Cabe a* no cartão e só
  acrescentar a linha na matriz. *Cabe a*, *Metade* e os gráficos continuam sem reembolso.
- **As seções minimizadas ficam num cookie, e não no `localStorage`** — o servidor lê o cookie e
  a página chega fechada; com `localStorage` a seção abriria e fecharia a cada carregamento
  (armadilha 26). Separador ponto, porque vírgula não vale em cookie.

- [ ] **Passo 3: Arquitetura**

Em `docs/arquitetura.md`:
- Na tabela do domínio, a linha de `totais.ts` passa a citar `totalComReembolso`.
- Nas tabelas de componentes, as linhas de `despesas/secoes-minimizadas.ts` e
  `despesas/descricao-da-linha.ts`, no formato das vizinhas; e a de `secao-pessoa.tsx`, se
  existir, cita a seta e o nome do terceiro.
- Na armadilha 20 (a linha *A receber* e a seção abaixo dela leem de lugares diferentes), se o
  texto falar das linhas da banda *Resultado*, cite também as linhas *Total de*.

- [ ] **Passo 4: Roteiro visual**

Em `docs/verificacao-visual.md`, um passo novo depois do último, **Passo 15 — Total, seções e
terceiro**, no formato dos outros. Lembre, como o Passo 14, que `npm run dev` usa o banco de
produção, e por isso o passo só cria e mexe num lançamento de teste, excluído no fim:
- Criar um lançamento de teste de terceiro, ligando *terceiros* e preenchendo o nome. Na grade,
  a linha mostra "descrição - Nome", com o selo *a receber*.
- No Resumo desse mês: o cartão da pessoa mostra a conta com *+ a receber*, e o número grande é
  o *Cabe a* mais o *A receber*. Na matriz, as linhas *Total de* aparecem abaixo das *A
  receber*, e a soma das duas bate com o *Somado* na coluna Total. A faixa do Despesas mostra o
  mesmo número do cartão.
- Num mês sem reembolso: o cartão fica sem *+ a receber*, e a matriz sem as linhas *A receber*
  e *Total de*.
- No Despesas, clicar no cabeçalho de uma seção: as linhas somem e a seta gira; o cabeçalho
  continua com a contagem e o subtotal. Recarregar a página: a seção chega fechada, sem
  aparecer aberta antes. Trocar de mês: continua fechada. Clicar de novo: abre.
- Com a seção do lançamento de teste minimizada, buscar pela descrição dele e clicar no
  resultado: a seção aparece aberta, com a linha realçada. Trocar de mês e voltar: a seção
  volta fechada.
- Excluir o lançamento de teste, em todas as parcelas.

- [ ] **Passo 5: Estado, CLAUDE.md e README**

- `docs/estado.md`:
  - No topo de *Onde estamos*, um parágrafo dizendo que o bloco 1 (total por pessoa, seções
    minimizáveis e terceiro na linha) está na branch `total-secoes-e-terceiro`, sem merge e sem
    migration, com o link para a spec e para o Passo 15; e que o próximo é o bloco 2, terceiros
    como cadastro. A ordem dos quatro blocos está na spec, seção 1.
  - No bloco de testes (perto da linha 127), troque o "esperado, não observado" pelo observado:
    a suíte de banco passou em 2026-12-09, depois de a branch de teste nova do Neon ser
    esvaziada pelo procedimento da armadilha 19 de `arquitetura.md`.
- `CLAUDE.md`: a linha da spec nova na tabela de documentos; as contagens de testes.
- `README.md`: as contagens de testes.

Para as contagens, rode `npm test` e `npm run test:banco` e copie os totais da linha `Tests` de
cada um. **Os dois rodam agora**: a credencial do banco de teste foi atualizada e a branch está
vazia. Se `test:banco` recusar com "Banco tem N lançamento(s)", pare e avise: não limpe a branch
por conta própria.

- [ ] **Passo 6: Commit**

```bash
git add docs CLAUDE.md README.md
git commit -m "Registra o total por pessoa, as secoes minimizaveis e o nome do terceiro

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Fechamento

Depois das cinco tarefas: revisão final da branch inteira, `npx tsc --noEmit`, `npm run lint`,
`npm test`, `npm run test:banco` e `npm run build`. **Não há migration.** Merge na `main` e push
só com a palavra do usuário; o push publica na Vercel. No merge, o parágrafo do `estado.md` que
diz "sem merge" passa a dizer que o bloco 1 entrou na `main`. A conferência na tela é do
usuário, pelo Passo 15 do roteiro.
