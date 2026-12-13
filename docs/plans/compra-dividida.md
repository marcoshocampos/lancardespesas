# Compra dividida — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development
> (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os
> passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** uma compra pode ser **dividida em partes**, cada uma com o seu destino (Nardy,
Nick, Conjunto ou um terceiro do cadastro) e o seu valor em R$, somando o valor da compra; a
grade mostra uma linha por parte, o Resumo e os gráficos contam cada parte no lugar certo, o *A
receber* marca o devolvido por parte, e `devedorNome` sai do código (e, depois do push, do
banco).

**Arquitetura:** a compra continua sendo um `Lancamento`. Só a compra dividida ganha linhas
numa tabela nova, `ParteDoLancamento` (ordem, valor, destino e, conforme o destino, membro ou
terceiro), e o devolvido de cada parte em cada parcela mora em `ParteRecebida`. A fatia de cada
parte num mês **não é gravada**: é calculada na leitura por uma função pura, na proporção do
valor da parte sobre a soma das partes, com a sobra de centavos na primeira parte. A leitura
desdobra cada parcela em itens por parte e entrega esses itens ao `calcularResumo` de hoje, à
grade, ao A receber e aos gráficos. A gravação valida as partes no domínio, resolve o terceiro
de cada parte por *upsert* só depois das recusas, e segue os alcances de hoje: `separar` copia
as partes e leva o recebido junto com as parcelas.

**Stack:** Next.js 16 App Router, React 19, TypeScript estrito (`exactOptionalPropertyTypes`,
`noUncheckedIndexedAccess`), Prisma 6 no Postgres do Neon, zod 4, Vitest, Tailwind 4,
shadcn/ui, lucide-react.

**Desenho:** [`docs/specs/2026-12-13-compra-dividida-design.md`](../specs/2026-12-13-compra-dividida-design.md).
Leia antes de começar: este plano diz **como**, o desenho diz **o quê** e **por quê**. Leia
também as armadilhas de [`docs/arquitetura.md`](../arquitetura.md), em especial a 1, a 6, a 10, a
11, a 20, a 23, a 25 e a 29, e a seção *Comentários* do [`CLAUDE.md`](../../CLAUDE.md).

## Restrições globais

- Dinheiro é `number` inteiro em centavos. Nenhum `float`, nunca.
- `src/domain/` é puro: nada de Prisma, `fetch`, `Date.now()`, `new Date()` ou `window` ali.
- Identificadores de domínio em português sem acento; termos técnicos em inglês. **Textos de
  tela com acento**, comentários de código sem acento.
- **Comentários:** só o aviso que evita bug não óbvio, em `//` de até duas linhas, sem JSDoc
  descritivo e sem histórico. O contrato e o porquê de cada export vão para `docs/api/`, e
  `scripts/docs-api.test.ts` (dentro do `npm test`) **falha** se um export de `src/domain/` ou
  `src/server/` não aparecer entre crases em algum arquivo de `docs/api/`. Toda tarefa que cria
  ou renomeia export escreve a entrada dele na mesma tarefa.
- `exactOptionalPropertyTypes` está ligado: prop opcional que pode receber `undefined` se
  declara `campo?: T | undefined`.
- **Este trabalho tem migration**, `prisma/migrations/20261213120000_partes_da_compra`, e ela só
  acrescenta. Chega à branch de teste pelo `npm run test:banco`, que roda `migrate deploy` contra
  `DATABASE_URL_TESTE` antes da suíte. **Nunca rode `prisma migrate dev` nem `prisma migrate
  deploy` à mão**: a `DATABASE_URL` do `.env` é a de **produção**. Produção só no Fechamento,
  com a palavra do usuário. `npx prisma generate` e `npx prisma validate` não tocam no banco e
  estão liberados. **Não rode `npm run dev`**: ele também aponta para produção.
- Testes de banco **só** por `npm run test:banco` (um arquivo só:
  `npm run test:banco -- src/server/repositorios/partes.test.ts`). **Nunca** ligue
  `TESTE_DESTRUTIVO=1` à mão. Se ele recusar com "Banco tem N lançamento(s)", pare e avise: não
  limpe a branch por conta própria.
- Antes deste plano, `npm test` dá **275 passed | 102 skipped (377)**, e `npm run test:banco`
  roda os 377. Cada tarefa diz quantos testes acrescenta.
- **Nenhum nome real de pessoa** em código, teste, comentário ou documento: o repositório é
  público. Use os inventados — Fulana, Beltrana, Ciclana, Tia Cida.
- Commits em português, no imperativo, explicando o porquê, terminando com
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Na branch `compra-dividida` os
  commits por tarefa estão liberados; **merge na `main` e push só com a palavra do usuário**.
  Não commite a pasta `linkedin/` (não é deste trabalho).
- `git` só pela ferramenta Bash (não está no PATH do PowerShell nesta máquina).
- Verificação de tipos: `npx tsc --noEmit`. O Vitest não confere tipo nenhum. Lint:
  `npm run lint` — o `eslint-plugin-react-hooks` 7 recusa `setState` dentro de `useEffect` e
  leitura de `ref.current` durante o render.
- Depois de mexer no `schema.prisma`, rode `npx prisma generate` antes do `tsc`. Se ele falhar
  com `EPERM` ao renomear o engine, há um `next dev` segurando o arquivo: avise, não mate
  processo que você não abriu.
- O Despesas e o Resumo exigem login com Google, que os agentes não fazem: a conferência na tela
  é do usuário, pelo Passo 17 do roteiro. Não tente abrir a tela logada.
- A descrição da linha **continua quebrando linha** quando não cabe. Nada de `truncate` nela.

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `src/domain/partes.ts` (+ `.test.ts`) | criar | A fatia, a validação, o desdobramento de uma parcela em itens, o valor do casal e os nomes dos terceiros |
| `prisma/schema.prisma` | modificar | `ParteDoLancamento`, `ParteRecebida`, `DestinoDaParte`; sai `devedorNome` |
| `prisma/migrations/20261213120000_partes_da_compra/migration.sql` | criar | As duas tabelas e o enum, e nada mais |
| `src/server/repositorios/lancamento.ts` | modificar | Para de gravar `devedorNome`; grava e edita partes; o recebido por parte |
| `src/server/repositorios/resumo.ts` | modificar | Grade, Resumo e A receber com uma linha por parte |
| `src/server/repositorios/busca.ts`, `graficos.ts` | modificar | A busca casa por qualquer terceiro; os gráficos contam só o casal |
| `src/server/repositorios/partes.test.ts` | criar | Os testes de banco da compra dividida |
| `src/server/repositorios/lancamento.test.ts`, `terceiro.test.ts`, `configuracao.test.ts` | modificar | Param de ler `devedorNome` pelo Prisma |
| `src/server/actions/lancamento.ts` | modificar | O esquema ganha as partes e o `parteId` da marca |
| `src/components/ui/campo-valor.tsx` | modificar | `onMudar`, para o totalizador ler o valor |
| `src/components/despesas/partes-do-painel.ts` (+ `.test.ts`) | criar | As linhas da lista de partes, puras |
| `src/components/despesas/partes-da-compra.tsx` | criar | A lista de partes do painel, com o totalizador |
| `src/components/despesas/painel-lancamento.tsx` | modificar | O botão *Dividir a compra*, *Quem adiantou*, o envio das partes |
| `src/components/despesas/secao-pessoa.tsx`, `conferidos.ts` (+ `.test.ts`), `dialogo-exclusao.tsx` | modificar | Chave única por parte, marca *parte de R$ X*, conferido por parte |
| `src/components/resumo/secao-a-receber.tsx` | modificar | Recebido por parte, e a segunda linha com a parcela inteira |
| `scripts/dados-ficticios.ts` | modificar | Duas compras divididas |
| `docs/api/*.md`, `docs/regras-de-negocio.md`, `docs/decisoes.md`, `docs/arquitetura.md`, `docs/estado.md`, `docs/verificacao-visual.md`, `CLAUDE.md`, `README.md` | modificar | O contrato, as regras, as decisões e o Passo 17 |

---

### Tarefa 1: O domínio das partes

**Arquivos:**
- Criar: `src/domain/partes.ts`, `src/domain/partes.test.ts`
- Modificar: `docs/api/dominio.md`

**Interfaces:**
- Consome: `chaveDoTerceiro(nome)` de `src/domain/terceiro.ts`; `formatarBRL(centavos)` e
  `type Centavos` de `src/domain/money.ts`; `ratear(valor, pesos)` e `type PesoRateio` de
  `src/domain/rateio.ts`; `type ParcelaResumo` de `src/domain/totais.ts`.
- Produz, em `src/domain/partes.ts`:
  - `type DestinoDaParte = 'MEMBRO' | 'CONJUNTO' | 'TERCEIRO'`
  - `type ParteDigitada = { destino: 'MEMBRO'; membroId: string; valorCentavos: number } | { destino: 'CONJUNTO'; valorCentavos: number } | { destino: 'TERCEIRO'; terceiroNome: string; valorCentavos: number }`
  - `type ParteDaCompra = { destino: DestinoDaParte; membroId: string | null; valorCentavos: number }`
  - `type QuemAdiantou = { escopo: 'PESSOAL' | 'CONJUNTO'; membroId: string | null }`
  - `type ItemDaParcela<P extends ParteDaCompra> = { parte: P; valorCentavos: number; escopo: 'PESSOAL' | 'CONJUNTO'; membroId: string | null; ehReembolso: boolean }`
  - `type CompraDoResumo = { contaId: string; escopo: 'PESSOAL' | 'CONJUNTO'; membroId: string | null; ehReembolso: boolean; pesos: PesoRateio[]; partes: readonly ParteDaCompra[] }`
  - `MAXIMO_DE_PARTES = 20`
  - `fatiasDaParcela(valorParcela: number, valores: readonly number[]): number[]`
  - `escalarPartes(partes: readonly ParteDigitada[], valorCentavos: number): ParteDigitada[]`
  - `descreverSoma(soma: number, valor: number): string`
  - `problemaDasPartes(partes: readonly ParteDigitada[], valorCentavos: number, adiantou: QuemAdiantou): string | null`
  - `validarPartes(partes: readonly ParteDigitada[], valorCentavos: number, adiantou: QuemAdiantou): string | null`
  - `desdobrarParcela<P extends ParteDaCompra>(valorParcela: number, partes: readonly P[], adiantou: QuemAdiantou): ItemDaParcela<P>[]`
  - `itensDoResumo(compra: CompraDoResumo, valorParcela: number): ParcelaResumo[]`
  - `valorDoCasal(valorParcela: number, partes: readonly ParteDaCompra[]): number`
  - `nomesDosTerceiros(nomes: readonly string[]): string | null`

- [ ] **Passo 1: Escrever os testes, que falham**

`src/domain/partes.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { agruparPorTerceiro } from './a-receber';
import { correspondeABusca, interpretarBusca } from './busca';
import { formatarBRL } from './money';
import {
  descreverSoma,
  desdobrarParcela,
  escalarPartes,
  fatiasDaParcela,
  itensDoResumo,
  nomesDosTerceiros,
  problemaDasPartes,
  validarPartes,
  valorDoCasal,
  type ParteDigitada,
  type QuemAdiantou,
} from './partes';
import { COLUNA_TOTAL, calcularResumo } from './totais';

const A = 'membro-a';
const B = 'membro-b';
const C6 = 'conta-c6';
const PESOS = [
  { membroId: A, percentual: 50 },
  { membroId: B, percentual: 50 },
];
const PAGO_POR_A: QuemAdiantou = { escopo: 'PESSOAL', membroId: A };

const conjunto = (valorCentavos: number): ParteDigitada => ({ destino: 'CONJUNTO', valorCentavos });
const deMembro = (membroId: string, valorCentavos: number): ParteDigitada => ({
  destino: 'MEMBRO',
  membroId,
  valorCentavos,
});
const deTerceiro = (terceiroNome: string, valorCentavos: number): ParteDigitada => ({
  destino: 'TERCEIRO',
  terceiroNome,
  valorCentavos,
});

describe('fatiasDaParcela', () => {
  it('a vista, as fatias sao os proprios valores das partes', () => {
    expect(fatiasDaParcela(30000, [10000, 10000, 10000])).toEqual([10000, 10000, 10000]);
  });

  it('divide na proporcao e da a sobra de centavos a primeira parte', () => {
    expect(fatiasDaParcela(10000, [10000, 10000, 10000])).toEqual([3334, 3333, 3333]);
  });

  it('divide 70/30', () => {
    expect(fatiasDaParcela(10000, [21000, 9000])).toEqual([7000, 3000]);
  });

  it('soma sempre exatamente a parcela', () => {
    const casos: [number, number[]][] = [
      [10001, [7000, 3000]],
      [1, [1, 1, 1]],
      [99999, [1, 2, 3, 4]],
      [12345, [100, 200, 300, 400, 500]],
    ];
    for (const [parcela, valores] of casos) {
      expect(fatiasDaParcela(parcela, valores).reduce((a, b) => a + b, 0)).toBe(parcela);
    }
  });

  it('usa a proporcao sobre a soma das partes, e nao sobre o valor da compra', () => {
    expect(fatiasDaParcela(12000, [5000, 5000])).toEqual([6000, 6000]);
  });

  it('mantem o sinal de uma parcela negativa', () => {
    expect(fatiasDaParcela(-10000, [10000, 10000, 10000])).toEqual([-3334, -3333, -3333]);
  });

  it('nao perde centavo em valor grande', () => {
    expect(fatiasDaParcela(9_000_000_000_000, [3_000_000_000_000, 6_000_000_000_000])).toEqual([
      3_000_000_000_000, 6_000_000_000_000,
    ]);
  });

  it('recusa partes sem valor', () => {
    expect(() => fatiasDaParcela(100, [])).toThrow();
    expect(() => fatiasDaParcela(100, [0, 0])).toThrow();
  });
});

describe('escalarPartes', () => {
  it('leva as partes a um valor novo na mesma proporcao, sem mexer no destino', () => {
    const escaladas = escalarPartes([conjunto(5000), deTerceiro('Fulana', 5000)], 12001);
    expect(escaladas).toEqual([conjunto(6001), deTerceiro('Fulana', 6000)]);
  });
});

describe('descreverSoma', () => {
  it('diz quanto falta', () => {
    expect(descreverSoma(20000, 30000)).toBe(
      `${formatarBRL(20000)} de ${formatarBRL(30000)} — faltam ${formatarBRL(10000)}`,
    );
  });

  it('diz quanto passou', () => {
    expect(descreverSoma(32000, 30000)).toBe(
      `${formatarBRL(32000)} de ${formatarBRL(30000)} — passou ${formatarBRL(2000)}`,
    );
  });

  it('so a soma quando fecha', () => {
    expect(descreverSoma(30000, 30000)).toBe(`${formatarBRL(30000)} de ${formatarBRL(30000)}`);
  });
});

describe('validarPartes', () => {
  it('aceita a conta do jantar: voces, Fulana e Beltrana', () => {
    const partes = [conjunto(10000), deTerceiro('Fulana', 10000), deTerceiro('Beltrana', 10000)];
    expect(validarPartes(partes, 30000, PAGO_POR_A)).toBeNull();
  });

  it('aceita 70/30 entre voces', () => {
    const partes = [deMembro(A, 21000), deMembro(B, 9000)];
    expect(validarPartes(partes, 30000, { escopo: 'CONJUNTO', membroId: null })).toBeNull();
  });

  it('recusa menos de duas partes', () => {
    expect(validarPartes([conjunto(30000)], 30000, PAGO_POR_A)).toBe('Divida em pelo menos duas partes.');
  });

  it('recusa estorno dividido', () => {
    const partes = [conjunto(-15000), deTerceiro('Fulana', -15000)];
    expect(validarPartes(partes, -30000, PAGO_POR_A)).toBe(
      'Estorno não se divide: a compra dividida tem valor maior que zero.',
    );
  });

  it('recusa parte sem valor', () => {
    expect(validarPartes([conjunto(30000), deTerceiro('Fulana', 0)], 30000, PAGO_POR_A)).toBe(
      'Toda parte precisa de um valor maior que zero.',
    );
  });

  it('recusa parte de terceiro sem nome', () => {
    expect(validarPartes([conjunto(15000), deTerceiro('   ', 15000)], 30000, PAGO_POR_A)).toBe(
      'Diga quem vai devolver cada parte de terceiro.',
    );
  });

  it('recusa destino repetido: membro, Conjunto e terceiro pela chave', () => {
    const repetido = 'Cada destino aparece numa parte só: junte as partes repetidas.';
    expect(validarPartes([deMembro(A, 15000), deMembro(A, 15000)], 30000, PAGO_POR_A)).toBe(repetido);
    expect(validarPartes([conjunto(15000), conjunto(15000)], 30000, PAGO_POR_A)).toBe(repetido);
    expect(
      validarPartes([deTerceiro('Fulana', 15000), deTerceiro(' fulána ', 15000)], 30000, PAGO_POR_A),
    ).toBe(repetido);
  });

  it('recusa parte de terceiro sem quem adiantou', () => {
    const partes = [conjunto(15000), deTerceiro('Fulana', 15000)];
    expect(validarPartes(partes, 30000, { escopo: 'PESSOAL', membroId: null })).toBe(
      'Diga quem adiantou o dinheiro.',
    );
  });

  it('sem parte de terceiro, quem adiantou nao importa', () => {
    const partes = [deMembro(A, 15000), deMembro(B, 15000)];
    expect(validarPartes(partes, 30000, { escopo: 'PESSOAL', membroId: null })).toBeNull();
  });

  it('recusa soma que nao fecha com o valor da compra, dizendo quanto falta', () => {
    const partes = [conjunto(10000), deTerceiro('Fulana', 10000)];
    expect(validarPartes(partes, 30000, PAGO_POR_A)).toBe(
      `As partes não fecham com o valor da compra: ${descreverSoma(20000, 30000)}.`,
    );
  });

  it('problemaDasPartes diz o que impede salvar, sem olhar a soma', () => {
    const partes = [conjunto(10000), deTerceiro('Fulana', 10000)];
    expect(problemaDasPartes(partes, 30000, PAGO_POR_A)).toBeNull();
    expect(problemaDasPartes([conjunto(10000)], 30000, PAGO_POR_A)).toBe('Divida em pelo menos duas partes.');
  });
});

describe('desdobrarParcela', () => {
  const partes = [
    { destino: 'MEMBRO' as const, membroId: A, valorCentavos: 10000 },
    { destino: 'CONJUNTO' as const, membroId: null, valorCentavos: 10000 },
    { destino: 'TERCEIRO' as const, membroId: null, valorCentavos: 10000 },
  ];

  it('cada parte vira um item com a fatia e o destino', () => {
    const itens = desdobrarParcela(10000, partes, { escopo: 'PESSOAL', membroId: B });
    expect(
      itens.map((i) => ({ valorCentavos: i.valorCentavos, escopo: i.escopo, membroId: i.membroId, ehReembolso: i.ehReembolso })),
    ).toEqual([
      { valorCentavos: 3334, escopo: 'PESSOAL', membroId: A, ehReembolso: false },
      { valorCentavos: 3333, escopo: 'CONJUNTO', membroId: null, ehReembolso: false },
      { valorCentavos: 3333, escopo: 'PESSOAL', membroId: B, ehReembolso: true },
    ]);
    expect(itens.map((i) => i.parte)).toEqual(partes);
  });

  it('a parte de terceiro adiantada pelo Conjunto fica no Conjunto', () => {
    const [, , terceiro] = desdobrarParcela(10000, partes, { escopo: 'CONJUNTO', membroId: null });
    expect(terceiro).toMatchObject({ escopo: 'CONJUNTO', membroId: null, ehReembolso: true });
  });

  it('recusa parte de membro sem membro', () => {
    const quebrada = [
      { destino: 'MEMBRO' as const, membroId: null, valorCentavos: 100 },
      { destino: 'CONJUNTO' as const, membroId: null, valorCentavos: 100 },
    ];
    expect(() => desdobrarParcela(200, quebrada, PAGO_POR_A)).toThrow('Parte de membro sem membro');
  });
});

describe('itensDoResumo', () => {
  it('a compra sem divisao entra como um item, como antes', () => {
    const itens = itensDoResumo(
      { contaId: C6, escopo: 'PESSOAL', membroId: A, ehReembolso: false, pesos: [], partes: [] },
      2500,
    );
    expect(itens).toEqual([{ contaId: C6, escopo: 'PESSOAL', membroId: A, valorCentavos: 2500, ehReembolso: false }]);
  });

  it('a matriz de um mes com compra dividida fecha, e o somado e a soma dos totais com reembolso', () => {
    const jantar = itensDoResumo(
      {
        contaId: C6,
        escopo: 'PESSOAL',
        membroId: A,
        ehReembolso: false,
        pesos: PESOS,
        partes: [
          { destino: 'CONJUNTO', membroId: null, valorCentavos: 10000 },
          { destino: 'TERCEIRO', membroId: null, valorCentavos: 10000 },
          { destino: 'TERCEIRO', membroId: null, valorCentavos: 10000 },
        ],
      },
      30000,
    );
    const doB = itensDoResumo(
      { contaId: C6, escopo: 'PESSOAL', membroId: B, ehReembolso: false, pesos: [], partes: [] },
      5000,
    );

    const resumo = calcularResumo([...jantar, ...doB], [A, B], [C6]);

    expect(resumo.somado[C6]).toBe(35000);
    expect(resumo.conjunto[C6]).toBe(10000);
    expect(resumo.reembolso[A]?.[C6]).toBe(20000);
    expect(resumo.totalGeral[A]?.[C6]).toBe(5000);
    expect(resumo.totalGeral[B]?.[C6]).toBe(10000);
    const totais = [A, B].reduce((soma, m) => soma + (resumo.totalComReembolso[m]?.[COLUNA_TOTAL] ?? 0), 0);
    expect(totais).toBe(resumo.somado[COLUNA_TOTAL]);
  });

  it('rateia o Conjunto de uma parte, com a sobra para o primeiro peso', () => {
    const [doConjunto] = itensDoResumo(
      {
        contaId: C6,
        escopo: 'CONJUNTO',
        membroId: null,
        ehReembolso: false,
        pesos: PESOS,
        partes: [
          { destino: 'CONJUNTO', membroId: null, valorCentavos: 10000 },
          { destino: 'MEMBRO', membroId: B, valorCentavos: 10000 },
        ],
      },
      10001,
    );
    expect(doConjunto?.valorCentavos).toBe(5001);
    expect(doConjunto?.cotas).toEqual([
      { membroId: A, valorCentavos: 2501 },
      { membroId: B, valorCentavos: 2500 },
    ]);
  });
});

describe('valorDoCasal', () => {
  it('deixa as partes de terceiros fora', () => {
    const partes = [
      { destino: 'CONJUNTO' as const, membroId: null, valorCentavos: 10000 },
      { destino: 'TERCEIRO' as const, membroId: null, valorCentavos: 10000 },
      { destino: 'MEMBRO' as const, membroId: A, valorCentavos: 10000 },
    ];
    expect(valorDoCasal(10000, partes)).toBe(3334 + 3333);
  });

  it('da zero quando todas as partes sao de terceiros', () => {
    const partes = [
      { destino: 'TERCEIRO' as const, membroId: null, valorCentavos: 5000 },
      { destino: 'TERCEIRO' as const, membroId: null, valorCentavos: 5000 },
    ];
    expect(valorDoCasal(10000, partes)).toBe(0);
  });
});

describe('nomesDosTerceiros', () => {
  it('junta os nomes como se fala', () => {
    expect(nomesDosTerceiros([])).toBeNull();
    expect(nomesDosTerceiros(['Fulana'])).toBe('Fulana');
    expect(nomesDosTerceiros(['Fulana', 'Beltrana'])).toBe('Fulana e Beltrana');
    expect(nomesDosTerceiros(['Fulana', 'Beltrana', 'Ciclana'])).toBe('Fulana, Beltrana e Ciclana');
  });

  it('a busca casa pelo nome de qualquer terceiro da compra', () => {
    const busca = interpretarBusca('beltrana');
    if (!busca) throw new Error('busca vazia');
    const candidato = {
      descricao: 'jantar',
      terceiroNome: nomesDosTerceiros(['Fulana', 'Beltrana']),
      parcelas: [{ valorCentavos: 30000, cancelada: false }],
    };
    expect(correspondeABusca(busca, candidato)).toBe(true);
  });
});

describe('A receber por parte', () => {
  it('cada parte de terceiro vai para o grupo do seu terceiro, com a fatia', () => {
    const partes = [
      { destino: 'CONJUNTO' as const, membroId: null, terceiroId: null, terceiroNome: null, valorCentavos: 10000 },
      { destino: 'TERCEIRO' as const, membroId: null, terceiroId: 't-f', terceiroNome: 'Fulana', valorCentavos: 10000 },
      { destino: 'TERCEIRO' as const, membroId: null, terceiroId: 't-b', terceiroNome: 'Beltrana', valorCentavos: 10000 },
    ];
    const linhas = desdobrarParcela(10000, partes, PAGO_POR_A)
      .filter((item) => item.ehReembolso)
      .map((item) => ({
        terceiroId: item.parte.terceiroId,
        terceiroNome: item.parte.terceiroNome,
        valorCentavos: item.valorCentavos,
        recebido: false,
      }));

    const grupos = agruparPorTerceiro(linhas);

    expect(grupos.map((g) => [g.terceiroNome, g.totalCentavos])).toEqual([
      ['Beltrana', 3333],
      ['Fulana', 3333],
    ]);
  });
});
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx vitest run src/domain/partes.test.ts`
Expected: FAIL — `Failed to resolve import "./partes"`.

- [ ] **Passo 3: Implementar `src/domain/partes.ts`**

```ts
import { formatarBRL, type Centavos } from './money';
import { ratear, type PesoRateio } from './rateio';
import { chaveDoTerceiro } from './terceiro';
import type { ParcelaResumo } from './totais';

export type DestinoDaParte = 'MEMBRO' | 'CONJUNTO' | 'TERCEIRO';

export type ParteDigitada =
  | { destino: 'MEMBRO'; membroId: string; valorCentavos: Centavos }
  | { destino: 'CONJUNTO'; valorCentavos: Centavos }
  | { destino: 'TERCEIRO'; terceiroNome: string; valorCentavos: Centavos };

export type ParteDaCompra = {
  destino: DestinoDaParte;
  membroId: string | null;
  valorCentavos: Centavos;
};

export type QuemAdiantou = { escopo: 'PESSOAL' | 'CONJUNTO'; membroId: string | null };

export type ItemDaParcela<P extends ParteDaCompra> = {
  parte: P;
  valorCentavos: Centavos;
  escopo: 'PESSOAL' | 'CONJUNTO';
  membroId: string | null;
  ehReembolso: boolean;
};

export type CompraDoResumo = {
  contaId: string;
  escopo: 'PESSOAL' | 'CONJUNTO';
  membroId: string | null;
  ehReembolso: boolean;
  pesos: PesoRateio[];
  partes: readonly ParteDaCompra[];
};

export const MAXIMO_DE_PARTES = 20;

const MINIMO_DE_PARTES = 2;

export function fatiasDaParcela(valorParcela: Centavos, valores: readonly Centavos[]): Centavos[] {
  const soma = valores.reduce((acc, v) => acc + v, 0);
  if (valores.length === 0 || soma <= 0) throw new Error('Partes sem valor para fatiar a parcela');

  const absoluto = Math.abs(valorParcela);
  // BigInt: parcela vezes parte passa de 2^53 em valor grande, e o Number arredondaria calado.
  const fatias = valores.map((v) => Number((BigInt(absoluto) * BigInt(v)) / BigInt(soma)));
  const distribuido = fatias.reduce((acc, f) => acc + f, 0);
  const primeira = fatias[0];
  if (primeira !== undefined) fatias[0] = primeira + (absoluto - distribuido);

  return valorParcela < 0 ? fatias.map((f) => -f) : fatias;
}

export function escalarPartes(partes: readonly ParteDigitada[], valorCentavos: Centavos): ParteDigitada[] {
  const fatias = fatiasDaParcela(valorCentavos, partes.map((p) => p.valorCentavos));
  return partes.map((parte, i) => ({ ...parte, valorCentavos: fatias[i] ?? 0 }));
}

export function descreverSoma(soma: Centavos, valor: Centavos): string {
  const base = `${formatarBRL(soma)} de ${formatarBRL(valor)}`;
  if (soma < valor) return `${base} — faltam ${formatarBRL(valor - soma)}`;
  if (soma > valor) return `${base} — passou ${formatarBRL(soma - valor)}`;
  return base;
}

function chaveDoDestino(parte: ParteDigitada): string {
  if (parte.destino === 'MEMBRO') return `MEMBRO:${parte.membroId}`;
  if (parte.destino === 'TERCEIRO') return `TERCEIRO:${chaveDoTerceiro(parte.terceiroNome)}`;
  return 'CONJUNTO';
}

export function problemaDasPartes(
  partes: readonly ParteDigitada[],
  valorCentavos: Centavos,
  adiantou: QuemAdiantou,
): string | null {
  if (partes.length < MINIMO_DE_PARTES) return 'Divida em pelo menos duas partes.';
  if (valorCentavos <= 0) return 'Estorno não se divide: a compra dividida tem valor maior que zero.';
  if (partes.some((p) => p.valorCentavos <= 0)) return 'Toda parte precisa de um valor maior que zero.';
  if (partes.some((p) => p.destino === 'TERCEIRO' && chaveDoTerceiro(p.terceiroNome) === '')) {
    return 'Diga quem vai devolver cada parte de terceiro.';
  }
  const chaves = partes.map(chaveDoDestino);
  if (new Set(chaves).size !== chaves.length) {
    return 'Cada destino aparece numa parte só: junte as partes repetidas.';
  }
  const temTerceiro = partes.some((p) => p.destino === 'TERCEIRO');
  if (temTerceiro && adiantou.escopo === 'PESSOAL' && adiantou.membroId === null) {
    return 'Diga quem adiantou o dinheiro.';
  }
  return null;
}

export function validarPartes(
  partes: readonly ParteDigitada[],
  valorCentavos: Centavos,
  adiantou: QuemAdiantou,
): string | null {
  const problema = problemaDasPartes(partes, valorCentavos, adiantou);
  if (problema) return problema;
  const soma = partes.reduce((acc, p) => acc + p.valorCentavos, 0);
  if (soma !== valorCentavos) {
    return `As partes não fecham com o valor da compra: ${descreverSoma(soma, valorCentavos)}.`;
  }
  return null;
}

export function desdobrarParcela<P extends ParteDaCompra>(
  valorParcela: Centavos,
  partes: readonly P[],
  adiantou: QuemAdiantou,
): ItemDaParcela<P>[] {
  const fatias = fatiasDaParcela(valorParcela, partes.map((p) => p.valorCentavos));
  return partes.map((parte, i) => {
    const valorCentavos = fatias[i] ?? 0;
    if (parte.destino === 'MEMBRO') {
      if (parte.membroId === null) throw new Error('Parte de membro sem membro');
      return { parte, valorCentavos, escopo: 'PESSOAL', membroId: parte.membroId, ehReembolso: false };
    }
    if (parte.destino === 'CONJUNTO') {
      return { parte, valorCentavos, escopo: 'CONJUNTO', membroId: null, ehReembolso: false };
    }
    return {
      parte,
      valorCentavos,
      escopo: adiantou.escopo,
      membroId: adiantou.escopo === 'PESSOAL' ? adiantou.membroId : null,
      ehReembolso: true,
    };
  });
}

type ItemSemParte = Omit<ItemDaParcela<ParteDaCompra>, 'parte'>;

export function itensDoResumo(compra: CompraDoResumo, valorParcela: Centavos): ParcelaResumo[] {
  const itens: ItemSemParte[] =
    compra.partes.length === 0
      ? [
          {
            valorCentavos: valorParcela,
            escopo: compra.escopo,
            membroId: compra.membroId,
            ehReembolso: compra.ehReembolso,
          },
        ]
      : desdobrarParcela(valorParcela, compra.partes, compra);

  return itens.map((item): ParcelaResumo =>
    item.escopo === 'PESSOAL'
      ? {
          contaId: compra.contaId,
          escopo: 'PESSOAL',
          ...(item.membroId ? { membroId: item.membroId } : {}),
          valorCentavos: item.valorCentavos,
          ehReembolso: item.ehReembolso,
        }
      : {
          contaId: compra.contaId,
          escopo: 'CONJUNTO',
          valorCentavos: item.valorCentavos,
          cotas: ratear(item.valorCentavos, compra.pesos),
          ehReembolso: item.ehReembolso,
        },
  );
}

export function valorDoCasal(valorParcela: Centavos, partes: readonly ParteDaCompra[]): Centavos {
  const fatias = fatiasDaParcela(valorParcela, partes.map((p) => p.valorCentavos));
  return partes.reduce((acc, parte, i) => (parte.destino === 'TERCEIRO' ? acc : acc + (fatias[i] ?? 0)), 0);
}

const LISTA_DE_NOMES = new Intl.ListFormat('pt-BR', { style: 'long', type: 'conjunction' });

export function nomesDosTerceiros(nomes: readonly string[]): string | null {
  return nomes.length === 0 ? null : LISTA_DE_NOMES.format(nomes);
}
```

- [ ] **Passo 4: Rodar e ver passar**

Run: `npx vitest run src/domain/partes.test.ts`
Expected: PASS, 34 testes.

- [ ] **Passo 5: A entrada de `partes.ts` em `docs/api/dominio.md`**

Rode `npx vitest run scripts/docs-api.test.ts`: falha, listando os exports novos de
`src/domain/partes.ts`. Acrescente em `docs/api/dominio.md`, logo depois da seção `## a-receber.ts`
(antes de `## agrupamento.ts`):

````markdown
## partes.ts

A compra dividida: uma compra cujo valor se divide em partes, cada uma com o seu destino. A parte
é da compra; o que aparece num mês é a **fatia** dela na parcela daquele mês, calculada na
leitura, como a cota do rateio. Ver o
[design da compra dividida](../specs/2026-12-13-compra-dividida-design.md) e as
[regras de negócio](../regras-de-negocio.md#16-compra-dividida).

### `DestinoDaParte`, `ParteDigitada`, `ParteDaCompra`, `QuemAdiantou`

Tipos. `DestinoDaParte` é `MEMBRO`, `CONJUNTO` ou `TERCEIRO`. `ParteDigitada` é a parte como o
painel manda: o membro pelo id, o terceiro pelo **nome** digitado (o id só existe depois da
gravação resolver o nome). `ParteDaCompra` é o mínimo de uma parte gravada para fatiar e
desdobrar: destino, `membroId` (só em `MEMBRO`) e o valor. `QuemAdiantou` é o escopo e o membro
do lançamento, que numa compra dividida dizem quem adiantou o dinheiro das partes de terceiros.

### `ItemDaParcela`, `CompraDoResumo`

Tipos. `ItemDaParcela<P>` é uma parte numa parcela: a parte inteira (do tipo que entrou), a
fatia, e o escopo, o membro e a marca de reembolso com que ela entra no Resumo e na grade.
`CompraDoResumo` é o que `itensDoResumo` precisa do lançamento: conta, escopo, membro, a marca de
reembolso, os pesos do rateio e as partes (vazio na compra sem divisão).

### `MAXIMO_DE_PARTES`

20: o teto de partes numa compra, no esquema da action e no botão *+ Parte*. Só impede entrada
absurda.

### `fatiasDaParcela(valorParcela, valores): Centavos[]`

A fatia de cada parte numa parcela.

- **Regra:** a parcela na proporção de cada valor sobre **a soma dos valores**, truncada nos
  centavos; a sobra vai para a **primeira** parte; a soma das fatias é sempre exatamente a
  parcela. Parcela negativa dá fatias negativas.
- **Por quê:** proporção sobre a soma das partes, e não sobre o valor da compra, para que cada
  parcela continue somando certo mesmo se as duas coisas divergirem (o código do bloco 2, numa
  volta pela Vercel, muda o valor de uma compra dividida sem saber das partes). A sobra na
  primeira parte é a mesma escolha do rateio: determinística, nunca alterna. A conta é em
  `BigInt` porque parcela vezes parte passa de 2^53 em valor grande.
- **Lança:** `Partes sem valor para fatiar a parcela`, para lista vazia ou soma ≤ 0. A validação
  impede isso antes de qualquer gravação, então é defeito.

### `escalarPartes(partes, valorCentavos): ParteDigitada[]`

As mesmas partes levadas a outro valor, na mesma proporção (`fatiasDaParcela`).

- **Regra:** o destino e o nome ficam; só o valor muda.
- **Por quê:** editar *só esta* muda o valor de uma parcela e cria um lançamento para ela; as
  partes dele precisam somar o valor novo para a próxima edição não recusar. As fatias exibidas
  são as mesmas que a proporção daria sem escalar.

### `descreverSoma(soma, valor): string`

O totalizador do painel: "R$ 200,00 de R$ 300,00 — faltam R$ 100,00", "… — passou R$ 20,00",
ou só "R$ 300,00 de R$ 300,00" quando fecha.

### `problemaDasPartes(partes, valorCentavos, adiantou): string | null`

O que impede salvar, sem olhar a soma.

- **Regra:** nesta ordem: menos de duas partes; compra de valor ≤ 0 (*Estorno não se divide*);
  parte de valor ≤ 0; parte de terceiro sem nome; destino repetido (membro pelo id, Conjunto,
  terceiro pela [chave](#chavedoterceironome-string)); parte de terceiro sem quem adiantou
  (`PESSOAL` sem membro). Devolve a frase de tela, com acento.
- **Por quê:** separada de `validarPartes` porque o painel mostra a soma no totalizador a cada
  tecla, e repetir ali "as partes não fecham" seria dizer a mesma coisa duas vezes.

### `validarPartes(partes, valorCentavos, adiantou): string | null`

`problemaDasPartes` e, se nada impede, a soma: "As partes não fecham com o valor da compra:
‹descreverSoma›." `null` é válido.

- **Regra:** a soma fecha com o valor **digitado**, na mesma unidade: o total quando se digitou o
  total, a parcela quando se digitou a parcela.
- **Por quê:** o painel e a gravação chamam a mesma função, e o servidor recusa com a mesma frase
  que o painel mostrou.

### `desdobrarParcela(valorParcela, partes, adiantou): ItemDaParcela<P>[]`

Uma parcela de compra dividida em itens, um por parte, na ordem das partes.

- **Regra:** `MEMBRO` vira `PESSOAL` daquele membro; `CONJUNTO` vira `CONJUNTO`; `TERCEIRO` vira
  reembolso com o escopo e o membro de quem adiantou. O valor é a fatia.
- **Lança:** `Parte de membro sem membro`, para uma parte `MEMBRO` com `membroId` nulo: a
  gravação nunca a cria.

### `itensDoResumo(compra, valorParcela): ParcelaResumo[]`

Os itens que [`calcularResumo`](#calcularresumoparcelas-membroids-contaids-resumomes) consome
para uma parcela.

- **Regra:** a compra sem divisão é um item, como sempre foi (`PESSOAL` com o membro, se houver;
  `CONJUNTO` com as cotas de `ratear` sobre a parcela). A dividida é um item por parte, pelo
  `desdobrarParcela`, e o Conjunto de cada parte é rateado sobre a **fatia**.
- **Por quê:** `calcularResumo` já soma item a item e não muda; muda só o que entra nele. O
  *Somado* continua sendo a soma das parcelas inteiras, porque a soma das fatias é a parcela.

### `valorDoCasal(valorParcela, partes): Centavos`

A soma das fatias que não são de terceiro: o que os gráficos contam de uma parcela dividida.
Zero quando todas as partes são de terceiros.

### `nomesDosTerceiros(nomes): string | null`

Os nomes juntos como se fala: "Fulana", "Fulana e Beltrana", "Fulana, Beltrana e Ciclana";
`null` sem nome. A busca casa e mostra *a receber de* com eles.
````

As âncoras `#calcularresumoparcelas-membroids-contaids-resumomes` e `#chavedoterceironome-string`
são as dos cabeçalhos que já existem em `docs/api/dominio.md`. A seção `16. Compra dividida` de
`regras-de-negocio.md` nasce na Tarefa 8.

- [ ] **Passo 6: Rodar tudo**

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: sem erro de tipo nem de lint; **309 passed | 102 skipped (411)**.

- [ ] **Passo 7: Commit**

```bash
git add src/domain/partes.ts src/domain/partes.test.ts docs/api/dominio.md
git commit -m "$(cat <<'EOF'
Cria o dominio das partes de uma compra dividida

A fatia de cada parte na parcela e calculada na leitura, como a cota do
rateio, e a validacao mora no dominio para o painel e o servidor
recusarem com a mesma frase.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Tarefa 2: O modelo no banco, e `devedorNome` sai do código

**Arquivos:**
- Modificar: `prisma/schema.prisma`
- Criar: `prisma/migrations/20261213120000_partes_da_compra/migration.sql`
- Modificar: `src/server/repositorios/lancamento.ts`
- Modificar: `src/server/repositorios/lancamento.test.ts`, `src/server/repositorios/terceiro.test.ts`,
  `src/server/repositorios/configuracao.test.ts`
- Modificar: `docs/api/servidor.md`

**Interfaces:**
- Produz, no Prisma Client: `prisma.parteDoLancamento`, `prisma.parteRecebida` (chave composta
  `parteId_numero`), o enum `DestinoDaParte`, e as relações `Lancamento.partes`,
  `Membro.partes`, `Terceiro.partes`, `ParteDoLancamento.recebidas`. `Lancamento` deixa de ter o
  campo `devedorNome` no client.

- [ ] **Passo 1: Acrescentar as partes ao `schema.prisma`, ainda com `devedorNome`**

Depois do `enum StatusReembolso`, acrescente:

```prisma
enum DestinoDaParte {
  MEMBRO
  CONJUNTO
  TERCEIRO
}
```

Em `model Membro`, junto de `rateios Rateio[]`: `partes      ParteDoLancamento[]`.
Em `model Terceiro`, junto de `lancamentos Lancamento[]`: `partes      ParteDoLancamento[]`.
Em `model Lancamento`, junto de `rateios    Rateio[]`: `partes     ParteDoLancamento[]`.

Depois de `model Rateio`, acrescente:

```prisma
model ParteDoLancamento {
  id            String         @id @default(cuid())
  ordem         Int
  valorCentavos Int
  destino       DestinoDaParte

  lancamentoId String
  // A coerencia entre destino e os dois ids e da gravacao: o banco nao confere.
  membroId     String?
  terceiroId   String?

  lancamento Lancamento      @relation(fields: [lancamentoId], references: [id], onDelete: Cascade)
  membro     Membro?         @relation(fields: [membroId], references: [id])
  terceiro   Terceiro?       @relation(fields: [terceiroId], references: [id])
  recebidas  ParteRecebida[]

  @@unique([lancamentoId, ordem])
  @@index([terceiroId])
}

model ParteRecebida {
  numero  Int
  parteId String
  parte   ParteDoLancamento @relation(fields: [parteId], references: [id], onDelete: Cascade)

  @@id([parteId, numero])
}
```

Run: `npx prisma validate`
Expected: `The schema at prisma\schema.prisma is valid`.

- [ ] **Passo 2: Gerar a migration, que só acrescenta**

`devedorNome` **ainda está** no schema neste passo, de propósito: assim a diferença tem só as
tabelas novas.

```bash
mkdir -p prisma/migrations/20261213120000_partes_da_compra
git show HEAD:prisma/schema.prisma > schema-antes.tmp.prisma
npx prisma migrate diff --from-schema-datamodel schema-antes.tmp.prisma --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/20261213120000_partes_da_compra/migration.sql
rm schema-antes.tmp.prisma
```

Abra o arquivo gerado. Ele tem que ter, e só isso: `CREATE TYPE "DestinoDaParte"`, `CREATE TABLE
"ParteDoLancamento"`, `CREATE TABLE "ParteRecebida"` (com `PRIMARY KEY ("parteId","numero")`), o
índice de `terceiroId`, o índice único de `(lancamentoId, ordem)` e quatro `FOREIGN KEY` — a de
`lancamentoId` e a de `parteId` com `ON DELETE CASCADE`. Acrescente no topo, antes do primeiro
comando:

```sql
-- Bloco 3: so acrescenta. Vai para producao antes do push (armadilha 23);
-- o codigo no ar nessa janela nao conhece as partes e nao cria nenhuma.
```

Run: `grep -c "devedorNome\|DROP" prisma/migrations/20261213120000_partes_da_compra/migration.sql`
Expected: `0`. Se der outro número, a migration apaga algo: pare e avise.

Run: `head -3 prisma/migrations/20261213120000_partes_da_compra/migration.sql`
Expected: o comentário do bloco 3 e, logo depois, `-- CreateEnum`. Se o Prisma tiver escrito
alguma linha que não é SQL (um aviso de variáveis de ambiente, por exemplo), apague-a.

- [ ] **Passo 3: Tirar `devedorNome` do `schema.prisma`**

Em `model Lancamento`, apague as duas linhas:

```prisma
  // O codigo nao le mais: so e gravado para a volta ao deploy anterior mostrar os nomes.
  devedorNome     String?
```

A coluna continua no banco, aceitando nulo; o Prisma deixa de lê-la e de gravá-la. **Não gere
migration deste passo**: a remoção da coluna é a segunda migration, do Fechamento.

Run: `npx prisma validate && npx prisma generate`
Expected: válido, e `Generated Prisma Client`.

- [ ] **Passo 4: `lancamento.ts` para de gravar `devedorNome`**

Run: `npx tsc --noEmit`
Expected: FAIL, com erros em `src/server/repositorios/lancamento.ts` e nos três testes de banco.

Em `src/server/repositorios/lancamento.ts`, substitua o bloco que vai do comentário
`// devedorNome ainda e gravado para a volta ao deploy anterior; o codigo nao le mais.` (logo
acima de `type TerceiroResolvido`) até o fim de `terceiroPrevisto` por:

```ts
type TerceiroResolvido = { terceiroId: string | null };

const SEM_TERCEIRO: TerceiroResolvido = { terceiroId: null };

function terceiroDoOriginal(original: { terceiroId: string | null }): TerceiroResolvido {
  return { terceiroId: original.terceiroId };
}

function camposDeReembolso(ehReembolso: boolean, terceiro: TerceiroResolvido) {
  if (!ehReembolso) return { statusReembolso: null, ...SEM_TERCEIRO };
  return { statusReembolso: 'PENDENTE' as const, ...terceiro };
}

// Escreve no banco: so chame depois das recusas, senao a fatura travada deixa terceiro orfao.
async function terceiroDaEntrada(db: ClienteBanco, entrada: EntradaLancamento): Promise<TerceiroResolvido> {
  if (!entrada.ehReembolso) return SEM_TERCEIRO;
  const nome = nomeDoTerceiro(entrada.terceiroNome ?? '');
  if (nome === '') throw new Error('Reembolso sem terceiro: diga quem vai devolver.');
  return { terceiroId: (await resolverTerceiro(db, nome)).id };
}

async function terceiroPrevisto(db: ClienteBanco, entrada: EntradaLancamento): Promise<TerceiroResolvido | null> {
  if (!entrada.ehReembolso) return SEM_TERCEIRO;
  const achado = await acharTerceiro(db, entrada.terceiroNome ?? '');
  return achado ? { terceiroId: achado.id } : null;
}
```

Em `separar`, apague a linha `devedorNome: original.devedorNome,`.

Em `semMudanca`, troque

```ts
  const chaves = (Object.keys(campos) as (keyof typeof campos)[]).filter((chave) => chave !== 'devedorNome');
```

por

```ts
  const chaves = Object.keys(campos) as (keyof typeof campos)[];
```

- [ ] **Passo 5: Os testes de banco param de ler `devedorNome` pelo Prisma**

Em `src/server/repositorios/lancamento.test.ts`:

- No caso `'liga o reembolso a um terceiro novo, com o nome aparado, e grava o texto junto'`,
  troque o título para `'liga o reembolso a um terceiro novo, com o nome aparado'` e apague a
  linha `expect(salvo.devedorNome).toBe('Tia Cida');`.
- No caso `'reusa o terceiro de outra grafia do mesmo nome'`, apague
  `expect((await comTerceiro(segundo)).devedorNome).toBe('Tia Cida');`.
- Nos casos `'ignora o terceiro quando a marca esta desligada'` e `'desfaz a ligacao ao desligar
  a marca numa edicao, e o terceiro fica no cadastro'`, apague `expect(salvo.devedorNome).toBeNull();`.
- No caso `'so esta muda o valor de um reembolso antigo sem terceiro sem exigir o nome'`, troque
  `data: { terceiroId: null, devedorNome: null }` por `data: { terceiroId: null }`.
- No caso `'sem mudar nada nao divide, mesmo com o texto antigo em outra grafia'`, troque
  `await prisma.lancamento.update({ where: { id }, data: { devedorNome: 'tia cida' } });` por:

```ts
    await prisma.$executeRaw`UPDATE "Lancamento" SET "devedorNome" = 'tia cida' WHERE id = ${id}`;
```

Em `src/server/repositorios/configuracao.test.ts`, apague a linha
`expect((await prisma.lancamento.findUniqueOrThrow({ where: { id: resultado.id } })).devedorNome).toBe('Fulana');`.

Em `src/server/repositorios/terceiro.test.ts`, no helper `reembolsoAntigo`, troque o
`prisma.lancamento.update` por:

```ts
    await prisma.lancamento.update({
      where: { id: resultado.id },
      data: {
        statusReembolso: extras.comum ? null : 'PENDENTE',
        ...(extras.criadoEm ? { criadoEm: extras.criadoEm } : {}),
        ...(extras.deletadoEm ? { deletadoEm: extras.deletadoEm } : {}),
      },
    });
    await prisma.$executeRaw`UPDATE "Lancamento" SET "devedorNome" = ${devedorNome} WHERE id = ${resultado.id}`;
```

Esses testes gravam a coluna por SQL porque ela saiu do client; eles e os de `ligar_terceiros()`
e `chave_terceiro` saem junto com a segunda migration, no Fechamento.

- [ ] **Passo 6: As tabelas em `docs/api/servidor.md`**

Na entrada `### \`Lancamento\``, troque o item de `devedorNome` por:

```markdown
- `devedorNome`: saiu do `schema.prisma` no bloco 3, e o código não o lê nem o grava. A coluna
  continua no banco, nula em todo lançamento gravado desde então, até a migration de remoção, que
  roda depois do push do bloco 3 (ver o
  [design da compra dividida, 5.2](../specs/2026-12-13-compra-dividida-design.md#52-duas-migrations-em-dois-momentos)).
```

No mesmo `### \`Lancamento\``, depois do item de `terceiroId`, acrescente:

```markdown
- Na compra **dividida** (com `partes`), `statusReembolso` e `terceiroId` ficam nulos: quem é
  reembolso são as partes de terceiros. `escopo` e `membroId` dizem **quem adiantou** o dinheiro
  delas; numa divisão só do casal, a gravação grava `CONJUNTO`.
```

Depois da entrada `### \`Rateio\``, acrescente:

```markdown
### `ParteDoLancamento`

Uma parte de uma compra dividida. Só a compra dividida tem partes, no mínimo duas; a compra sem
divisão não ganha linha aqui e vale como uma parte única de 100%. Apagar o lançamento apaga as
partes (`Cascade`).

- `ordem`: a posição no painel, a partir de 0. A sobra de centavos da fatia vai para a de menor
  ordem. O par `(lancamentoId, ordem)` é único.
- `valorCentavos`: o valor da parte, na mesma unidade do valor digitado da compra (o total ou a
  parcela). A soma das partes fecha com ele.
- `destino`, `membroId`, `terceiroId`: `MEMBRO` tem `membroId`; `TERCEIRO` tem `terceiroId`;
  `CONJUNTO` não tem nenhum. O banco não confere isso: a gravação confere (ver
  [`validarPartes`](dominio.md#validarpartespartes-valorcentavos-adiantou-string--null)).
- A **fatia** de uma parte numa parcela não é gravada: sai de
  [`fatiasDaParcela`](dominio.md#fatiasdaparcelavalorparcela-valores-centavos) na leitura.

### `ParteRecebida`

O terceiro de uma parte já devolveu a parcela `numero`. Existir a linha é ter sido devolvido. A
chave é o par `(parteId, numero)`, e apagar a parte apaga as marcas (`Cascade`). O recebido da
compra sem divisão continua em `Parcela.reembolsoRecebido`.

### `DestinoDaParte`

`MEMBRO`, `CONJUNTO` e `TERCEIRO`.
```

Confira as duas âncoras de `dominio.md` contra os cabeçalhos da Tarefa 1; se o GitHub gerar
outra, use a dele.

- [ ] **Passo 7: Rodar tudo**

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: sem erro; **309 passed | 102 skipped (411)**.

Run: `npm run test:banco`
Expected: o runner aplica `20261213120000_partes_da_compra` na branch de teste, e **411 passed**.

- [ ] **Passo 8: Commit**

```bash
git add prisma/schema.prisma prisma/migrations/20261213120000_partes_da_compra src/server/repositorios/lancamento.ts src/server/repositorios/lancamento.test.ts src/server/repositorios/terceiro.test.ts src/server/repositorios/configuracao.test.ts docs/api/servidor.md
git commit -m "$(cat <<'EOF'
Cria as tabelas das partes e para de gravar devedorNome

A migration so acrescenta, para ir ao banco antes do push. devedorNome
sai do schema ja neste bloco para a volta a este deploy continuar
possivel depois que a coluna sumir.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Tarefa 3: Uma linha por parte na leitura

**Arquivos:**
- Modificar: `src/server/repositorios/resumo.ts`, `src/server/repositorios/busca.ts`,
  `src/server/repositorios/graficos.ts`
- Criar: `src/server/repositorios/partes.test.ts`
- Modificar: `docs/api/servidor.md`

**Interfaces:**
- Consome (Tarefa 1): `desdobrarParcela`, `itensDoResumo`, `valorDoCasal`, `nomesDosTerceiros`,
  `type DestinoDaParte`.
- Produz, em `src/server/repositorios/resumo.ts`:
  - `type ParteDaDivisao = { id: string; destino: DestinoDaParte; membroId: string | null; terceiroId: string | null; terceiroNome: string | null; valorCentavos: number }`
  - `type DivisaoDaCompra = { escopo: 'PESSOAL' | 'CONJUNTO'; membroId: string | null; partes: ParteDaDivisao[] }`
  - `LinhaGrade` ganha `chaveDaLinha: string` (única na grade: `parcelaId`, ou
    `parcelaId:parteId`), `parcelaValorCentavos: number` (a parcela inteira),
    `parte: ParteDaDivisao | null` (a parte desta linha) e `divisao: DivisaoDaCompra | null` (a
    compra inteira, para o painel). Em linha de parte, `valorCentavos` é a **fatia**, e `escopo`,
    `membroId`, `ehReembolso` e `terceiroNome` são os da parte.
  - `LinhaAReceber` ganha `parteId: string | null` e `parcelaValorCentavos: number`.

- [ ] **Passo 1: Escrever os testes de banco, que falham**

`src/server/repositorios/partes.test.ts`:

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { chaveDoTerceiro } from '@/domain/terceiro';
import { prisma } from '../db';
import { buscarLancamentos } from './busca';
import { carregarParcelasParaGraficos } from './graficos';
import { criarLancamento, type EntradaLancamento } from './lancamento';
import { carregarLinhasDaGrade, carregarParcelasDaCompetencia, carregarReembolsosDaCompetencia } from './resumo';

// Apaga dado do banco apontado: so roda pelo npm run test:banco, nunca com TESTE_DESTRUTIVO=1 a mao.
const podeDestruir = process.env.TESTE_DESTRUTIVO === '1';

describe.skipIf(!podeDestruir)('compra dividida', () => {
  let categoriaId: string;
  let membroA: string;
  let membroB: string;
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
    await prisma.terceiro.deleteMany();
    await prisma.fatura.deleteMany();
  }

  beforeAll(async () => {
    await exigirBancoLivre();
    categoriaId = (await prisma.categoria.findFirstOrThrow()).id;
    const membros = await prisma.membro.findMany({ where: { ativo: true }, orderBy: { criadoEm: 'asc' } });
    const [a, b] = membros;
    if (!a || !b) throw new Error('Preciso de dois membros ativos para estes testes.');
    membroA = a.id;
    membroB = b.id;
  });

  // Conferir o banco e uma vez, no beforeAll; limpar e sempre, no beforeEach. Junta-los reintroduz o bug.
  beforeEach(async () => {
    await limpar();
  });

  // O beforeEach so limpa antes de cada caso: sem este afterAll, o ultimo caso fica no banco.
  afterAll(async () => {
    await limpar();
  });

  const entrada = (): EntradaLancamento => ({
    descricao: 'jantar',
    valorCentavos: 30000,
    origemValor: 'POR_PARCELA',
    dataCompra: '2026-08-01',
    numeroParcelas: 1,
    escopo: 'PESSOAL',
    contaId: 'conta-c6',
    categoriaId,
    membroId: membroA,
  });

  async function criarOk(dados: EntradaLancamento = entrada()): Promise<string> {
    const resultado = await criarLancamento(dados);
    if (!resultado.ok) throw new Error(`criarLancamento recusado: ${resultado.motivo}`);
    return resultado.id;
  }

  type ParteDireta = { destino: 'MEMBRO' | 'CONJUNTO' | 'TERCEIRO'; valorCentavos: number; membroId?: string; terceiro?: string };

  // Grava as partes direto no banco, como a gravacao com partes (Tarefa 4) gravaria.
  async function dividirDireto(lancamentoId: string, partes: ParteDireta[]): Promise<string[]> {
    const ids: string[] = [];
    for (const [ordem, parte] of partes.entries()) {
      const terceiroId = parte.terceiro
        ? (
            await prisma.terceiro.upsert({
              where: { chave: chaveDoTerceiro(parte.terceiro) },
              create: { nome: parte.terceiro, chave: chaveDoTerceiro(parte.terceiro) },
              update: {},
            })
          ).id
        : null;
      const criada = await prisma.parteDoLancamento.create({
        data: {
          lancamentoId,
          ordem,
          valorCentavos: parte.valorCentavos,
          destino: parte.destino,
          membroId: parte.membroId ?? null,
          terceiroId,
        },
      });
      ids.push(criada.id);
    }
    const temConjunto = partes.some((p) => p.destino === 'CONJUNTO');
    if (temConjunto && (await prisma.rateio.count({ where: { lancamentoId } })) === 0) {
      await prisma.rateio.createMany({
        data: [membroA, membroB].map((membroId) => ({ lancamentoId, membroId, percentual: 50 })),
      });
    }
    return ids;
  }

  const JANTAR: ParteDireta[] = [
    { destino: 'CONJUNTO', valorCentavos: 10000 },
    { destino: 'TERCEIRO', valorCentavos: 10000, terceiro: 'Fulana' },
    { destino: 'TERCEIRO', valorCentavos: 10000, terceiro: 'Beltrana' },
  ];

  describe('leitura', () => {
    it('a grade mostra uma linha por parte, na fatia e na secao do destino', async () => {
      const id = await criarOk();
      await dividirDireto(id, [
        { destino: 'CONJUNTO', valorCentavos: 10000 },
        { destino: 'TERCEIRO', valorCentavos: 10000, terceiro: 'Fulana' },
        { destino: 'MEMBRO', valorCentavos: 10000, membroId: membroB },
      ]);

      const linhas = await carregarLinhasDaGrade('2026-08');

      expect(
        linhas.map((l) => ({
          escopo: l.escopo,
          membroId: l.membroId,
          valorCentavos: l.valorCentavos,
          ehReembolso: l.ehReembolso,
          terceiroNome: l.terceiroNome,
          parcelaValorCentavos: l.parcelaValorCentavos,
        })),
      ).toEqual([
        { escopo: 'CONJUNTO', membroId: null, valorCentavos: 10000, ehReembolso: false, terceiroNome: null, parcelaValorCentavos: 30000 },
        { escopo: 'PESSOAL', membroId: membroA, valorCentavos: 10000, ehReembolso: true, terceiroNome: 'Fulana', parcelaValorCentavos: 30000 },
        { escopo: 'PESSOAL', membroId: membroB, valorCentavos: 10000, ehReembolso: false, terceiroNome: null, parcelaValorCentavos: 30000 },
      ]);
      expect(new Set(linhas.map((l) => l.chaveDaLinha)).size).toBe(3);
      expect(linhas[0]?.divisao).toMatchObject({ escopo: 'PESSOAL', membroId: membroA });
      expect(linhas[0]?.divisao?.partes).toHaveLength(3);
      expect(linhas.map((l) => l.parte?.destino)).toEqual(['CONJUNTO', 'TERCEIRO', 'MEMBRO']);
    });

    it('a compra sem divisao continua uma linha so, com a chave de sempre', async () => {
      await criarOk();

      const [linha, ...resto] = await carregarLinhasDaGrade('2026-08');

      expect(resto).toHaveLength(0);
      expect(linha?.chaveDaLinha).toBe(linha?.parcelaId);
      expect(linha?.parte).toBeNull();
      expect(linha?.divisao).toBeNull();
      expect(linha?.parcelaValorCentavos).toBe(linha?.valorCentavos);
    });

    it('o Resumo recebe um item por parte, e as fatias somam a parcela', async () => {
      const id = await criarOk();
      await dividirDireto(id, JANTAR);

      const itens = await carregarParcelasDaCompetencia('2026-08');

      expect(itens).toHaveLength(3);
      expect(itens.reduce((soma, i) => soma + i.valorCentavos, 0)).toBe(30000);
      expect(itens.filter((i) => i.ehReembolso)).toHaveLength(2);
      expect(itens.find((i) => i.escopo === 'CONJUNTO')?.cotas).toHaveLength(2);
    });

    it('o A receber traz so as partes de terceiros, com a fatia e o recebido de cada uma', async () => {
      const id = await criarOk({ ...entrada(), numeroParcelas: 2 });
      const [, fulana] = await dividirDireto(id, [
        { destino: 'CONJUNTO', valorCentavos: 15000 },
        { destino: 'TERCEIRO', valorCentavos: 7500, terceiro: 'Fulana' },
        { destino: 'TERCEIRO', valorCentavos: 7500, terceiro: 'Beltrana' },
      ]);
      if (!fulana) throw new Error('parte da Fulana nao gravada');
      await prisma.parteRecebida.create({ data: { parteId: fulana, numero: 1 } });

      const linhas = await carregarReembolsosDaCompetencia('2026-08');

      expect(
        linhas.map((l) => ({
          terceiroNome: l.terceiroNome,
          valorCentavos: l.valorCentavos,
          recebido: l.recebido,
          numero: l.numero,
          parcelaValorCentavos: l.parcelaValorCentavos,
        })),
      ).toEqual([
        { terceiroNome: 'Fulana', valorCentavos: 7500, recebido: true, numero: 1, parcelaValorCentavos: 30000 },
        { terceiroNome: 'Beltrana', valorCentavos: 7500, recebido: false, numero: 1, parcelaValorCentavos: 30000 },
      ]);
      expect(linhas[0]?.parteId).toBe(fulana);
      expect(linhas[0]?.escopo).toBe('PESSOAL');
    });

    it('o reembolso sem divisao continua no A receber sem parte', async () => {
      await criarOk({ ...entrada(), ehReembolso: true, terceiroNome: 'Tia Cida' });

      const [linha] = await carregarReembolsosDaCompetencia('2026-08');

      expect(linha?.parteId).toBeNull();
      expect(linha?.valorCentavos).toBe(30000);
      expect(linha?.parcelaValorCentavos).toBe(30000);
    });

    it('a busca casa por qualquer terceiro da compra e mostra os dois nomes', async () => {
      const id = await criarOk();
      await dividirDireto(id, JANTAR);

      const resultado = await buscarLancamentos('beltrana', '2026-08');

      expect(resultado.total).toBe(1);
      expect(resultado.itens[0]?.terceiroNome).toBe('Fulana e Beltrana');
      expect(resultado.itens[0]?.ehReembolso).toBe(true);
    });

    it('os graficos contam so as partes do casal, e deixam fora a compra so de terceiros', async () => {
      const jantar = await criarOk();
      await dividirDireto(jantar, [
        { destino: 'CONJUNTO', valorCentavos: 10000 },
        { destino: 'TERCEIRO', valorCentavos: 10000, terceiro: 'Fulana' },
        { destino: 'MEMBRO', valorCentavos: 10000, membroId: membroB },
      ]);
      const deOutros = await criarOk({ ...entrada(), descricao: 'presente de outros', valorCentavos: 10000 });
      await dividirDireto(deOutros, [
        { destino: 'TERCEIRO', valorCentavos: 5000, terceiro: 'Fulana' },
        { destino: 'TERCEIRO', valorCentavos: 5000, terceiro: 'Beltrana' },
      ]);

      const parcelas = await carregarParcelasParaGraficos();

      expect(parcelas.map((p) => p.valorCentavos)).toEqual([20000]);
    });
  });
});
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx tsc --noEmit`
Expected: FAIL — `Property 'chaveDaLinha' does not exist on type 'LinhaGrade'` e afins.

- [ ] **Passo 3: As linhas por parte em `resumo.ts`**

Em `src/server/repositorios/resumo.ts`, troque os imports do topo por:

```ts
import { desdobrarParcela, itensDoResumo, type DestinoDaParte } from '@/domain/partes';
import type { ParcelaResumo } from '@/domain/totais';
import { prisma } from '../db';
```

Antes de `export type LinhaGrade`, acrescente:

```ts
export type ParteDaDivisao = {
  id: string;
  destino: DestinoDaParte;
  membroId: string | null;
  terceiroId: string | null;
  terceiroNome: string | null;
  valorCentavos: number;
};

export type DivisaoDaCompra = {
  escopo: 'PESSOAL' | 'CONJUNTO';
  membroId: string | null;
  partes: ParteDaDivisao[];
};
```

Em `LinhaGrade`, acrescente `chaveDaLinha: string;` logo depois de `parcelaId: string;`,
`parcelaValorCentavos: number;` logo depois de `valorCentavos: number;`, e no fim:

```ts
  parte: ParteDaDivisao | null;
  divisao: DivisaoDaCompra | null;
```

Substitua `carregarParcelasDaCompetencia` por:

```ts
export async function carregarParcelasDaCompetencia(
  competencia: string,
): Promise<ParcelaResumo[]> {
  const parcelas = await prisma.parcela.findMany({
    where: { competencia, ...PARCELA_VISIVEL },
    select: {
      valorCentavos: true,
      lancamento: {
        select: {
          contaId: true,
          escopo: true,
          membroId: true,
          statusReembolso: true,
          // A ordem importa: ratear() da a sobra de centavos ao primeiro peso, e absorveSobra vai na frente.
          rateios: {
            select: { membroId: true, percentual: true },
            orderBy: [{ membro: { absorveSobra: 'desc' } }, { membro: { criadoEm: 'asc' } }],
          },
          partes: {
            select: { destino: true, membroId: true, valorCentavos: true },
            orderBy: { ordem: 'asc' },
          },
        },
      },
    },
  });

  return parcelas.flatMap(({ valorCentavos, lancamento }) =>
    itensDoResumo(
      {
        contaId: lancamento.contaId,
        escopo: lancamento.escopo,
        membroId: lancamento.membroId,
        ehReembolso: lancamento.statusReembolso !== null,
        pesos: lancamento.rateios,
        partes: lancamento.partes,
      },
      valorCentavos,
    ),
  );
}
```

Substitua `carregarLinhasDaGrade` por:

```ts
export async function carregarLinhasDaGrade(
  competencia: string,
  contaId?: string,
): Promise<LinhaGrade[]> {
  const parcelas = await prisma.parcela.findMany({
    where: {
      competencia,
      ...PARCELA_VISIVEL,
      ...(contaId ? { lancamento: { contaId, deletadoEm: null } } : {}),
    },
    include: {
      lancamento: {
        include: {
          membro: { select: { nome: true } },
          categoria: { select: { nome: true } },
          conta: { select: { nome: true } },
          terceiro: { select: { nome: true } },
          partes: {
            orderBy: { ordem: 'asc' },
            include: { membro: { select: { nome: true } }, terceiro: { select: { nome: true } } },
          },
        },
      },
    },
    orderBy: [{ lancamento: { dataCompra: 'asc' } }, { numero: 'asc' }],
  });

  return parcelas.flatMap((p): LinhaGrade[] => {
    const l = p.lancamento;
    const base = {
      parcelaId: p.id,
      lancamentoId: p.lancamentoId,
      versao: l.versao,
      dataCompra: l.dataCompra,
      descricao: l.descricao,
      lancamentoValorCentavos: l.valorCentavos,
      origemValor: l.origemValor,
      categoriaId: l.categoriaId,
      categoriaNome: l.categoria.nome,
      numero: p.numero,
      numeroParcelas: l.numeroParcelas,
      parcelaInicial: l.parcelaInicial,
      parcelaFinal: l.parcelaFinal ?? l.numeroParcelas,
      parcelaValorCentavos: p.valorCentavos,
      contaId: l.contaId,
      contaNome: l.conta.nome,
    };

    if (l.partes.length === 0) {
      const ehReembolso = l.statusReembolso !== null;
      return [
        {
          ...base,
          chaveDaLinha: p.id,
          escopo: l.escopo,
          membroId: l.membroId,
          membroNome: l.membro?.nome ?? null,
          valorCentavos: p.valorCentavos,
          ehReembolso,
          terceiroNome: ehReembolso ? (l.terceiro?.nome ?? null) : null,
          parte: null,
          divisao: null,
        },
      ];
    }

    const nomes = new Map<string, string>();
    if (l.membroId && l.membro) nomes.set(l.membroId, l.membro.nome);
    for (const parte of l.partes) if (parte.membroId && parte.membro) nomes.set(parte.membroId, parte.membro.nome);

    const divisao: DivisaoDaCompra = {
      escopo: l.escopo,
      membroId: l.membroId,
      partes: l.partes.map((parte) => ({
        id: parte.id,
        destino: parte.destino,
        membroId: parte.membroId,
        terceiroId: parte.terceiroId,
        terceiroNome: parte.terceiro?.nome ?? null,
        valorCentavos: parte.valorCentavos,
      })),
    };

    return desdobrarParcela(p.valorCentavos, divisao.partes, divisao).map((item) => ({
      ...base,
      chaveDaLinha: `${p.id}:${item.parte.id}`,
      escopo: item.escopo,
      membroId: item.membroId,
      membroNome: item.membroId ? (nomes.get(item.membroId) ?? null) : null,
      valorCentavos: item.valorCentavos,
      ehReembolso: item.ehReembolso,
      terceiroNome: item.parte.terceiroNome,
      parte: item.parte,
      divisao,
    }));
  });
}
```

Em `LinhaAReceber`, acrescente no fim:

```ts
  parteId: string | null;
  parcelaValorCentavos: number;
```

Substitua `carregarReembolsosDaCompetencia` por:

```ts
export async function carregarReembolsosDaCompetencia(
  competencia: string,
): Promise<LinhaAReceber[]> {
  const parcelas = await prisma.parcela.findMany({
    where: {
      competencia,
      ...PARCELA_VISIVEL,
      lancamento: {
        deletadoEm: null,
        OR: [{ statusReembolso: { not: null } }, { partes: { some: { destino: 'TERCEIRO' } } }],
      },
    },
    select: {
      numero: true,
      valorCentavos: true,
      reembolsoRecebido: true,
      lancamento: {
        select: {
          id: true,
          versao: true,
          descricao: true,
          numeroParcelas: true,
          escopo: true,
          membroId: true,
          terceiroId: true,
          terceiro: { select: { nome: true } },
          membro: { select: { nome: true } },
          conta: { select: { nome: true } },
          partes: {
            orderBy: { ordem: 'asc' },
            select: {
              id: true,
              destino: true,
              membroId: true,
              terceiroId: true,
              valorCentavos: true,
              terceiro: { select: { nome: true } },
              recebidas: { select: { numero: true } },
            },
          },
        },
      },
    },
    orderBy: [{ lancamento: { dataCompra: 'asc' } }, { numero: 'asc' }],
  });

  return parcelas.flatMap((p): LinhaAReceber[] => {
    const l = p.lancamento;
    const base = {
      lancamentoId: l.id,
      versao: l.versao,
      descricao: l.descricao,
      numero: p.numero,
      numeroParcelas: l.numeroParcelas,
      escopo: l.escopo,
      membroNome: l.membro?.nome ?? null,
      contaNome: l.conta.nome,
      parcelaValorCentavos: p.valorCentavos,
    };

    if (l.partes.length === 0) {
      return [
        {
          ...base,
          valorCentavos: p.valorCentavos,
          terceiroId: l.terceiroId,
          terceiroNome: l.terceiro?.nome ?? null,
          recebido: p.reembolsoRecebido,
          parteId: null,
        },
      ];
    }

    return desdobrarParcela(p.valorCentavos, l.partes, l)
      .filter((item) => item.ehReembolso)
      .map((item) => ({
        ...base,
        valorCentavos: item.valorCentavos,
        terceiroId: item.parte.terceiroId,
        terceiroNome: item.parte.terceiro?.nome ?? null,
        recebido: item.parte.recebidas.some((r) => r.numero === p.numero),
        parteId: item.parte.id,
      }));
  });
}
```

- [ ] **Passo 4: A busca casa por qualquer terceiro das partes**

Em `src/server/repositorios/busca.ts`, acrescente o import
`import { nomesDosTerceiros } from '@/domain/partes';`. No `select` do `findMany`, depois de
`membro: { select: { nome: true } },`, acrescente:

```ts
      partes: {
        select: { destino: true, terceiro: { select: { nome: true } } },
        orderBy: { ordem: 'asc' },
      },
```

Troque o trecho de `const encontrados = ...` até o fim da função por:

```ts
  const comTerceiros = lancamentos.map((l) => {
    const deTerceiros = l.partes.filter((p) => p.destino === 'TERCEIRO');
    const dividida = l.partes.length > 0;
    const ehReembolso = dividida ? deTerceiros.length > 0 : l.statusReembolso !== null;
    const terceiroNome = dividida
      ? nomesDosTerceiros(deTerceiros.flatMap((p) => (p.terceiro ? [p.terceiro.nome] : [])))
      : ehReembolso
        ? (l.terceiro?.nome ?? null)
        : null;
    return { ...l, ehReembolso, terceiroNome };
  });

  const encontrados = comTerceiros.filter((l) =>
    correspondeABusca(busca, { descricao: l.descricao, terceiroNome: l.terceiroNome, parcelas: l.parcelas }),
  );

  return {
    total: encontrados.length,
    itens: encontrados.slice(0, limite).map((l) => {
      const ativas = l.parcelas.filter((p) => !p.cancelada).map((p) => p.competencia);
      return {
        lancamentoId: l.id,
        descricao: l.descricao,
        dataCompra: l.dataCompra,
        totalCentavos: l.parcelas.reduce((soma, p) => soma + p.valorCentavos, 0),
        numeroParcelas: l.numeroParcelas,
        faixa: faixaDoLancamento(l),
        contaNome: l.conta.nome,
        categoriaNome: l.categoria.nome,
        membroNome: l.membro?.nome ?? null,
        escopo: l.escopo,
        ehReembolso: l.ehReembolso,
        terceiroNome: l.terceiroNome,
        primeiraCompetencia: ativas[0] ?? null,
        ultimaCompetencia: ativas[ativas.length - 1] ?? null,
        competenciaDestino: competenciaDeDestino(ativas, competenciaDeOrigem),
      };
    }),
  };
}
```

- [ ] **Passo 5: Os gráficos contam só o casal**

Substitua `src/server/repositorios/graficos.ts` por:

```ts
import type { ParcelaDeGrafico } from '@/domain/graficos';
import { valorDoCasal } from '@/domain/partes';
import { prisma } from '../db';

export async function carregarParcelasParaGraficos(): Promise<ParcelaDeGrafico[]> {
  const parcelas = await prisma.parcela.findMany({
    where: {
      cancelada: false,
      lancamento: { deletadoEm: null, statusReembolso: null },
    },
    select: {
      competencia: true,
      numero: true,
      valorCentavos: true,
      lancamento: {
        select: {
          categoria: { select: { nome: true, cor: true } },
          partes: { select: { destino: true, membroId: true, valorCentavos: true }, orderBy: { ordem: 'asc' } },
        },
      },
    },
  });

  return parcelas.flatMap((p) => {
    const { partes, categoria } = p.lancamento;
    const valorCentavos = partes.length === 0 ? p.valorCentavos : valorDoCasal(p.valorCentavos, partes);
    if (partes.length > 0 && valorCentavos === 0) return [];
    return [
      {
        competencia: p.competencia,
        numero: p.numero,
        valorCentavos,
        categoriaNome: categoria.nome,
        categoriaCor: categoria.cor,
      },
    ];
  });
}
```

- [ ] **Passo 6: Rodar os tipos e a suíte sem banco**

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: sem erro; **309 passed | 109 skipped (418)** (os 7 casos novos são pulados sem banco).

- [ ] **Passo 7: Rodar os testes de banco**

Run: `npm run test:banco -- src/server/repositorios/partes.test.ts`
Expected: PASS, 7 testes.

Run: `npm run test:banco`
Expected: **418 passed**.

- [ ] **Passo 8: O contrato em `docs/api/servidor.md`**

Run: `npx vitest run scripts/docs-api.test.ts`
Expected: FAIL, faltando `ParteDaDivisao` e `DivisaoDaCompra`.

Na seção `## repositorios/resumo.ts`, troque a frase de abertura de `### \`LinhaGrade\`` e acrescente
os itens novos, para ficar:

```markdown
### `LinhaGrade`

Uma parcela na grade do mês, ou, numa compra dividida, **uma parte de uma parcela**. **A grade
mostra parcela, nunca lançamento** ([decisão](../decisoes.md#a-grade-mostra-parcela-nunca-lançamento)).

- `chaveDaLinha` é única na grade: o `parcelaId` na compra sem divisão, `parcelaId:parteId` na
  dividida, onde várias linhas têm a mesma parcela. É a chave do React, do botão de editar e do
  controle de alcance da exclusão.
- `valorCentavos` é o valor **da linha**: a parcela, ou a **fatia** da parte na parcela.
  `parcelaValorCentavos` é a parcela inteira, igual a `valorCentavos` na compra sem divisão; a
  marca *parte de R$ X* mostra esse.
- `lancamentoValorCentavos` é o valor **digitado** na criação do lançamento. Com `origemValor`
  `TOTAL` ele diverge da parcela, porque a parcela é uma fração. O digitado é o que o formulário
  de edição precisa reenviar para não encolher o total ao salvar sem mudar nada.
- Numa linha de parte, `escopo`, `membroId`, `membroNome`, `ehReembolso` e `terceiroNome` são
  os **da parte** (a seção onde ela aparece): a parte de terceiro vai para a seção de quem
  adiantou, com o nome do terceiro.
- `parte` é a parte desta linha (`null` sem divisão); `divisao` é a compra inteira, quem
  adiantou e todas as partes na ordem gravada, para o painel abrir a compra a partir de
  qualquer linha.
- `parcelaInicial` e `parcelaFinal` são a faixa que o lançamento desta linha grava, com
  `parcelaFinal` já resolvido (nulo no banco é `numeroParcelas`): a tela calcula alcance e
  trava com ela.
- `terceiroNome` é o do cadastro; `null` em lançamento comum e em reembolso antigo, gravado
  antes de o terceiro ser obrigatório, sem nome.
- `versao` é a do lançamento, para o lock otimista da edição.

### `ParteDaDivisao`, `DivisaoDaCompra`

Tipos. `ParteDaDivisao` é uma parte gravada como a tela a lê: id, destino, membro, terceiro (id
e nome do cadastro) e o valor **da parte** (o digitado, não a fatia). `DivisaoDaCompra` é o
escopo e o membro do lançamento, que dizem quem adiantou, e as partes na ordem gravada.
```

Em `### \`carregarParcelasDaCompetencia\``, acrescente à **Regra**: "Cada parcela passa por
[`itensDoResumo`](dominio.md#itensdoresumocompra-valorparcela-parcelaresumo): a compra dividida
entra como um item por parte, com a fatia."

Em `### \`carregarLinhasDaGrade\``, acrescente à **Regra**: "A compra dividida dá uma linha por
parte em cada parcela, na ordem das partes, pelo
[`desdobrarParcela`](dominio.md#desdobrarparcelavalorparcela-partes-adiantou-itemdaparcelap)."

Em `### \`LinhaAReceber\``, acrescente:

```markdown
- `parteId` é a parte de terceiro desta linha, numa compra dividida (`null` sem divisão); é com
  ele que a marca de recebido vai para a parte certa. `valorCentavos` é então a **fatia** da
  parte, e `parcelaValorCentavos`, a parcela inteira, que a segunda linha mostra como *parte de
  R$ X*.
- Na parte de terceiro, `escopo` e `membroNome` são os de **quem adiantou**.
```

Em `### \`carregarReembolsosDaCompetencia\``, acrescente à **Regra**: "Traz também a compra
dividida que tem parte de terceiro, uma linha por parte de terceiro, com o recebido daquela
parte naquela parcela (`ParteRecebida`)."

Na entrada de `buscarLancamentos` (seção `## repositorios/busca.ts`), acrescente à **Regra**:
"Na compra dividida, `terceiroNome` são os nomes dos terceiros das partes juntos por
[`nomesDosTerceiros`](dominio.md#nomesdosterceirosnomes-string--null), e casa por qualquer um;
`ehReembolso` é ter parte de terceiro. Continua uma linha por compra."

Na entrada de `carregarParcelasParaGraficos` (seção `## repositorios/graficos.ts`), acrescente à
**Regra**: "Na compra dividida, o valor é o das partes do casal
([`valorDoCasal`](dominio.md#valordocasalvalorparcela-partes-centavos)); a parcela cujas partes
são todas de terceiros fica fora."

Confira as âncoras contra os cabeçalhos da Tarefa 1.

Run: `npm test`
Expected: **309 passed | 109 skipped (418)**.

- [ ] **Passo 9: Commit**

```bash
git add src/server/repositorios/resumo.ts src/server/repositorios/busca.ts src/server/repositorios/graficos.ts src/server/repositorios/partes.test.ts docs/api/servidor.md
git commit -m "$(cat <<'EOF'
Le a compra dividida como uma linha por parte

O Resumo, a grade, o A receber e os graficos recebem cada parte como um
item com a fatia, e o calculo da matriz nao muda: muda so o que entra
nele.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Tarefa 4: Gravar a compra dividida

**Arquivos:**
- Modificar: `src/server/repositorios/lancamento.ts`
- Modificar: `src/server/actions/lancamento.ts`
- Modificar: `src/server/repositorios/partes.test.ts`
- Modificar: `docs/api/servidor.md`

**Interfaces:**
- Consome (Tarefa 1): `validarPartes`, `escalarPartes`, `MAXIMO_DE_PARTES`,
  `type ParteDigitada`, `type QuemAdiantou`, `type DestinoDaParte`.
- Produz: `EntradaLancamento.partes?: ParteDigitada[] | undefined`. `criarLancamento` e
  `editarLancamento` gravam as partes nos três alcances; `separar` copia as partes para o
  pedaço. O esquema de `acaoCriarLancamento` e `acaoEditarLancamento` aceita `partes`.

- [ ] **Passo 1: Escrever os testes de banco, que falham**

Em `src/server/repositorios/partes.test.ts`, troque o import de `./lancamento` por:

```ts
import { criarLancamento, editarLancamento, type EntradaLancamento } from './lancamento';
```

e acrescente `import type { ParteDigitada } from '@/domain/partes';` aos imports. Dentro do
`describe` de fora, depois de `const JANTAR = ...`, acrescente:

```ts
  async function travarFatura(competencia: string): Promise<void> {
    await prisma.fatura.create({
      data: {
        contaId: 'conta-c6',
        competencia,
        dataFechamento: `${competencia}-04`,
        dataVencimento: `${competencia}-10`,
        status: 'TRAVADA',
        travadaEm: new Date(),
      },
    });
  }

  const partesDoJantar = (): ParteDigitada[] => [
    { destino: 'CONJUNTO', valorCentavos: 10000 },
    { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 10000 },
    { destino: 'TERCEIRO', terceiroNome: 'Beltrana', valorCentavos: 10000 },
  ];

  const jantar = (extras: Partial<EntradaLancamento> = {}): EntradaLancamento => ({
    ...entrada(),
    partes: partesDoJantar(),
    ...extras,
  });

  const partesDe = (lancamentoId: string) =>
    prisma.parteDoLancamento.findMany({
      where: { lancamentoId },
      orderBy: { ordem: 'asc' },
      include: { terceiro: true, recebidas: { orderBy: { numero: 'asc' } } },
    });
```

E, depois do `describe('leitura', ...)`, ainda dentro do de fora:

```ts
  describe('gravacao', () => {
    it('cria a compra dividida com as partes na ordem e o terceiro de cada uma', async () => {
      const id = await criarOk(
        jantar({
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 10000 },
            { destino: 'TERCEIRO', terceiroNome: '  Fulana ', valorCentavos: 10000 },
            { destino: 'TERCEIRO', terceiroNome: 'beltrana', valorCentavos: 10000 },
          ],
        }),
      );

      const salvo = await prisma.lancamento.findUniqueOrThrow({ where: { id } });
      const partes = await partesDe(id);
      expect(partes.map((p) => [p.ordem, p.destino, p.valorCentavos, p.terceiro?.nome ?? null])).toEqual([
        [0, 'CONJUNTO', 10000, null],
        [1, 'TERCEIRO', 10000, 'Fulana'],
        [2, 'TERCEIRO', 10000, 'beltrana'],
      ]);
      expect(salvo.statusReembolso).toBeNull();
      expect(salvo.terceiroId).toBeNull();
      expect(salvo.escopo).toBe('PESSOAL');
      expect(salvo.membroId).toBe(membroA);
      expect(await prisma.rateio.count({ where: { lancamentoId: id } })).toBe(2);
    });

    it('a divisao so do casal grava Conjunto como quem adiantou', async () => {
      const id = await criarOk(
        jantar({
          partes: [
            { destino: 'MEMBRO', membroId: membroA, valorCentavos: 21000 },
            { destino: 'MEMBRO', membroId: membroB, valorCentavos: 9000 },
          ],
        }),
      );

      const salvo = await prisma.lancamento.findUniqueOrThrow({ where: { id } });
      expect(salvo.escopo).toBe('CONJUNTO');
      expect(salvo.membroId).toBeNull();
      const linhas = await carregarLinhasDaGrade('2026-08');
      expect(linhas.map((l) => [l.membroId, l.valorCentavos])).toEqual([
        [membroA, 21000],
        [membroB, 9000],
      ]);
    });

    it('recusa partes que nao fecham com o valor, sem gravar nada', async () => {
      await expect(
        criarLancamento(jantar({ partes: partesDoJantar().slice(0, 2) })),
      ).rejects.toThrow('As partes não fecham com o valor da compra');

      expect(await prisma.lancamento.count()).toBe(0);
      expect(await prisma.terceiro.count()).toBe(0);
    });

    it('recusa o mesmo terceiro em duas partes, por outra grafia', async () => {
      await expect(
        criarLancamento(
          jantar({
            partes: [
              { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 15000 },
              { destino: 'TERCEIRO', terceiroNome: 'fulána', valorCentavos: 15000 },
            ],
          }),
        ),
      ).rejects.toThrow('Cada destino aparece numa parte só');
    });

    it('nao cria terceiro quando a fatura travada recusa a compra dividida', async () => {
      await travarFatura('2026-08');

      const resultado = await criarLancamento(jantar());

      expect(resultado.ok).toBe(false);
      expect(await prisma.terceiro.count()).toBe(0);
    });

    it('ignora a marca de reembolso numa compra dividida', async () => {
      const id = await criarOk(jantar({ ehReembolso: true, terceiroNome: 'Ciclana' }));

      const salvo = await prisma.lancamento.findUniqueOrThrow({ where: { id } });
      expect(salvo.statusReembolso).toBeNull();
      expect(salvo.terceiroId).toBeNull();
      expect(await prisma.terceiro.findUnique({ where: { chave: 'ciclana' } })).toBeNull();
    });

    it('editar todas troca as partes, e o terceiro que saiu fica no cadastro', async () => {
      const id = await criarOk(jantar());

      const resultado = await editarLancamento(
        id,
        1,
        jantar({
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 15000 },
            { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 15000 },
          ],
        }),
      );

      expect(resultado).toEqual({ ok: true });
      expect((await partesDe(id)).map((p) => [p.destino, p.valorCentavos])).toEqual([
        ['CONJUNTO', 15000],
        ['TERCEIRO', 15000],
      ]);
      expect(await prisma.terceiro.count()).toBe(2);
    });

    it('desfazer a divisao apaga as partes', async () => {
      const id = await criarOk(jantar());

      const resultado = await editarLancamento(id, 1, entrada());

      expect(resultado).toEqual({ ok: true });
      expect(await partesDe(id)).toHaveLength(0);
      expect((await carregarLinhasDaGrade('2026-08')).map((l) => l.valorCentavos)).toEqual([30000]);
    });

    it('esta e as seguintes: o pedaco novo leva as partes novas, o anterior guarda as antigas', async () => {
      const id = await criarOk(jantar({ numeroParcelas: 3 }));

      const resultado = await editarLancamento(
        id,
        1,
        jantar({
          numeroParcelas: 3,
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 15000 },
            { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 15000 },
          ],
        }),
        'ESTA_E_SEGUINTES',
        2,
      );

      expect(resultado).toEqual({ ok: true });
      const pedacos = await prisma.lancamento.findMany({ orderBy: { parcelaInicial: 'asc' } });
      expect(pedacos).toHaveLength(2);
      const [antes, depois] = pedacos;
      if (!antes || !depois) throw new Error('pedacos faltando');
      expect(await partesDe(antes.id)).toHaveLength(3);
      expect((await partesDe(depois.id)).map((p) => p.valorCentavos)).toEqual([15000, 15000]);
    });

    it('so esta no meio: os tres pedacos tem partes, e o do meio escalado ao valor novo', async () => {
      const id = await criarOk(
        jantar({
          numeroParcelas: 3,
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 10000 },
            { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 20000 },
          ],
        }),
      );

      const resultado = await editarLancamento(id, 1, { ...entrada(), valorCentavos: 15000 }, 'SO_ESTA', 2);

      expect(resultado).toEqual({ ok: true });
      const pedacos = await prisma.lancamento.findMany({ orderBy: { parcelaInicial: 'asc' } });
      expect(pedacos.map((p) => p.parcelaInicial)).toEqual([1, 2, 3]);
      const valores = await Promise.all(
        pedacos.map(async (p) => (await partesDe(p.id)).map((parte) => parte.valorCentavos)),
      );
      expect(valores).toEqual([
        [10000, 20000],
        [5000, 10000],
        [10000, 20000],
      ]);
    });

    it('so esta de valor zero numa compra dividida e recusado', async () => {
      const id = await criarOk(jantar({ numeroParcelas: 2 }));

      await expect(
        editarLancamento(id, 1, { ...entrada(), valorCentavos: 0 }, 'SO_ESTA', 2),
      ).rejects.toThrow('Estorno não se divide');
    });

    it('salvar esta e as seguintes sem mudar nada nao divide a compra dividida', async () => {
      const dados = jantar({ numeroParcelas: 4 });
      const id = await criarOk(dados);

      const resultado = await editarLancamento(id, 1, dados, 'ESTA_E_SEGUINTES', 3);

      expect(resultado).toEqual({ ok: true });
      expect(await prisma.lancamento.count()).toBe(1);
    });

    it('mudar so as partes num mes travado e recusado, sem criar o terceiro novo', async () => {
      const id = await criarOk(jantar({ numeroParcelas: 2 }));
      await travarFatura('2026-08');

      const resultado = await editarLancamento(
        id,
        1,
        jantar({
          numeroParcelas: 2,
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 15000 },
            { destino: 'TERCEIRO', terceiroNome: 'Ciclana', valorCentavos: 15000 },
          ],
        }),
      );

      expect(resultado).toMatchObject({ ok: false, motivo: 'FATURA_TRAVADA' });
      expect(await prisma.terceiro.findUnique({ where: { chave: 'ciclana' } })).toBeNull();
    });
  });
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx tsc --noEmit`
Expected: FAIL — `Object literal may only specify known properties, and 'partes' does not exist
in type 'EntradaLancamento'`.

- [ ] **Passo 3: As partes na gravação, em `lancamento.ts`**

Em `src/server/repositorios/lancamento.ts`:

**3a.** Acrescente aos imports:

```ts
import {
  escalarPartes,
  validarPartes,
  type DestinoDaParte,
  type ParteDigitada,
  type QuemAdiantou,
} from '@/domain/partes';
```

**3b.** Em `EntradaLancamento`, depois de `terceiroNome?: string | undefined;`, acrescente:

```ts
  partes?: ParteDigitada[] | undefined;
```

**3c.** Substitua o bloco que vai de `type TerceiroResolvido` até o fim de `terceiroPrevisto`
(o que a Tarefa 2 deixou) por:

```ts
type ParteResolvida = {
  destino: DestinoDaParte;
  valorCentavos: number;
  membroId: string | null;
  terceiroId: string | null;
};

// Quem recebe a compra: o terceiro do reembolso inteiro, ou as partes da compra dividida.
type Destinos = { terceiroId: string | null; partes: ParteResolvida[] };

const SEM_DESTINOS: Destinos = { terceiroId: null, partes: [] };

function dividida(entrada: EntradaLancamento): boolean {
  return (entrada.partes?.length ?? 0) > 0;
}

function quemAdiantou(entrada: EntradaLancamento): QuemAdiantou {
  return {
    escopo: entrada.escopo,
    membroId: entrada.escopo === 'PESSOAL' ? (entrada.membroId ?? null) : null,
  };
}

function exigirPartesValidas(entrada: EntradaLancamento): void {
  if (!dividida(entrada)) return;
  if (entrada.recorrenteId) throw new Error('Recorrente nao gera compra dividida.');
  const problema = validarPartes(entrada.partes ?? [], entrada.valorCentavos, quemAdiantou(entrada));
  if (problema) throw new Error(problema);
}

function parteSemTerceiro(parte: Exclude<ParteDigitada, { destino: 'TERCEIRO' }>): ParteResolvida {
  return {
    destino: parte.destino,
    valorCentavos: parte.valorCentavos,
    membroId: parte.destino === 'MEMBRO' ? parte.membroId : null,
    terceiroId: null,
  };
}

function camposDeReembolso(ehReembolso: boolean, terceiroId: string | null) {
  if (!ehReembolso) return { statusReembolso: null, terceiroId: null };
  return { statusReembolso: 'PENDENTE' as const, terceiroId };
}

// Escreve no banco: so chame depois das recusas, senao a fatura travada deixa terceiro orfao.
async function destinosDaEntrada(db: ClienteBanco, entrada: EntradaLancamento): Promise<Destinos> {
  if (dividida(entrada)) {
    const partes: ParteResolvida[] = [];
    for (const parte of entrada.partes ?? []) {
      partes.push(
        parte.destino === 'TERCEIRO'
          ? {
              destino: 'TERCEIRO',
              valorCentavos: parte.valorCentavos,
              membroId: null,
              terceiroId: (await resolverTerceiro(db, nomeDoTerceiro(parte.terceiroNome))).id,
            }
          : parteSemTerceiro(parte),
      );
    }
    return { terceiroId: null, partes };
  }
  if (!entrada.ehReembolso) return SEM_DESTINOS;
  const nome = nomeDoTerceiro(entrada.terceiroNome ?? '');
  if (nome === '') throw new Error('Reembolso sem terceiro: diga quem vai devolver.');
  return { terceiroId: (await resolverTerceiro(db, nome)).id, partes: [] };
}

// Procura sem criar: null quando algum terceiro digitado ainda nao existe, e a gravacao mudaria algo.
async function destinosPrevistos(db: ClienteBanco, entrada: EntradaLancamento): Promise<Destinos | null> {
  if (dividida(entrada)) {
    const partes: ParteResolvida[] = [];
    for (const parte of entrada.partes ?? []) {
      if (parte.destino !== 'TERCEIRO') {
        partes.push(parteSemTerceiro(parte));
        continue;
      }
      const achado = await acharTerceiro(db, parte.terceiroNome);
      if (!achado) return null;
      partes.push({ destino: 'TERCEIRO', valorCentavos: parte.valorCentavos, membroId: null, terceiroId: achado.id });
    }
    return { terceiroId: null, partes };
  }
  if (!entrada.ehReembolso) return SEM_DESTINOS;
  const achado = await acharTerceiro(db, entrada.terceiroNome ?? '');
  return achado ? { terceiroId: achado.id, partes: [] } : null;
}

// So esta nao resolve nome: terceiro e partes sao os do original, so com os valores escalados.
function destinosDoOriginal(original: Original, efetiva: EntradaLancamento): Destinos {
  const valores = (efetiva.partes ?? []).map((p) => p.valorCentavos);
  return {
    terceiroId: original.terceiroId,
    partes: original.partes.map((p, i) => ({
      destino: p.destino,
      valorCentavos: valores[i] ?? p.valorCentavos,
      membroId: p.membroId,
      terceiroId: p.terceiroId,
    })),
  };
}

function precisaDeRateio(escopo: 'PESSOAL' | 'CONJUNTO', destinos: Destinos): boolean {
  return escopo === 'CONJUNTO' || destinos.partes.some((p) => p.destino === 'CONJUNTO');
}
```

**3d.** Substitua `camposGravaveis` por:

```ts
function camposGravaveis(entrada: EntradaLancamento, destinos: Destinos) {
  const ehDividida = dividida(entrada);
  const soDoCasal = ehDividida && !destinos.partes.some((p) => p.destino === 'TERCEIRO');
  const escopo: 'PESSOAL' | 'CONJUNTO' = soDoCasal ? 'CONJUNTO' : entrada.escopo;
  return {
    descricao: entrada.descricao,
    valorCentavos: entrada.valorCentavos,
    origemValor: entrada.origemValor,
    dataCompra: entrada.dataCompra,
    numeroParcelas: entrada.numeroParcelas,
    escopo,
    contaId: entrada.contaId,
    categoriaId: entrada.categoriaId,
    membroId: escopo === 'PESSOAL' ? (entrada.membroId ?? null) : null,
    ...camposDeReembolso(entrada.ehReembolso === true && !ehDividida, destinos.terceiroId),
  };
}
```

**3e.** Em `lerOriginal`, troque o `include` por:

```ts
    include: {
      parcelas: { orderBy: { numero: 'asc' } },
      rateios: true,
      partes: {
        orderBy: { ordem: 'asc' },
        include: { terceiro: { select: { nome: true } }, recebidas: { select: { numero: true } } },
      },
    },
```

**3f.** Em `gravarParcelas`, nada muda de assinatura nesta tarefa. Substitua `gravarRateio` e
acrescente `gravarPartes` logo depois dele:

```ts
async function gravarRateio(db: ClienteBanco, lancamentoId: string, precisa: boolean): Promise<void> {
  if (!precisa) return;
  const membros = await db.membro.findMany({
    where: { ativo: true },
    orderBy: { criadoEm: 'asc' },
    select: { id: true },
  });
  const pesos = pesosMeioAMeio(membros.map((m) => m.id));
  await db.rateio.createMany({
    data: pesos.map((p) => ({ lancamentoId, membroId: p.membroId, percentual: p.percentual })),
  });
}

async function gravarPartes(db: ClienteBanco, lancamentoId: string, partes: readonly ParteResolvida[]): Promise<void> {
  if (partes.length === 0) return;
  await db.parteDoLancamento.createMany({
    data: partes.map((parte, ordem) => ({ lancamentoId, ordem, ...parte })),
  });
}
```

**3g.** Em `separar`, depois do bloco que copia `original.rateios`, antes do `return`,
acrescente:

```ts
  for (const parte of original.partes) {
    await db.parteDoLancamento.create({
      data: {
        lancamentoId: pedaco.id,
        ordem: parte.ordem,
        valorCentavos: parte.valorCentavos,
        destino: parte.destino,
        membroId: parte.membroId,
        terceiroId: parte.terceiroId,
      },
    });
  }
```

**3h.** Substitua `semMudanca` por (a assinatura troca `TerceiroResolvido` por `Destinos`):

```ts
function mesmasPartes(gravadas: readonly ParteResolvida[], novas: readonly ParteResolvida[]): boolean {
  return (
    gravadas.length === novas.length &&
    gravadas.every((g, i) => {
      const n = novas[i];
      return (
        n !== undefined &&
        n.destino === g.destino &&
        n.valorCentavos === g.valorCentavos &&
        n.membroId === g.membroId &&
        n.terceiroId === g.terceiroId
      );
    })
  );
}

function semMudanca(
  original: Original,
  efetiva: EntradaLancamento,
  destinos: Destinos,
  alcance: Faixa,
  faixaNova: Faixa,
  saem: readonly LinhaComparavel[],
  entram: readonly LinhaComparavel[],
): boolean {
  if (faixaNova.inicial !== alcance.inicial || faixaNova.final !== alcance.final) return false;

  const campos = camposGravaveis(efetiva, destinos);
  const chaves = Object.keys(campos) as (keyof typeof campos)[];
  if (!chaves.every((chave) => campos[chave] === original[chave])) return false;
  if (!mesmasPartes(original.partes, destinos.partes)) return false;

  return (
    saem.length === entram.length &&
    saem.every((linha, i) => {
      const nova = entram[i];
      return (
        nova !== undefined &&
        nova.numero === linha.numero &&
        nova.valorCentavos === linha.valorCentavos &&
        nova.competencia === linha.competencia
      );
    })
  );
}
```

**3i.** Substitua `soOValor` por:

```ts
function digitadaDoOriginal(parte: Original['partes'][number]): ParteDigitada {
  if (parte.destino === 'TERCEIRO') {
    return { destino: 'TERCEIRO', terceiroNome: parte.terceiro?.nome ?? '', valorCentavos: parte.valorCentavos };
  }
  if (parte.destino === 'MEMBRO') {
    return { destino: 'MEMBRO', membroId: parte.membroId ?? '', valorCentavos: parte.valorCentavos };
  }
  return { destino: 'CONJUNTO', valorCentavos: parte.valorCentavos };
}

function soOValor(original: Original, numero: number, valorCentavos: number): EntradaLancamento {
  const linha = original.parcelas.find((p) => p.numero === numero);
  if (!linha) throw new Error(`Lancamento ${original.id} nao tem parcela ${numero}`);
  return {
    descricao: original.descricao,
    valorCentavos,
    origemValor: original.origemValor,
    dataCompra: original.dataCompra,
    numeroParcelas: original.numeroParcelas,
    escopo: original.escopo,
    contaId: original.contaId,
    categoriaId: original.categoriaId,
    membroId: original.membroId ?? undefined,
    ehReembolso: original.statusReembolso !== null,
    competenciaManual: avancarCompetencia(linha.competencia, -(numero - 1)),
    ...(original.partes.length > 0
      ? { partes: escalarPartes(original.partes.map(digitadaDoOriginal), valorCentavos) }
      : {}),
  };
}
```

`escalarPartes` com valor ≤ 0 devolve fatias ≤ 0, e `exigirPartesValidas` recusa com *Estorno
não se divide*.

**3j.** Substitua `criarLancamento` por:

```ts
export async function criarLancamento(entrada: EntradaLancamento): Promise<ResultadoCriacao> {
  return prisma.$transaction(async (tx) => {
    exigirPartesValidas(entrada);
    const competenciaBase = await competenciaBaseDe(tx, entrada);
    const faixa: Faixa = { inicial: entrada.parcelaInicial ?? 1, final: entrada.numeroParcelas };
    const parcelas = gerarParcelas(paraParcelamento(entrada, competenciaBase), faixa);

    const travada = await travaEntre(tx, entrada.contaId, entrada.numeroParcelas, parcelas);
    if (travada) return recusa(travada);

    const destinos = await destinosDaEntrada(tx, entrada);
    const campos = camposGravaveis(entrada, destinos);

    const lancamento = await tx.lancamento.create({
      data: {
        ...campos,
        ...colunasDaFaixa(faixa, entrada.numeroParcelas),
        ...(entrada.recorrenteId && entrada.competenciaRecorrente
          ? {
              recorrenteId: entrada.recorrenteId,
              competenciaRecorrente: entrada.competenciaRecorrente,
            }
          : {}),
      },
    });

    await gravarParcelas(tx, lancamento.id, parcelas, campos.statusReembolso !== null, SEM_MARCAS);
    await gravarPartes(tx, lancamento.id, destinos.partes);
    await gravarRateio(tx, lancamento.id, precisaDeRateio(campos.escopo, destinos));
    return { ok: true, id: lancamento.id };
  });
}
```

**3k.** Em `editarLancamento`, faça estas trocas, na ordem em que aparecem:

- Logo depois de `const efetiva = soEsta ? soOValor(original, k, entrada.valorCentavos) : entrada;`,
  acrescente `exigirPartesValidas(efetiva);`.
- Troque o bloco do `previsto`:

```ts
    const previsto = soEsta
      ? destinosDoOriginal(original, efetiva)
      : plano.tipo === 'DIVIDIR'
        ? await destinosPrevistos(tx, efetiva)
        : null;
```

- Troque `const terceiro = soEsta ? terceiroDoOriginal(original) : await terceiroDaEntrada(tx, efetiva);` por:

```ts
    const destinos = soEsta ? destinosDoOriginal(original, efetiva) : await destinosDaEntrada(tx, efetiva);
    const campos = camposGravaveis(efetiva, destinos);
```

- No `updateMany`, troque `...camposGravaveis(efetiva, terceiro),` por `...campos,`.
- Troque o bloco `if (plano.tipo === 'NO_LUGAR') { ... }` e o que vem depois dele até o fim da
  transação por:

```ts
    if (plano.tipo === 'NO_LUGAR') {
      await gravarParcelas(tx, id, entram, campos.statusReembolso !== null, marcas);
      await tx.parteDoLancamento.deleteMany({ where: { lancamentoId: id } });
      await gravarPartes(tx, id, destinos.partes);
      await tx.rateio.deleteMany({ where: { lancamentoId: id } });
      await gravarRateio(tx, id, precisaDeRateio(campos.escopo, destinos));
      return { ok: true };
    }

    if (plano.depois) await separar(tx, original, plano.depois, null);

    const novo = await tx.lancamento.create({
      data: { ...campos, ...colunasDaFaixa(faixaNova, efetiva.numeroParcelas) },
    });
    await gravarParcelas(tx, novo.id, entram, campos.statusReembolso !== null, marcas);
    await gravarPartes(tx, novo.id, destinos.partes);
    await gravarRateio(tx, novo.id, precisaDeRateio(campos.escopo, destinos));
    return { ok: true };
```

Depois disso, `TerceiroResolvido`, `SEM_TERCEIRO`, `terceiroDoOriginal`, `terceiroDaEntrada` e
`terceiroPrevisto` não têm mais uso; o passo 3c já os tirou. Se o `tsc` acusar algum resto, apague.

- [ ] **Passo 4: O esquema da action aceita as partes**

Em `src/server/actions/lancamento.ts`, acrescente o import
`import { MAXIMO_DE_PARTES } from '@/domain/partes';` e, antes de `const esquema`:

```ts
const esquemaParte = z.discriminatedUnion('destino', [
  z.object({ destino: z.literal('MEMBRO'), membroId: z.string().min(1), valorCentavos: z.number().int() }),
  z.object({ destino: z.literal('CONJUNTO'), valorCentavos: z.number().int() }),
  z.object({
    destino: z.literal('TERCEIRO'),
    terceiroNome: z.string().trim().max(MAXIMO_DO_NOME_DO_TERCEIRO),
    valorCentavos: z.number().int(),
  }),
]);
```

No `z.object` de `esquema`, depois de `terceiroNome`, acrescente:

```ts
    partes: z.array(esquemaParte).max(MAXIMO_DE_PARTES).optional(),
```

- [ ] **Passo 5: Rodar**

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: sem erro; **309 passed | 122 skipped (431)**.

Run: `npm run test:banco -- src/server/repositorios/partes.test.ts`
Expected: PASS, 20 testes.

Run: `npm run test:banco`
Expected: **431 passed**. Os testes de `lancamento.test.ts` que já existiam continuam passando:
eles são a prova de que a compra sem divisão grava como antes.

- [ ] **Passo 6: O contrato em `docs/api/servidor.md`**

Em `### \`EntradaLancamento\``, acrescente o item:

```markdown
- `partes`: a divisão da compra, como o painel manda
  ([`ParteDigitada`](dominio.md#destinodaparte-partedigitada-partedacompra-quemadiantou)). Com
  partes, `ehReembolso` e `terceiroNome` são ignorados, e `escopo` e `membroId` dizem quem
  adiantou; sem parte de terceiro, a gravação grava `CONJUNTO`. Recorrente não manda partes.
```

Em `### \`criarLancamento\``, acrescente à **Regra**: "Com `partes`, valida primeiro, por
[`validarPartes`](dominio.md#validarpartespartes-valorcentavos-adiantou-string--null), e
resolve o terceiro de cada parte pela chave, com *upsert*, só depois da barreira, como o
terceiro do reembolso. Grava as partes na ordem recebida e o rateio 50/50 quando quem adiantou,
ou alguma parte, é Conjunto." e à **Lança**: "a frase de `validarPartes`, e `Recorrente nao gera
compra dividida.`; o painel confere antes, então do servidor é a defesa".

Em `### \`editarLancamento\``, acrescente à **Regra**: "As partes são da compra e seguem os três
alcances: *todas* troca as partes; *esta e as seguintes* dá ao pedaço novo as partes novas e
deixa as antigas no anterior; *só esta* não lê as partes digitadas: usa as do original,
escaladas ao valor novo por
[`escalarPartes`](dominio.md#escalarpartespartes-valorcentavos-partedigitada), sem resolver
nome. Salvar sem mudança compara também as partes, com o terceiro procurado sem criar." No
texto de `separar` (o terceiro item de "Três coisas valem para as gravações"), acrescente:
"Copia também as partes, com a mesma ordem."

- [ ] **Passo 7: Rodar a cobertura do contrato e commitar**

Run: `npm test`
Expected: **309 passed | 122 skipped (431)**.

```bash
git add src/server/repositorios/lancamento.ts src/server/actions/lancamento.ts src/server/repositorios/partes.test.ts docs/api/servidor.md
git commit -m "$(cat <<'EOF'
Grava a compra dividida nos tres alcances

As partes seguem os alcances de hoje, como o De quem: separar as copia,
e so esta escala as do original ao valor novo para elas continuarem
fechando com a compra. O terceiro de cada parte so nasce depois das
recusas.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Tarefa 5: O recebido por parte

**Arquivos:**
- Modificar: `src/server/repositorios/lancamento.ts`
- Modificar: `src/server/actions/lancamento.ts`
- Modificar: `src/server/repositorios/partes.test.ts`
- Modificar: `docs/api/servidor.md`

**Interfaces:**
- Consome (Tarefa 4): `Destinos`, `ParteResolvida`, `gravarPartes`, `separar`, `lerOriginal` com
  `partes.recebidas`.
- Produz: `marcarReembolso(id, versao, numero, recebido, parteId?: string)`, e o esquema de
  `acaoMarcarReembolso` aceita `parteId`. A gravação leva o recebido de cada terceiro entre a
  parcela (compra sem divisão) e a parte (compra dividida).

- [ ] **Passo 1: Escrever os testes de banco, que falham**

Em `src/server/repositorios/partes.test.ts`, troque o import de `./lancamento` por:

```ts
import {
  criarLancamento,
  editarLancamento,
  excluirLancamento,
  marcarReembolso,
  restaurarLancamento,
  type EntradaLancamento,
} from './lancamento';
```

Depois do `describe('gravacao', ...)`, ainda dentro do de fora, acrescente:

```ts
  describe('recebido por parte', () => {
    const parteDe = async (lancamentoId: string, terceiro: string) => {
      const parte = (await partesDe(lancamentoId)).find((p) => p.terceiro?.nome === terceiro);
      if (!parte) throw new Error(`sem parte de ${terceiro}`);
      return parte;
    };
    const recebidasDe = async (lancamentoId: string, terceiro: string) =>
      (await parteDe(lancamentoId, terceiro)).recebidas.map((r) => r.numero);

    it('marca a parte de um terceiro sem marcar a do outro, e desmarca', async () => {
      const id = await criarOk(jantar());
      const fulana = await parteDe(id, 'Fulana');

      expect(await marcarReembolso(id, 1, 1, true, fulana.id)).toEqual({ ok: true });
      expect(await recebidasDe(id, 'Fulana')).toEqual([1]);
      expect(await recebidasDe(id, 'Beltrana')).toEqual([]);

      expect(await marcarReembolso(id, 2, 1, false, fulana.id)).toEqual({ ok: true });
      expect(await recebidasDe(id, 'Fulana')).toEqual([]);
    });

    it('recusa marcar parte que nao e de terceiro, sem gastar a versao', async () => {
      const id = await criarOk(jantar());
      const [doConjunto] = await partesDe(id);
      if (!doConjunto) throw new Error('sem parte');

      expect(await marcarReembolso(id, 1, 1, true, doConjunto.id)).toEqual({ ok: false, motivo: 'NAO_E_REEMBOLSO' });
      expect((await prisma.lancamento.findUniqueOrThrow({ where: { id } })).versao).toBe(1);
    });

    it('recusa a segunda marcacao concorrente em vez de sobrescrever', async () => {
      const id = await criarOk(jantar());
      const fulana = await parteDe(id, 'Fulana');

      expect((await marcarReembolso(id, 1, 1, true, fulana.id)).ok).toBe(true);
      expect(await marcarReembolso(id, 1, 1, false, fulana.id)).toMatchObject({ ok: false, motivo: 'CONFLITO' });
      expect(await recebidasDe(id, 'Fulana')).toEqual([1]);
    });

    it('marcar parcela que nao existe falha sem gastar a versao', async () => {
      const id = await criarOk(jantar());
      const fulana = await parteDe(id, 'Fulana');

      await expect(marcarReembolso(id, 1, 7, true, fulana.id)).rejects.toThrow('nao tem parcela 7');
      expect((await prisma.lancamento.findUniqueOrThrow({ where: { id } })).versao).toBe(1);
    });

    it('o A receber mostra o recebido de cada parte', async () => {
      const id = await criarOk(jantar());
      const fulana = await parteDe(id, 'Fulana');
      await marcarReembolso(id, 1, 1, true, fulana.id);

      const linhas = await carregarReembolsosDaCompetencia('2026-08');

      expect(linhas.map((l) => [l.terceiroNome, l.recebido])).toEqual([
        ['Fulana', true],
        ['Beltrana', false],
      ]);
    });

    it('editar todas preserva o recebido de quem continua, e tira o de quem saiu', async () => {
      const id = await criarOk(jantar());
      await marcarReembolso(id, 1, 1, true, (await parteDe(id, 'Fulana')).id);
      await marcarReembolso(id, 2, 1, true, (await parteDe(id, 'Beltrana')).id);

      const resultado = await editarLancamento(
        id,
        3,
        jantar({
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 15000 },
            { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 15000 },
          ],
        }),
      );

      expect(resultado).toEqual({ ok: true });
      expect(await recebidasDe(id, 'Fulana')).toEqual([1]);
      expect(await prisma.parteRecebida.count()).toBe(1);
    });

    it('separar leva o recebido de cada parte junto com a parcela', async () => {
      const id = await criarOk(jantar({ numeroParcelas: 3 }));
      await marcarReembolso(id, 1, 3, true, (await parteDe(id, 'Fulana')).id);

      const resultado = await editarLancamento(id, 2, { ...entrada(), valorCentavos: 15000 }, 'SO_ESTA', 2);

      expect(resultado).toEqual({ ok: true });
      const ultimo = await prisma.lancamento.findFirstOrThrow({ where: { parcelaInicial: 3 } });
      expect(await recebidasDe(ultimo.id, 'Fulana')).toEqual([3]);
      expect(await recebidasDe(id, 'Fulana')).toEqual([]);
    });

    it('esta e as seguintes leva o recebido das parcelas do alcance para o pedaco novo', async () => {
      const id = await criarOk(jantar({ numeroParcelas: 3 }));
      await marcarReembolso(id, 1, 1, true, (await parteDe(id, 'Fulana')).id);
      await marcarReembolso(id, 2, 3, true, (await parteDe(id, 'Fulana')).id);

      const resultado = await editarLancamento(
        id,
        3,
        jantar({ numeroParcelas: 3, descricao: 'jantar (corrigido)' }),
        'ESTA_E_SEGUINTES',
        2,
      );

      expect(resultado).toEqual({ ok: true });
      const novo = await prisma.lancamento.findFirstOrThrow({ where: { parcelaInicial: 2 } });
      expect(await recebidasDe(id, 'Fulana')).toEqual([1]);
      expect(await recebidasDe(novo.id, 'Fulana')).toEqual([3]);
    });

    it('dividir um reembolso leva o recebido da parcela para a parte do terceiro', async () => {
      const id = await criarOk({ ...entrada(), numeroParcelas: 2, ehReembolso: true, terceiroNome: 'Tia Cida' });
      await marcarReembolso(id, 1, 1, true);

      const resultado = await editarLancamento(
        id,
        2,
        jantar({
          numeroParcelas: 2,
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 15000 },
            { destino: 'TERCEIRO', terceiroNome: 'Tia Cida', valorCentavos: 15000 },
          ],
        }),
      );

      expect(resultado).toEqual({ ok: true });
      expect(await recebidasDe(id, 'Tia Cida')).toEqual([1]);
      const parcelas = await prisma.parcela.findMany({ where: { lancamentoId: id }, orderBy: { numero: 'asc' } });
      expect(parcelas.map((p) => p.reembolsoRecebido)).toEqual([false, false]);
    });

    it('desfazer a divisao traz o recebido do terceiro de volta para a parcela', async () => {
      const id = await criarOk(
        jantar({
          numeroParcelas: 2,
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 15000 },
            { destino: 'TERCEIRO', terceiroNome: 'Tia Cida', valorCentavos: 15000 },
          ],
        }),
      );
      await marcarReembolso(id, 1, 2, true, (await parteDe(id, 'Tia Cida')).id);

      const resultado = await editarLancamento(id, 2, {
        ...entrada(),
        numeroParcelas: 2,
        ehReembolso: true,
        terceiroNome: 'Tia Cida',
      });

      expect(resultado).toEqual({ ok: true });
      const parcelas = await prisma.parcela.findMany({ where: { lancamentoId: id }, orderBy: { numero: 'asc' } });
      expect(parcelas.map((p) => p.reembolsoRecebido)).toEqual([false, true]);
      expect(await prisma.parteDoLancamento.count()).toBe(0);
    });

    it('excluir e restaurar levam a compra inteira, com as partes e o recebido', async () => {
      const id = await criarOk(jantar());
      await marcarReembolso(id, 1, 1, true, (await parteDe(id, 'Fulana')).id);

      expect(await excluirLancamento(id, 2)).toEqual({ ok: true });
      expect(await carregarLinhasDaGrade('2026-08')).toHaveLength(0);

      expect(await restaurarLancamento(id, 3)).toEqual({ ok: true });
      expect(await carregarLinhasDaGrade('2026-08')).toHaveLength(3);
      expect(await recebidasDe(id, 'Fulana')).toEqual([1]);
    });
  });
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx tsc --noEmit`
Expected: FAIL — `Expected 4 arguments, but got 5` nas chamadas de `marcarReembolso`.

- [ ] **Passo 3: As marcas por terceiro, em `lancamento.ts`**

**3a.** Substitua `Marcas`, `SEM_MARCAS`, `marcasDe` e `gravarParcelas` por:

```ts
type Marcas = {
  cancelados: ReadonlySet<number>;
  recebidos: ReadonlySet<number>;
  // O recebido acompanha o terceiro: so volta na parte, ou no reembolso inteiro, do mesmo terceiro.
  recebidosPorTerceiro: ReadonlyMap<string, ReadonlySet<number>>;
};

const SEM_MARCAS: Marcas = { cancelados: new Set(), recebidos: new Set(), recebidosPorTerceiro: new Map() };

function marcasDe(original: Original, saem: Original['parcelas']): Marcas {
  const numeros = new Set(saem.map((l) => l.numero));
  const recebidos = new Set(saem.filter((l) => l.reembolsoRecebido).map((l) => l.numero));
  const recebidosPorTerceiro = new Map<string, ReadonlySet<number>>();
  if (original.terceiroId !== null) recebidosPorTerceiro.set(original.terceiroId, recebidos);
  for (const parte of original.partes) {
    if (parte.terceiroId === null) continue;
    const daParte = parte.recebidas.map((r) => r.numero).filter((n) => numeros.has(n));
    recebidosPorTerceiro.set(parte.terceiroId, new Set(daParte));
  }
  return {
    cancelados: new Set(saem.filter((l) => l.cancelada).map((l) => l.numero)),
    recebidos,
    recebidosPorTerceiro,
  };
}

function recebeu(marcas: Marcas, terceiroId: string | null, numero: number): boolean {
  return terceiroId !== null && marcas.recebidosPorTerceiro.get(terceiroId)?.has(numero) === true;
}

async function gravarParcelas(
  db: ClienteBanco,
  lancamentoId: string,
  parcelas: readonly ParcelaGerada[],
  reembolso: { statusReembolso: 'PENDENTE' | null; terceiroId: string | null },
  marcas: Marcas,
): Promise<void> {
  const inteiro = reembolso.statusReembolso !== null;
  await db.parcela.createMany({
    data: parcelas.map((p) => ({
      ...p,
      lancamentoId,
      cancelada: marcas.cancelados.has(p.numero),
      // O reembolso que segue inteiro guarda o recebido mesmo trocando o terceiro, como antes das partes.
      reembolsoRecebido:
        inteiro && (marcas.recebidos.has(p.numero) || recebeu(marcas, reembolso.terceiroId, p.numero)),
    })),
  });
}
```

`marcasDe` usa `Original`, declarado mais abaixo no arquivo: tipo pode ser usado antes da
declaração, então não mova nada.

**3b.** Substitua `gravarPartes` por:

```ts
async function gravarPartes(
  db: ClienteBanco,
  lancamentoId: string,
  partes: readonly ParteResolvida[],
  marcas: Marcas,
  parcelas: readonly ParcelaGerada[],
): Promise<void> {
  if (partes.length === 0) return;
  const gravadas = await db.parteDoLancamento.createManyAndReturn({
    data: partes.map((parte, ordem) => ({ lancamentoId, ordem, ...parte })),
    select: { id: true, terceiroId: true },
  });
  const recebidas = gravadas.flatMap((parte) =>
    parcelas
      .filter((p) => recebeu(marcas, parte.terceiroId, p.numero))
      .map((p) => ({ parteId: parte.id, numero: p.numero })),
  );
  if (recebidas.length > 0) await db.parteRecebida.createMany({ data: recebidas });
}
```

**3c.** Em `separar`, troque o laço das partes (da Tarefa 4) por:

```ts
  for (const parte of original.partes) {
    const copia = await db.parteDoLancamento.create({
      data: {
        lancamentoId: pedaco.id,
        ordem: parte.ordem,
        valorCentavos: parte.valorCentavos,
        destino: parte.destino,
        membroId: parte.membroId,
        terceiroId: parte.terceiroId,
      },
      select: { id: true },
    });
    await db.parteRecebida.updateMany({
      where: { parteId: parte.id, numero: { gte: faixa.inicial, lte: faixa.final } },
      data: { parteId: copia.id },
    });
  }
```

**3d.** Em `criarLancamento`, troque as duas gravações por:

```ts
    await gravarParcelas(tx, lancamento.id, parcelas, campos, SEM_MARCAS);
    await gravarPartes(tx, lancamento.id, destinos.partes, SEM_MARCAS, parcelas);
```

**3e.** Em `editarLancamento`:

- Troque `const marcas = marcasDe(saem);` por `const marcas = marcasDe(original, saem);`.
- Logo depois do `tx.parcela.deleteMany(...)` do alcance, acrescente:

```ts
    await tx.parteRecebida.deleteMany({
      where: { parte: { lancamentoId: id }, numero: { gte: plano.alcance.inicial, lte: plano.alcance.final } },
    });
```

- Nas duas gravações de parcelas troque `campos.statusReembolso !== null` por `campos`, e nas
  duas de partes acrescente `marcas` e as parcelas:
  `await gravarPartes(tx, id, destinos.partes, marcas, entram);` e
  `await gravarPartes(tx, novo.id, destinos.partes, marcas, entram);`.

- [ ] **Passo 4: Marcar a parte, em `marcarReembolso`**

Substitua `marcarReembolso` por:

```ts
type ResultadoMarca = ResultadoGravacao | { ok: false; motivo: 'NAO_E_REEMBOLSO' };

async function marcarParte(
  tx: ClienteBanco,
  id: string,
  versao: number,
  numero: number,
  recebido: boolean,
  parteId: string,
): Promise<ResultadoMarca> {
  const parte = await tx.parteDoLancamento.findUnique({
    where: { id: parteId },
    select: { lancamentoId: true, destino: true },
  });
  // Parte que sumiu e edicao da outra pessoa: as partes ganham id novo a cada gravacao.
  if (!parte || parte.lancamentoId !== id) return conflito(tx, id);
  if (parte.destino !== 'TERCEIRO') return { ok: false, motivo: 'NAO_E_REEMBOLSO' };

  const alteradas = await tx.lancamento.updateMany({
    where: { id, versao, deletadoEm: null },
    data: { versao: { increment: 1 } },
  });
  if (alteradas.count === 0) return conflito(tx, id);

  if ((await tx.parcela.count({ where: { lancamentoId: id, numero } })) === 0) {
    throw new Error(`Lancamento ${id} nao tem parcela ${numero}`);
  }
  if (recebido) {
    await tx.parteRecebida.upsert({
      where: { parteId_numero: { parteId, numero } },
      create: { parteId, numero },
      update: {},
    });
  } else {
    await tx.parteRecebida.deleteMany({ where: { parteId, numero } });
  }
  return { ok: true };
}

export async function marcarReembolso(
  id: string,
  versao: number,
  numero: number,
  recebido: boolean,
  parteId?: string,
): Promise<ResultadoMarca> {
  return prisma.$transaction(async (tx): Promise<ResultadoMarca> => {
    if (parteId !== undefined) return marcarParte(tx, id, versao, numero, recebido, parteId);

    const atual = await tx.lancamento.findUnique({
      where: { id },
      select: { statusReembolso: true },
    });
    if (atual && atual.statusReembolso === null) {
      return { ok: false, motivo: 'NAO_E_REEMBOLSO' };
    }

    const alteradas = await tx.lancamento.updateMany({
      where: { id, versao, deletadoEm: null, statusReembolso: { not: null } },
      data: { versao: { increment: 1 } },
    });
    if (alteradas.count === 0) {
      const encontrado = await tx.lancamento.findUnique({ where: { id } });
      return { ok: false, motivo: 'CONFLITO', atual: encontrado };
    }

    const marcadas = await tx.parcela.updateMany({
      where: { lancamentoId: id, numero },
      data: { reembolsoRecebido: recebido },
    });
    if (marcadas.count === 0) {
      throw new Error(`Lancamento ${id} nao tem parcela ${numero}`);
    }
    return { ok: true };
  });
}
```

`conflito` devolve `Promise<ResultadoGravacao>`, que cabe em `ResultadoMarca`.

- [ ] **Passo 5: O esquema da marca aceita o `parteId`**

Em `src/server/actions/lancamento.ts`, em `esquemaReembolso`, acrescente
`parteId: z.string().min(1).optional(),`, e em `acaoMarcarReembolso` troque as duas linhas do
meio por:

```ts
  const { id, versao, numero, recebido, parteId } = esquemaReembolso.parse(dados);
  const resultado = await marcarReembolso(id, versao, numero, recebido, parteId);
```

- [ ] **Passo 6: Rodar**

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: sem erro; **309 passed | 133 skipped (442)**.

Run: `npm run test:banco`
Expected: **442 passed**, inclusive os de recebido de `lancamento.test.ts` que já existiam
(*preserva o recebido de cada parcela*, *limpa o recebido ao desligar a marca*, *o recebido de
cada parcela de reembolso passa para o pedaço novo*).

- [ ] **Passo 7: O contrato em `docs/api/servidor.md`**

Troque o cabeçalho de `marcarReembolso` por
`### \`marcarReembolso(id, versao, numero, recebido, parteId?): Promise<ResultadoGravacao | { ok: false, motivo: 'NAO_E_REEMBOLSO' }>\``
e acrescente à entrada:

```markdown
- **Regra, com `parteId`:** marca a parte de terceiro de uma compra dividida, numa tabela
  própria (`ParteRecebida`): Fulana devolver não marca Beltrana. O lock é o mesmo, o do
  lançamento. Parte de outro destino é `NAO_E_REEMBOLSO`; parte que não existe mais (a outra
  pessoa editou as partes, que ganham id novo) é `CONFLITO`.
```

No texto das gravações (o item de `separar`), acrescente: "Leva junto o recebido de cada parte
nas parcelas que move."

Em `### \`editarLancamento\``, acrescente à **Regra**: "**O recebido acompanha o terceiro e o
número da parcela.** Continua o recebido de quem continua na compra, e sai o de quem saiu.
Dividir um reembolso leva o recebido de cada parcela para a parte do mesmo terceiro, e desfazer
a divisão o traz de volta para a parcela. O reembolso que segue inteiro guarda o recebido mesmo
trocando o terceiro, como antes das partes."

- [ ] **Passo 8: Commit**

```bash
git add src/server/repositorios/lancamento.ts src/server/actions/lancamento.ts src/server/repositorios/partes.test.ts docs/api/servidor.md
git commit -m "$(cat <<'EOF'
Marca o devolvido por parte e o leva junto nas edicoes

Numa compra dividida, cada terceiro devolve a sua parte: a marca na
parcela juntaria Fulana e Beltrana. O recebido segue o terceiro e o
numero da parcela, inclusive ao dividir um reembolso e ao desfazer a
divisao.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Tarefa 6: As partes no painel

**Arquivos:**
- Modificar: `src/components/ui/campo-valor.tsx`
- Criar: `src/components/despesas/partes-do-painel.ts`, `src/components/despesas/partes-do-painel.test.ts`
- Criar: `src/components/despesas/partes-da-compra.tsx`
- Modificar: `src/components/despesas/painel-lancamento.tsx`
- Modificar: `docs/api/componentes.md`

**Interfaces:**
- Consome (Tarefa 1): `validarPartes`, `problemaDasPartes`, `descreverSoma`, `escalarPartes`,
  `MAXIMO_DE_PARTES`, `type ParteDigitada`, `type QuemAdiantou`. (Tarefa 3): `LinhaGrade.divisao`,
  `type DivisaoDaCompra`. (Tarefa 4): `acaoCriarLancamento`/`acaoEditarLancamento` aceitam
  `partes`.
- Produz, em `src/components/despesas/partes-do-painel.ts`:
  - `DESTINO_CONJUNTO = 'CONJUNTO'`, `DESTINO_TERCEIRO = 'TERCEIRO'`
  - `type LinhaDaParte = { chave: string; destino: string; terceiroNome: string; valorTexto: string }` —
    `destino` é o id de um membro, `'CONJUNTO'`, `'TERCEIRO'` ou `''` (ainda não escolhido)
  - `AVISO_DO_TERCEIRO: Partial<Record<SituacaoDoNome, string>>` (sai do painel)
  - `centavosDoTexto(texto: string): number | null`
  - `linhasDaDivisao(divisao: DivisaoDaCompra): LinhaDaParte[]`
  - `partesDaDivisao(divisao: DivisaoDaCompra): ParteDigitada[]`
  - `quemAdiantouDe(valor: string): QuemAdiantou`
  - `lerLinhas(linhas: readonly LinhaDaParte[]): { ok: true; partes: ParteDigitada[] } | { ok: false; erro: string }`
  - `somaDasLinhas(linhas: readonly LinhaDaParte[]): number`
  - `temTerceiro(linhas: readonly LinhaDaParte[]): boolean`
- Produz: `CampoValorProps.onMudar?: ((texto: string) => void) | undefined`;
  `PartesDaCompra(props)` em `partes-da-compra.tsx`.

- [ ] **Passo 1: Escrever os testes das linhas, que falham**

`src/components/despesas/partes-do-painel.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { formatarValorDoCampo } from '@/domain/money';
import {
  centavosDoTexto,
  lerLinhas,
  linhasDaDivisao,
  partesDaDivisao,
  quemAdiantouDe,
  somaDasLinhas,
  temTerceiro,
  type LinhaDaParte,
} from './partes-do-painel';

const linha = (destino: string, valorTexto: string, terceiroNome = ''): LinhaDaParte => ({
  chave: `${destino}-${valorTexto}`,
  destino,
  terceiroNome,
  valorTexto,
});

const DIVISAO = {
  escopo: 'PESSOAL' as const,
  membroId: 'membro-a',
  partes: [
    { id: 'p1', destino: 'MEMBRO' as const, membroId: 'membro-b', terceiroId: null, terceiroNome: null, valorCentavos: 10000 },
    { id: 'p2', destino: 'CONJUNTO' as const, membroId: null, terceiroId: null, terceiroNome: null, valorCentavos: 10000 },
    { id: 'p3', destino: 'TERCEIRO' as const, membroId: null, terceiroId: 't1', terceiroNome: 'Fulana', valorCentavos: 10000 },
  ],
};

describe('centavosDoTexto', () => {
  it('le o texto do campo de valor, e vazio e nulo', () => {
    expect(centavosDoTexto('1.234,56')).toBe(123456);
    expect(centavosDoTexto('')).toBeNull();
    expect(centavosDoTexto('abc')).toBeNull();
  });
});

describe('linhasDaDivisao', () => {
  it('abre as partes gravadas na ordem, com o destino como o seletor espera', () => {
    expect(linhasDaDivisao(DIVISAO)).toEqual([
      { chave: 'p1', destino: 'membro-b', terceiroNome: '', valorTexto: formatarValorDoCampo(10000) },
      { chave: 'p2', destino: 'CONJUNTO', terceiroNome: '', valorTexto: formatarValorDoCampo(10000) },
      { chave: 'p3', destino: 'TERCEIRO', terceiroNome: 'Fulana', valorTexto: formatarValorDoCampo(10000) },
    ]);
  });
});

describe('partesDaDivisao', () => {
  it('devolve as partes gravadas como o servidor as recebe', () => {
    expect(partesDaDivisao(DIVISAO)).toEqual([
      { destino: 'MEMBRO', membroId: 'membro-b', valorCentavos: 10000 },
      { destino: 'CONJUNTO', valorCentavos: 10000 },
      { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 10000 },
    ]);
  });
});

describe('quemAdiantouDe', () => {
  it('le o valor do seletor', () => {
    expect(quemAdiantouDe('CONJUNTO')).toEqual({ escopo: 'CONJUNTO', membroId: null });
    expect(quemAdiantouDe('membro-a')).toEqual({ escopo: 'PESSOAL', membroId: 'membro-a' });
  });
});

describe('lerLinhas', () => {
  it('converte cada linha na parte que o servidor recebe', () => {
    expect(lerLinhas([linha('membro-a', '100,00'), linha('CONJUNTO', '50,00'), linha('TERCEIRO', '25,00', ' Fulana ')])).toEqual({
      ok: true,
      partes: [
        { destino: 'MEMBRO', membroId: 'membro-a', valorCentavos: 10000 },
        { destino: 'CONJUNTO', valorCentavos: 5000 },
        { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 2500 },
      ],
    });
  });

  it('valor vazio vira zero, que a validacao recusa com a frase dela', () => {
    expect(lerLinhas([linha('CONJUNTO', '')])).toEqual({ ok: true, partes: [{ destino: 'CONJUNTO', valorCentavos: 0 }] });
  });

  it('recusa linha sem destino', () => {
    expect(lerLinhas([linha('CONJUNTO', '10,00'), linha('', '10,00')])).toEqual({
      ok: false,
      erro: 'Escolha para quem é cada parte.',
    });
  });
});

describe('somaDasLinhas e temTerceiro', () => {
  it('soma os valores digitados, ignorando os vazios', () => {
    expect(somaDasLinhas([linha('CONJUNTO', '100,00'), linha('', ''), linha('TERCEIRO', '0,50')])).toBe(10050);
  });

  it('diz se alguma linha e de terceiro', () => {
    expect(temTerceiro([linha('CONJUNTO', '1,00')])).toBe(false);
    expect(temTerceiro([linha('CONJUNTO', '1,00'), linha('TERCEIRO', '1,00')])).toBe(true);
  });
});
```

Run: `npx vitest run src/components/despesas/partes-do-painel.test.ts`
Expected: FAIL — `Failed to resolve import "./partes-do-painel"`.

- [ ] **Passo 2: Implementar `partes-do-painel.ts`**

```ts
import { formatarValorDoCampo, reaisParaCentavos } from '@/domain/money';
import type { ParteDigitada, QuemAdiantou } from '@/domain/partes';
import { nomeDoTerceiro, type SituacaoDoNome } from '@/domain/terceiro';
import type { DivisaoDaCompra } from '@/server/repositorios/resumo';

export const DESTINO_CONJUNTO = 'CONJUNTO';
export const DESTINO_TERCEIRO = 'TERCEIRO';

export type LinhaDaParte = { chave: string; destino: string; terceiroNome: string; valorTexto: string };

export const AVISO_DO_TERCEIRO: Partial<Record<SituacaoDoNome, string>> = {
  NOVO: 'Novo: será cadastrado ao salvar.',
  ARQUIVADO: 'Arquivado: volta para a lista ao salvar.',
};

export function centavosDoTexto(texto: string): number | null {
  if (texto.trim() === '') return null;
  try {
    return reaisParaCentavos(texto);
  } catch {
    return null;
  }
}

export function linhasDaDivisao(divisao: DivisaoDaCompra): LinhaDaParte[] {
  return divisao.partes.map((parte) => ({
    chave: parte.id,
    destino: parte.destino === 'MEMBRO' ? (parte.membroId ?? '') : parte.destino,
    terceiroNome: parte.terceiroNome ?? '',
    valorTexto: formatarValorDoCampo(parte.valorCentavos),
  }));
}

export function partesDaDivisao(divisao: DivisaoDaCompra): ParteDigitada[] {
  return divisao.partes.map((parte): ParteDigitada => {
    if (parte.destino === 'MEMBRO') {
      return { destino: 'MEMBRO', membroId: parte.membroId ?? '', valorCentavos: parte.valorCentavos };
    }
    if (parte.destino === 'TERCEIRO') {
      return { destino: 'TERCEIRO', terceiroNome: parte.terceiroNome ?? '', valorCentavos: parte.valorCentavos };
    }
    return { destino: 'CONJUNTO', valorCentavos: parte.valorCentavos };
  });
}

export function quemAdiantouDe(valor: string): QuemAdiantou {
  return valor === DESTINO_CONJUNTO ? { escopo: 'CONJUNTO', membroId: null } : { escopo: 'PESSOAL', membroId: valor };
}

export function lerLinhas(
  linhas: readonly LinhaDaParte[],
): { ok: true; partes: ParteDigitada[] } | { ok: false; erro: string } {
  const partes: ParteDigitada[] = [];
  for (const linha of linhas) {
    if (linha.destino === '') return { ok: false, erro: 'Escolha para quem é cada parte.' };
    const valorCentavos = centavosDoTexto(linha.valorTexto) ?? 0;
    if (linha.destino === DESTINO_CONJUNTO) partes.push({ destino: 'CONJUNTO', valorCentavos });
    else if (linha.destino === DESTINO_TERCEIRO) {
      partes.push({ destino: 'TERCEIRO', terceiroNome: nomeDoTerceiro(linha.terceiroNome), valorCentavos });
    } else partes.push({ destino: 'MEMBRO', membroId: linha.destino, valorCentavos });
  }
  return { ok: true, partes };
}

export function somaDasLinhas(linhas: readonly LinhaDaParte[]): number {
  return linhas.reduce((soma, linha) => soma + (centavosDoTexto(linha.valorTexto) ?? 0), 0);
}

export function temTerceiro(linhas: readonly LinhaDaParte[]): boolean {
  return linhas.some((linha) => linha.destino === DESTINO_TERCEIRO);
}
```

Run: `npx vitest run src/components/despesas/partes-do-painel.test.ts`
Expected: PASS, 9 testes.

- [ ] **Passo 3: `CampoValor` avisa cada mudança**

Em `src/components/ui/campo-valor.tsx`, acrescente a `CampoValorProps`:

```ts
  onMudar?: ((texto: string) => void) | undefined;
```

Troque a assinatura e o corpo para passar o texto adiante:

```tsx
export function CampoValor({ valorInicial, permitirNegativo, className, onMudar, ...campo }: CampoValorProps) {
  const [texto, setTexto] = useState(valorInicial === null ? '' : formatarValorDoCampo(valorInicial));

  function mudar(proximo: string) {
    setTexto(proximo);
    onMudar?.(proximo);
  }

  function colar(evento: ClipboardEvent<HTMLInputElement>) {
    evento.preventDefault();
    const lido = lerColagem(evento.clipboardData.getData('text'), permitirNegativo);
    if (lido !== null) mudar(lido);
  }

  return (
    <Input
      {...campo}
      value={texto}
      onChange={(evento) => mudar(normalizarDigitacao(evento.target.value, permitirNegativo))}
      onPaste={colar}
      inputMode="numeric"
      autoComplete="off"
      placeholder="0,00"
      className={`text-right tabular-nums ${className ?? ''}`}
    />
  );
}
```

O JSDoc do componente e dos props fica como está (o arquivo ainda não passou pela limpeza de
comentários, e esta tarefa não é ela).

- [ ] **Passo 4: O componente `PartesDaCompra`**

`src/components/despesas/partes-da-compra.tsx`:

```tsx
'use client';

import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CampoValor } from '@/components/ui/campo-valor';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MAXIMO_DE_PARTES } from '@/domain/partes';
import { MAXIMO_DO_NOME_DO_TERCEIRO, situacaoDoNome } from '@/domain/terceiro';
import {
  AVISO_DO_TERCEIRO,
  DESTINO_CONJUNTO,
  DESTINO_TERCEIRO,
  centavosDoTexto,
  type LinhaDaParte,
} from './partes-do-painel';

type Props = {
  linhas: readonly LinhaDaParte[];
  membros: readonly { id: string; nome: string }[];
  terceiros: readonly { nome: string; arquivado: boolean }[];
  resumo: string;
  problema: string | null;
  desabilitado: boolean;
  onMudar: (linhas: LinhaDaParte[]) => void;
  onAcrescentar: () => void;
};

export function PartesDaCompra({
  linhas,
  membros,
  terceiros,
  resumo,
  problema,
  desabilitado,
  onMudar,
  onAcrescentar,
}: Props) {
  function mudar(chave: string, mudanca: Partial<LinhaDaParte>) {
    onMudar(linhas.map((linha) => (linha.chave === chave ? { ...linha, ...mudanca } : linha)));
  }

  return (
    <fieldset className="space-y-3" disabled={desabilitado}>
      <legend className="text-sm font-medium text-tinta">Partes</legend>
      <ul className="space-y-3">
        {linhas.map((linha, indice) => {
          const n = indice + 1;
          const aviso =
            linha.destino === DESTINO_TERCEIRO
              ? (AVISO_DO_TERCEIRO[situacaoDoNome(linha.terceiroNome, terceiros)] ?? null)
              : null;
          return (
            <li key={linha.chave} className="space-y-1.5">
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Label htmlFor={`parte-destino-${linha.chave}`} className="text-xs font-normal text-tinta-fraca">
                    Parte {n}
                  </Label>
                  <Select
                    value={linha.destino}
                    onValueChange={(destino) => mudar(linha.chave, { destino })}
                    disabled={desabilitado}
                  >
                    <SelectTrigger id={`parte-destino-${linha.chave}`} className="w-full">
                      <SelectValue placeholder="Para quem" />
                    </SelectTrigger>
                    <SelectContent>
                      {membros.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.nome}
                        </SelectItem>
                      ))}
                      <SelectItem value={DESTINO_CONJUNTO}>Conjunto</SelectItem>
                      <SelectItem value={DESTINO_TERCEIRO}>Terceiro</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="w-32 space-y-1.5">
                  <Label htmlFor={`parte-valor-${linha.chave}`} className="sr-only">
                    Valor da parte {n}
                  </Label>
                  <CampoValor
                    id={`parte-valor-${linha.chave}`}
                    name={`parte-valor-${linha.chave}`}
                    permitirNegativo={false}
                    valorInicial={centavosDoTexto(linha.valorTexto)}
                    disabled={desabilitado}
                    onMudar={(valorTexto) => mudar(linha.chave, { valorTexto })}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={desabilitado}
                  onClick={() => onMudar(linhas.filter((l) => l.chave !== linha.chave))}
                >
                  <X aria-hidden="true" />
                  <span className="sr-only">Remover a parte {n}</span>
                </Button>
              </div>
              {linha.destino === DESTINO_TERCEIRO && (
                <div className="space-y-1">
                  <Label htmlFor={`parte-terceiro-${linha.chave}`} className="sr-only">
                    Quem vai devolver a parte {n}
                  </Label>
                  <Input
                    id={`parte-terceiro-${linha.chave}`}
                    list="terceiros-sugeridos"
                    autoComplete="off"
                    maxLength={MAXIMO_DO_NOME_DO_TERCEIRO}
                    placeholder="Quem vai devolver"
                    value={linha.terceiroNome}
                    disabled={desabilitado}
                    onChange={(evento) => mudar(linha.chave, { terceiroNome: evento.target.value })}
                    aria-describedby={aviso ? `parte-aviso-${linha.chave}` : undefined}
                  />
                  {aviso && (
                    <p id={`parte-aviso-${linha.chave}`} className="text-xs text-tinta-fraca">
                      {aviso}
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {linhas.length < MAXIMO_DE_PARTES && (
        <Button type="button" variant="outline" size="sm" onClick={onAcrescentar} disabled={desabilitado}>
          <Plus aria-hidden="true" />
          Parte
        </Button>
      )}
      <p className="text-xs text-tinta-fraca tabular-nums" aria-live="polite">
        {resumo}
      </p>
      {problema && <p className="text-xs text-atencao">{problema}</p>}
    </fieldset>
  );
}
```

O campo de nome do terceiro de cada parte **não tem `name`**: o painel lê a lista pelo estado,
e um `name="terceiroNome"` aqui se misturaria com o do reembolso sem divisão.

- [ ] **Passo 5: O painel divide a compra**

Em `src/components/despesas/painel-lancamento.tsx`:

**5a.** Imports. Troque a linha de `@/domain/money` por
`import { formatarBRL, formatarValorDoCampo, reaisParaCentavos } from '@/domain/money';`, troque a
de `@/domain/terceiro` por
`import { MAXIMO_DO_NOME_DO_TERCEIRO, nomeDoTerceiro, situacaoDoNome } from '@/domain/terceiro';`
e acrescente:

```ts
import { descreverSoma, escalarPartes, problemaDasPartes, validarPartes, type ParteDigitada } from '@/domain/partes';
import { PartesDaCompra } from './partes-da-compra';
import {
  AVISO_DO_TERCEIRO,
  DESTINO_CONJUNTO,
  DESTINO_TERCEIRO,
  centavosDoTexto,
  lerLinhas,
  linhasDaDivisao,
  partesDaDivisao,
  quemAdiantouDe,
  somaDasLinhas,
  temTerceiro,
  type LinhaDaParte,
} from './partes-do-painel';
```

**5b.** Em `CamposComuns`, depois de `terceiroNome?: string;`, acrescente `partes?: ParteDigitada[];`.

**5c.** Apague a constante `AVISO_DO_TERCEIRO` do painel (agora vem de `partes-do-painel.ts`).

**5d.** Dentro de `Formulario`, troque as declarações de `ehReembolso` e `terceiroDigitado` por:

```ts
  const divisaoDaLinha = editando?.linha.divisao ?? null;

  const [ehReembolso, setEhReembolso] = useState(divisaoDaLinha ? false : (editando?.linha.ehReembolso ?? false));

  const terceiroDaLinha = divisaoDaLinha ? '' : (editando?.linha.terceiroNome ?? '');
  const [terceiroInicial, setTerceiroInicial] = useState(terceiroDaLinha);
  // Nao controlado: so alimenta o aviso, nunca volta para o campo.
  const [terceiroDigitado, setTerceiroDigitado] = useState(terceiroDaLinha);
```

Em `alternarReembolso`, troque `setTerceiroDigitado(editando?.linha.terceiroNome ?? '')` por
`setTerceiroDigitado(terceiroInicial)`.

**5e.** Logo depois da declaração de `escopoPadrao`, acrescente:

```ts
  // A lista e controlada, e Quem adiantou acompanha: ver docs/decisoes.md, A lista de partes e controlada.
  const [partes, setPartes] = useState<LinhaDaParte[] | null>(divisaoDaLinha ? linhasDaDivisao(divisaoDaLinha) : null);
  const [valorTexto, setValorTexto] = useState(
    editando ? formatarValorDoCampo(editando.linha.lancamentoValorCentavos) : '',
  );
  const [deQuem, setDeQuem] = useState(escopoPadrao);
  const [adiantou, setAdiantou] = useState(
    divisaoDaLinha
      ? divisaoDaLinha.escopo === 'CONJUNTO'
        ? DESTINO_CONJUNTO
        : (divisaoDaLinha.membroId ?? membros[0]?.id ?? DESTINO_CONJUNTO)
      : escopoPadrao,
  );

  const terceiroNaDivisao = partes !== null && temTerceiro(partes);
  const valorDaCompra = centavosDoTexto(valorTexto) ?? 0;
  const adiantouDoPainel = quemAdiantouDe(terceiroNaDivisao ? adiantou : DESTINO_CONJUNTO);
  const lidas = partes ? lerLinhas(partes) : null;
  const resumoDasPartes = partes ? descreverSoma(somaDasLinhas(partes), valorDaCompra) : '';
  const problemaAgora =
    lidas === null ? null : lidas.ok ? problemaDasPartes(lidas.partes, valorDaCompra, adiantouDoPainel) : lidas.erro;

  function linhaVazia(): LinhaDaParte {
    return { chave: crypto.randomUUID(), destino: '', terceiroNome: '', valorTexto: '' };
  }

  function dividir() {
    const primeira: LinhaDaParte = ehReembolso
      ? { chave: crypto.randomUUID(), destino: DESTINO_TERCEIRO, terceiroNome: terceiroDigitado, valorTexto }
      : { chave: crypto.randomUUID(), destino: deQuem, terceiroNome: '', valorTexto };
    setAdiantou(deQuem);
    setEhReembolso(false);
    setPartes([primeira, linhaVazia()]);
  }

  function acrescentarParte() {
    const nova = linhaVazia();
    setPartes((atuais) => (atuais ? [...atuais, nova] : atuais));
  }

  // Sobrou uma parte: o painel volta ao formato sem divisao, com o destino dela.
  function mudarPartes(novas: LinhaDaParte[]) {
    const [unica] = novas;
    if (novas.length !== 1 || !unica) {
      setPartes(novas);
      return;
    }
    if (unica.destino === DESTINO_TERCEIRO) {
      setDeQuem(adiantou);
      setEhReembolso(true);
      setTerceiroInicial(unica.terceiroNome);
      setTerceiroDigitado(unica.terceiroNome);
    } else {
      if (unica.destino !== '') setDeQuem(unica.destino);
      setEhReembolso(false);
    }
    setPartes(null);
  }
```

`crypto.randomUUID()` só roda nos handlers, nunca no render: o lint de pureza do React aceita.

**5f.** Em `enviar`, logo depois do bloco que recusa o terceiro vazio
(`if (ehReembolso && !soValor && ...)`), acrescente:

```ts
    let partesLidas: ParteDigitada[] | null = null;
    if (partes !== null && !soValor) {
      const lidasAgora = lerLinhas(partes);
      if (!lidasAgora.ok) {
        setErro(lidasAgora.erro);
        return;
      }
      const problema = validarPartes(lidasAgora.partes, valorCentavos, adiantouDoPainel);
      if (problema) {
        setErro(problema);
        return;
      }
      partesLidas = lidasAgora.partes;
    }

    if (soValor && divisaoDaLinha) {
      const problema = validarPartes(
        escalarPartes(partesDaDivisao(divisaoDaLinha), valorCentavos),
        valorCentavos,
        { escopo: divisaoDaLinha.escopo, membroId: divisaoDaLinha.membroId },
      );
      if (problema) {
        setErro(problema);
        return;
      }
    }

    const escopoDoPainel = partesLidas === null ? String(dados.get('escopo')) : terceiroNaDivisao ? adiantou : DESTINO_CONJUNTO;
```

Apague a linha `const escopo = String(dados.get('escopo'));` e, no ramo de `camposComuns` que
não é `soValor`, troque os itens de escopo, membro e reembolso por:

```ts
            escopo: escopoDoPainel === DESTINO_CONJUNTO ? 'CONJUNTO' : 'PESSOAL',
            contaId: String(dados.get('contaId') ?? ''),
            categoriaId,
            ...(escopoDoPainel === DESTINO_CONJUNTO ? {} : { membroId: escopoDoPainel }),
            ehReembolso: partesLidas === null && ehReembolso,
            // O nome so viaja com a marca ligada: desligar e salvar tem que desfazer a ligacao.
            ...(partesLidas === null && ehReembolso ? { terceiroNome: String(dados.get('terceiroNome') ?? '') } : {}),
            ...(partesLidas ? { partes: partesLidas } : {}),
            fatura,
```

**5g.** No JSX, no `CampoValor` do valor da compra, acrescente `onMudar={setValorTexto}`.

**5h.** Troque o bloco do *De quem* (o primeiro `<div className="space-y-1.5">` do grid que
também tem *Parcelas*) por:

```tsx
          {partes === null ? (
            <div className="space-y-1.5">
              <Label htmlFor="campo-escopo">De quem</Label>
              <Select name="escopo" required defaultValue={deQuem} onValueChange={setDeQuem} disabled={soValor}>
                <SelectTrigger id="campo-escopo" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {membros.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.nome}
                    </SelectItem>
                  ))}
                  <SelectItem value="CONJUNTO">Conjunto</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : terceiroNaDivisao ? (
            <div className="space-y-1.5">
              <Label htmlFor="campo-adiantou">Quem adiantou</Label>
              <Select name="escopo" required defaultValue={adiantou} onValueChange={setAdiantou} disabled={soValor}>
                <SelectTrigger id="campo-adiantou" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {membros.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.nome}
                    </SelectItem>
                  ))}
                  <SelectItem value="CONJUNTO">Conjunto</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div aria-hidden="true" />
          )}
```

**5i.** Troque o conteúdo da caixa do reembolso (o `<div className="mt-4 space-y-3 rounded-caixa
...">` inteiro) por:

```tsx
        <div className="mt-4 space-y-3 rounded-caixa border border-borda-suave bg-superficie-alta p-3">
          {partes === null ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <Label htmlFor="campo-reembolso" className="text-sm">
                    Alguém vai devolver
                  </Label>
                  <p id="ajuda-reembolso" className="text-xs text-tinta-fraca">
                    Continua na fatura do cartão e sai do gasto de vocês, na linha{' '}
                    <strong className="font-medium">A receber</strong> do Resumo.
                  </p>
                </div>
                <Switch
                  id="campo-reembolso"
                  checked={ehReembolso}
                  disabled={soValor}
                  onCheckedChange={alternarReembolso}
                  aria-describedby="ajuda-reembolso"
                />
              </div>

              {ehReembolso && (
                <div className="space-y-1.5">
                  <Label htmlFor="campo-terceiro" className="text-xs font-normal text-tinta-fraca">
                    Quem vai devolver
                  </Label>
                  <Input
                    key={editando?.linha.lancamentoId ?? 'novo'}
                    id="campo-terceiro"
                    name="terceiroNome"
                    list="terceiros-sugeridos"
                    autoComplete="off"
                    disabled={soValor}
                    maxLength={MAXIMO_DO_NOME_DO_TERCEIRO}
                    placeholder="Nome"
                    defaultValue={terceiroInicial}
                    onInput={(evento) => setTerceiroDigitado(evento.currentTarget.value)}
                    aria-describedby={avisoDoTerceiro ? 'aviso-terceiro' : undefined}
                  />
                  {avisoDoTerceiro && (
                    <p id="aviso-terceiro" className="text-xs text-tinta-fraca">
                      {avisoDoTerceiro}
                    </p>
                  )}
                </div>
              )}

              <Button type="button" variant="outline" size="sm" onClick={dividir} disabled={soValor || pendente}>
                Dividir a compra
              </Button>
            </>
          ) : (
            <PartesDaCompra
              linhas={partes}
              membros={membros}
              terceiros={terceiros}
              resumo={resumoDasPartes}
              problema={problemaAgora}
              desabilitado={soValor || pendente}
              onMudar={mudarPartes}
              onAcrescentar={acrescentarParte}
            />
          )}
        </div>

        <datalist id="terceiros-sugeridos">
          {terceirosSugeridos.map((t) => (
            <option key={t.id} value={t.nome} />
          ))}
        </datalist>
```

O `<datalist>` sai de dentro do `ehReembolso &&`: as partes de terceiro também o usam.

- [ ] **Passo 6: Rodar**

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: sem erro; **318 passed | 133 skipped (451)**.

Run: `npm run build`
Expected: build sem erro.

- [ ] **Passo 7: O contrato em `docs/api/componentes.md`**

Na seção `## despesas/painel-lancamento.tsx`, em `### O formulário`, acrescente um parágrafo:

```markdown
**A compra dividida.** O botão *Dividir a compra*, embaixo de *Alguém vai devolver*, troca o *De
quem* e o reembolso pela lista de partes (`PartesDaCompra`): a primeira com o destino de agora e
o valor inteiro, a segunda vazia. Com parte de terceiro aparece *Quem adiantou*, com
`name="escopo"`; sem ela, o painel manda `CONJUNTO`. Remover até sobrar uma parte volta ao
formato sem divisão, com o destino dela (o terceiro volta como reembolso, com quem adiantou no
*De quem*). Editar uma compra dividida abre a lista com as partes gravadas, de qualquer linha
dela. Em *só esta* a lista aparece desabilitada, e o painel confere as partes escaladas ao valor
novo antes de mandar. **A lista é controlada**, e o `<datalist>` dos terceiros vale para o
reembolso e para as partes. Ver
[a lista de partes é controlada](../decisoes.md#a-lista-de-partes-é-controlada).
```

Depois da seção `## despesas/descricao-da-linha.ts`, acrescente:

```markdown
## despesas/partes-do-painel.ts

As linhas da lista de partes do painel, puras e testadas sem tela. Uma `LinhaDaParte` é o que a
pessoa digitou: `destino` é o id de um membro, `CONJUNTO`, `TERCEIRO` ou `''` (ainda não
escolhido), e o valor é o texto do campo.

### `lerLinhas(linhas)`

As linhas como o servidor recebe (`ParteDigitada`), ou a recusa *Escolha para quem é cada
parte.* Valor vazio vira zero, e a validação do domínio recusa com a frase dela.

### `linhasDaDivisao(divisao)`, `partesDaDivisao(divisao)`

A divisão gravada (de `LinhaGrade.divisao`) como linhas do painel, e como partes para conferir
*só esta*. As linhas abertas de uma divisão usam o id da parte como chave.

### `centavosDoTexto(texto)`, `somaDasLinhas(linhas)`, `temTerceiro(linhas)`, `quemAdiantouDe(valor)`

O valor de um campo (nulo se vazio ou ilegível), a soma para o totalizador, se há parte de
terceiro (e portanto *Quem adiantou*), e o valor do seletor como `QuemAdiantou`.

### `AVISO_DO_TERCEIRO`, `DESTINO_CONJUNTO`, `DESTINO_TERCEIRO`

Os avisos *Novo* e *Arquivado* do nome do terceiro, que o reembolso e as partes mostram, e os
dois destinos que não são membro, como o seletor os guarda.

## despesas/partes-da-compra.tsx

### `PartesDaCompra(props)`

A lista de partes: cada linha com o destino, o nome do terceiro (com sugestões e os avisos), o
valor no campo de app de banco e o botão de remover; *+ Parte* até `MAXIMO_DE_PARTES`; embaixo,
o totalizador (`resumo`, de `descreverSoma`) e o que impede salvar (`problema`). Controlada: o
estado é do painel, que decide o que fazer quando sobra uma parte.

- **O nome do terceiro de cada parte não tem `name`**: o painel lê a lista pelo estado, e um
  `name="terceiroNome"` se misturaria com o do reembolso sem divisão no `FormData`.
```

- [ ] **Passo 8: Commit**

```bash
git add src/components/ui/campo-valor.tsx src/components/despesas/partes-do-painel.ts src/components/despesas/partes-do-painel.test.ts src/components/despesas/partes-da-compra.tsx src/components/despesas/painel-lancamento.tsx docs/api/componentes.md
git commit -m "$(cat <<'EOF'
Divide a compra em partes pelo painel

A lista de partes e controlada porque linhas entram e saem e o
totalizador soma a cada tecla; o resto do painel continua nao
controlado. Sobrar uma parte devolve o formato de sempre.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Tarefa 7: A grade, a exclusão e o A receber por parte

**Arquivos:**
- Modificar: `src/components/despesas/conferidos.ts`, `src/components/despesas/conferidos.test.ts`
- Modificar: `src/components/despesas/secao-pessoa.tsx`, `src/components/despesas/dialogo-exclusao.tsx`,
  `src/components/despesas/painel-lancamento.tsx`
- Modificar: `src/components/resumo/secao-a-receber.tsx`
- Modificar: `docs/api/componentes.md`

**Interfaces:**
- Consome (Tarefa 3): `LinhaGrade.chaveDaLinha`, `.parte`, `.parcelaValorCentavos`;
  `LinhaAReceber.parteId`, `.parcelaValorCentavos`. (Tarefa 5): `acaoMarcarReembolso` aceita
  `parteId`.
- Produz: `chaveDoConferido(lancamentoId, numero, parte?)`; `idBotaoEditar(chaveDaLinha)`.

- [ ] **Passo 1: Os testes da chave do conferido, que falham**

Em `src/components/despesas/conferidos.test.ts`, dentro de `describe('chaves', ...)`, acrescente:

```ts
  it('numa parte, acrescenta o destino, e nao o id da parte', () => {
    expect(chaveDoConferido('lanc1', 3, { destino: 'TERCEIRO', membroId: null, terceiroId: 't1' })).toBe('lanc1:3:t-t1');
    expect(chaveDoConferido('lanc1', 3, { destino: 'MEMBRO', membroId: 'a', terceiroId: null })).toBe('lanc1:3:m-a');
    expect(chaveDoConferido('lanc1', 3, { destino: 'CONJUNTO', membroId: null, terceiroId: null })).toBe('lanc1:3:c');
  });

  it('sem parte, a chave de sempre', () => {
    expect(chaveDoConferido('lanc1', 3, null)).toBe('lanc1:3');
  });
```

Run: `npx vitest run src/components/despesas/conferidos.test.ts`
Expected: FAIL — `Expected 2 arguments, but got 3` no `tsc`, e no Vitest o primeiro caso novo
falha com `'lanc1:3'`.

- [ ] **Passo 2: A chave por parte**

Em `src/components/despesas/conferidos.ts`, troque `chaveDoConferido` por:

```ts
type ParteConferida = { destino: DestinoDaParte; membroId: string | null; terceiroId: string | null };

// Pelo destino, e nao pelo id da parte: editar as partes troca os ids e apagaria as marcas.
export function chaveDoConferido(lancamentoId: string, numero: number, parte?: ParteConferida | null): string {
  const base = `${lancamentoId}:${numero}`;
  if (!parte) return base;
  if (parte.destino === 'MEMBRO') return `${base}:m-${parte.membroId ?? ''}`;
  if (parte.destino === 'TERCEIRO') return `${base}:t-${parte.terceiroId ?? ''}`;
  return `${base}:c`;
}
```

e acrescente no topo `import type { DestinoDaParte } from '@/domain/partes';`.

Run: `npx vitest run src/components/despesas/conferidos.test.ts`
Expected: PASS, 10 testes.

- [ ] **Passo 3: A linha da grade por parte**

Em `src/components/despesas/secao-pessoa.tsx`:

- Em `AcoesLinha`, troque `id={idBotaoEditar(linha.parcelaId)}` por
  `id={idBotaoEditar(linha.chaveDaLinha)}`.
- Em `LinhaDaSecao`, depois do `Badge` de *a receber*, acrescente:

```tsx
          {linha.parte && (
            <Badge variant="outline" className="font-normal text-tinta-fraca tabular-nums">
              parte de {formatarBRL(linha.parcelaValorCentavos)}
            </Badge>
          )}
```

- Em `SecaoPessoa`, troque a chave do conferido e a chave do React:

```tsx
          const chaveConferido = chaveDoConferido(item.linha.lancamentoId, item.linha.numero, item.linha.parte);

          return (
            <LinhaDaSecao
              key={item.linha.chaveDaLinha}
```

Em `src/components/despesas/painel-lancamento.tsx`, troque `idBotaoEditar` por:

```ts
export function idBotaoEditar(chaveDaLinha: string): string {
  return `botao-editar-${chaveDaLinha}`;
}
```

e, no `useEffect` de `PainelLancamento`, `idBotaoEditar(estado.linha.parcelaId)` por
`idBotaoEditar(estado.linha.chaveDaLinha)`.

- [ ] **Passo 4: Excluir uma parte exclui a compra, e o diálogo diz isso**

Em `src/components/despesas/dialogo-exclusao.tsx`:

- Em `mensagemExclusao`, troque a primeira linha por:

```ts
  const fim = linha.parte
    ? 'A compra sai com todas as partes. Essa ação não pode ser desfeita por aqui.'
    : 'Essa ação não pode ser desfeita por aqui.';
```

- Troque `nome={\`alcance-exclusao-${linha.parcelaId}\`}` por
  `nome={\`alcance-exclusao-${linha.chaveDaLinha}\`}`.

- [ ] **Passo 5: O A receber marca a parte**

Em `src/components/resumo/secao-a-receber.tsx`:

- Antes de `function GrupoAReceber`, acrescente:

```ts
function chaveDoItem(linha: LinhaAReceber): string {
  return `${linha.lancamentoId}-${linha.numero}-${linha.parteId ?? 'inteira'}`;
}
```

- Em `GrupoAReceber`, troque `key={\`${linha.lancamentoId}-${linha.numero}\`}` por
  `key={chaveDoItem(linha)}`.
- Em `ItemAReceber`, troque `const idRotulo = ...` por
  `const idRotulo = \`a-receber-${chaveDoItem(linha)}\`;`, e a chamada de `acaoMarcarReembolso` por:

```ts
        const resultado = await acaoMarcarReembolso({
          id: linha.lancamentoId,
          versao: linha.versao,
          numero: linha.numero,
          recebido: proximo,
          ...(linha.parteId !== null ? { parteId: linha.parteId } : {}),
        });
```

- Troque a segunda linha do item por:

```tsx
        <p className="mt-0.5 text-xs text-tinta-fraca">
          pago por {dono} no {linha.contaNome}
          {linha.parteId !== null && (
            <>
              {' '}
              · parte de <span className="tabular-nums">{formatarBRL(linha.parcelaValorCentavos)}</span>
            </>
          )}
        </p>
```

- [ ] **Passo 6: Rodar**

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: sem erro; **320 passed | 133 skipped (453)**.

Run: `npm run build`
Expected: build sem erro.

- [ ] **Passo 7: O contrato em `docs/api/componentes.md`**

- Troque o cabeçalho `### \`chaveDoConferido(lancamentoId, numero): string\`` por
  `### \`chaveDoConferido(lancamentoId, numero, parte?): string\`` e acrescente ao texto:
  "Numa compra dividida, cada parte tem a sua marca: a chave ganha o **destino** da parte
  (`m-‹membro›`, `c`, `t-‹terceiro›`), e não o id dela, porque editar as partes as regrava com
  ids novos. A chave da linha sem divisão não muda, e as marcas já guardadas continuam valendo."
- Troque o cabeçalho de `idBotaoEditar(parcelaId): string` por
  `### \`idBotaoEditar(chaveDaLinha): string\`` e acrescente: "Pela `chaveDaLinha`, e não pelo
  `parcelaId`: as partes de uma compra dividida dividem a mesma parcela."
- Na seção `## despesas/secao-pessoa.tsx`, acrescente: "Linha de parte mostra a marca *parte de
  R$ X*, com a parcela inteira, e abre a compra inteira no painel."
- Na seção `## despesas/dialogo-exclusao.tsx`, acrescente: "Excluir uma parte exclui a compra,
  com todas as partes, e a mensagem diz isso."
- Na seção do `secao-a-receber.tsx` (procure `## resumo/secao-a-receber.tsx`), acrescente: "Item
  de parte marca a parte (`parteId`) e diz *parte de R$ X* na segunda linha."

- [ ] **Passo 8: Commit**

```bash
git add src/components/despesas/conferidos.ts src/components/despesas/conferidos.test.ts src/components/despesas/secao-pessoa.tsx src/components/despesas/dialogo-exclusao.tsx src/components/despesas/painel-lancamento.tsx src/components/resumo/secao-a-receber.tsx docs/api/componentes.md
git commit -m "$(cat <<'EOF'
Mostra cada parte na grade e marca o recebido por parte

As partes de uma compra dividem a mesma parcela, entao a chave da linha,
o botao de editar e a marca de conferido passam a ser por parte. A marca
de conferido usa o destino para sobreviver a edicao das partes.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

### Tarefa 8: Dados fictícios e documentação

**Arquivos:**
- Modificar: `scripts/dados-ficticios.ts`
- Modificar: `docs/regras-de-negocio.md`, `docs/decisoes.md`, `docs/arquitetura.md`,
  `docs/estado.md`, `docs/verificacao-visual.md`, `CLAUDE.md`, `README.md`

**Interfaces:**
- Consome: `EntradaLancamento.partes` (Tarefa 4), `type ParteDigitada` (Tarefa 1).

- [ ] **Passo 1: Duas compras divididas nos dados fictícios**

Em `scripts/dados-ficticios.ts`:

- Acrescente o import `import type { ParteDigitada } from '../src/domain/partes';`.
- Em `type Semente`, acrescente:

```ts
  partes?: ({ para: 'A' | 'B' | 'CONJUNTO'; valor: number } | { terceiro: string; valor: number })[];
```

- Em `SEMENTES`, antes de `'estorno livraria'`, acrescente:

```ts
  { descricao: 'jantar de aniversario', valorCentavos: 30000, origemValor: 'POR_PARCELA', dataCompra: '2026-08-02', numeroParcelas: 1, escopo: 'PESSOAL', dono: 'A', conta: C6, categoria: 'Presente', partes: [{ para: 'CONJUNTO', valor: 10000 }, { terceiro: 'Fulana', valor: 10000 }, { terceiro: 'Beltrana', valor: 10000 }] },
  { descricao: 'presente da familia', valorCentavos: 30000, origemValor: 'TOTAL', dataCompra: '2026-07-22', numeroParcelas: 3, escopo: 'CONJUNTO', dono: 'CONJUNTO', conta: C6, categoria: 'Presente', partes: [{ para: 'A', valor: 21000 }, { para: 'B', valor: 9000 }] },
```

- Em `criar()`, dentro do laço, troque o trecho do `entrada` até o `if (s.reembolso && !jaExistia) {...}` por:

```ts
    const partes = s.partes?.map((p): ParteDigitada =>
      'terceiro' in p
        ? { destino: 'TERCEIRO', terceiroNome: p.terceiro, valorCentavos: p.valor }
        : p.para === 'CONJUNTO'
          ? { destino: 'CONJUNTO', valorCentavos: p.valor }
          : { destino: 'MEMBRO', membroId: p.para === 'A' ? membroA.id : membroB.id, valorCentavos: p.valor },
    );
    const entrada: EntradaLancamento = {
      descricao: s.descricao,
      valorCentavos: s.valorCentavos,
      origemValor: s.origemValor,
      dataCompra: s.dataCompra,
      numeroParcelas: s.numeroParcelas,
      escopo: s.escopo,
      contaId: s.conta,
      categoriaId: acharCategoria(s.categoria),
      ...(s.dono === 'CONJUNTO' ? {} : { membroId: s.dono === 'A' ? membroA.id : membroB.id }),
      ...(s.reembolso ? { ehReembolso: true, terceiroNome: s.reembolso } : {}),
      ...(partes ? { partes } : {}),
    };

    const nomes = [
      ...(s.reembolso ? [s.reembolso] : []),
      ...(s.partes ?? []).flatMap((p) => ('terceiro' in p ? [p.terceiro] : [])),
    ];
    const novos: string[] = [];
    for (const nome of nomes) if (!(await acharTerceiro(prisma, nome))) novos.push(nome);

    const resultado = await criarLancamento(entrada);
    if (!resultado.ok) {
      console.error(`Recusado (${resultado.motivo}): ${s.descricao}`);
      continue;
    }
    ids.push(resultado.id);
    for (const nome of novos) {
      const criado = await acharTerceiro(prisma, nome);
      if (criado && !terceiros.includes(criado.id)) terceiros.push(criado.id);
    }
```

- Em `limpar()`, troque o `where` do `terceiro.deleteMany` por
  `where: { id: { in: terceiros }, lancamentos: { none: {} }, partes: { none: {} } },`.

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erro. **Não rode o script**: ele grava no banco de produção.

- [ ] **Passo 2: As regras de negócio**

Em `docs/regras-de-negocio.md`, no fim, acrescente:

```markdown
## 16. Compra dividida

Uma compra pode ser **dividida em partes**: a conta do restaurante de R$ 300,00 paga no cartão,
dos quais R$ 100,00 são de vocês, R$ 100,00 da Fulana e R$ 100,00 da Beltrana; ou uma compra que
vocês dividem 70/30. Desenho em
[`2026-12-13-compra-dividida-design.md`](specs/2026-12-13-compra-dividida-design.md).

- **A compra continua sendo um lançamento só**, e a fatura soma o valor inteiro. Descrição,
  categoria, conta, data, parcelas e faixa são da compra, não da parte.
- **No mínimo duas partes**, cada uma com valor em R$ maior que zero e um destino: Nardy, Nick,
  Conjunto (rateado 50/50) ou um terceiro do cadastro. **Um destino não se repete** (o terceiro,
  pela chave).
- **A soma das partes fecha com o valor digitado**, na mesma unidade: o total quando se digitou o
  total, a parcela quando se digitou a parcela.
- **70/30 entre vocês** são duas partes, uma para cada um. Não existe rateio diferente de 50/50.
- **Quem adiantou.** Com parte de terceiro, a compra diz quem adiantou o dinheiro: Nardy, Nick ou
  Conjunto. As partes de terceiros aparecem na seção dele e no *A receber por ‹pessoa›*. Sem parte
  de terceiro, a compra é gravada como Conjunto, e isso não é lido.
- **Estorno e recorrente não se dividem.**

### A fatia de cada parte

O que aparece num mês é a **fatia** da parte na parcela: a parcela na proporção do valor da parte
sobre a soma das partes, truncada, com a sobra de centavos na **primeira** parte. A soma das
fatias é sempre a parcela, e o *Somado* não muda. R$ 300,00 em 3x, em três partes de R$ 100,00:
cada parcela de R$ 100,00 se divide em 33,34 + 33,33 + 33,33.

### Onde cada parte aparece

- **Despesas:** uma linha por parte, na seção do destino; a de terceiro, na seção de quem
  adiantou, com o nome dele depois da descrição. A linha mostra a fatia e a marca *parte de R$
  X*, com a parcela inteira. Clicar abre a compra inteira. A marca de conferido é por parte.
- **Resumo:** cada parte entra no total do seu destino; a de terceiro, no *A receber* de quem
  adiantou.
- **A receber de terceiros:** cada parte de terceiro no grupo do seu terceiro, com a fatia. O
  *Recebido* é **por parte e por parcela**: Fulana devolver não marca Beltrana.
- **Gráficos:** só as partes de vocês, na categoria da compra.
- **Busca:** uma linha por compra, que casa pelo nome de qualquer terceiro e mostra *a receber
  de Fulana e Beltrana*.

### Editar, excluir e restaurar

As partes seguem os alcances da seção 2: *todas* muda as partes da compra; *esta e as seguintes*
dá as partes novas só ao pedaço novo; *só esta* muda só o valor de uma parcela, e as partes
daquele pedaço acompanham na mesma proporção. **O recebido acompanha o terceiro e a parcela**:
quem continua na compra guarda o seu; quem sai, perde. Dividir um reembolso leva o recebido para
a parte do terceiro, e desfazer a divisão o traz de volta. Mudar as partes num mês travado é
recusado. Excluir e restaurar levam a compra inteira.
```

- [ ] **Passo 3: As decisões**

Em `docs/decisoes.md`:

**3a.** Logo depois da seção `## O seletor de categoria é controlado, e só ele` (antes do próximo
`## `), acrescente:

```markdown
## A lista de partes é controlada

A lista de partes do painel é a **segunda** exceção à regra dos campos não controlados: as linhas
entram e saem, o destino de cada uma decide se aparece o campo do terceiro, e o totalizador soma
os valores a cada tecla. Com campos não controlados, remover a linha do meio deixaria o DOM com
os valores trocados, e o totalizador teria que ler o formulário inteiro a cada tecla. *Quem
adiantou* acompanha a lista, pelo mesmo motivo do seletor de conta: o painel precisa do valor
dele ao recolher a divisão.

Os demais campos continuam como estão. O valor de cada parte é o `CampoValor` de sempre, com o
estado dele, e avisa o painel por `onMudar`.
```

**3b.** Na seção `## O campo de terceiro continua não controlado`, troque a frase que diz que o
seletor de categoria "continua sendo a única" exceção por: "(*O seletor de categoria é
controlado, e só ele*) e a lista de partes da compra dividida (*A lista de partes é controlada*)
são as duas exceções".

**3c.** No fim do arquivo, acrescente:

```markdown
## A compra dividida são partes no lançamento, e não lançamentos irmãos

A compra continua um `Lancamento`, e só a dividida ganha linhas em `ParteDoLancamento`. Duas
alternativas foram descartadas com o usuário:

- **Lançamentos irmãos ligados por um grupo.** A leitura não mudaria, mas toda gravação viraria
  gravação em grupo, com N locks e N travas, e as parcelas de cada irmão teriam que derivar das
  do total para o mês bater com o extrato.
- **Partes em todo lançamento**, tirando escopo, membro, rateio e terceiro do lançamento. O
  modelo mais limpo, mas uma migration que reescreve todo lançamento de produção e fecha a volta
  ao deploy anterior.

## A fatia é proporcional à soma das partes, e calculada na leitura

A fatia de cada parte numa parcela não é gravada: sai de `fatiasDaParcela` na leitura, como a
cota do rateio. A proporção é sobre **a soma das partes**, e não sobre o valor da compra: se as
duas coisas divergirem (o código do bloco 2, numa volta pela Vercel, muda o valor de uma compra
dividida sem saber das partes), cada parcela continua somando certo, e o painel pede para
acertar as partes na próxima edição. A sobra de centavos vai para a primeira parte, pela mesma
razão da sobra do rateio.

**Não grave a fatia "para a leitura ficar mais simples".** Gravada, ela teria que ser regravada
em toda edição de valor, de parcelas e de partes, e divergiria da parcela na primeira que
esquecesse.

## `devedorNome` sai em dois tempos

O bloco 3 tirou `devedorNome` do `schema.prisma`: o código não o lê nem o grava, e a coluna fica
nula em todo lançamento novo. **A coluna só sai do banco na segunda migration**, depois do push
e da conferência na tela: antes do push, o código no ar ainda a grava. A segunda migration chama
`ligar_terceiros()` uma última vez, apaga a coluna e apaga as funções `ligar_terceiros()` e
`chave_terceiro`.

**Os limites da volta pela Vercel:**

- **Para o deploy do bloco 2**, entre o push e a segunda migration: funciona, mas as compras
  divididas aparecem inteiras no destino de quem adiantou. **Não edite compra dividida nessa
  volta.**
- **Para antes do bloco 3, depois da segunda migration: não use.** Aquele código grava
  `devedorNome`, e toda gravação de reembolso quebra. É a mesma família da proibição de voltar
  para antes da trava por parcela (ver a armadilha 25 de [`arquitetura.md`](arquitetura.md)).
```

**3d.** Na seção `## \`devedorNome\` continua gravado até o bloco 3`, acrescente no fim: "**Feito
no bloco 3:** ver *`devedorNome` sai em dois tempos*, abaixo."

- [ ] **Passo 4: A arquitetura**

Em `docs/arquitetura.md`, na tabela de módulos de `src/domain/`, depois da linha de
`a-receber.ts`, acrescente:

```markdown
| `partes.ts` | A compra dividida: a fatia de cada parte na parcela, a validação das partes e o desdobramento de uma parcela em itens para o Resumo, a grade, o A receber e os gráficos | [dominio.md#partests](api/dominio.md#partests) |
```

Na armadilha 1 (*A grade mostra parcela, não lançamento*), acrescente no fim: "Numa compra
dividida, cada parcela vira uma linha **por parte**, com a fatia." No fim da lista de armadilhas,
depois da 29, acrescente:

```markdown
30. **Linha da grade não é mais uma parcela só.** Numa compra dividida, várias linhas têm o mesmo
    `parcelaId`. Chave de React, id de elemento e marca de conferido usam `chaveDaLinha` (ou a
    parte), nunca o `parcelaId`: com ele, as partes trocam de linha e de foco entre si.
```

Se a tabela da Camada 3 (`src/components/`) listar os arquivos de `despesas/`, acrescente
`partes-do-painel.ts` e `partes-da-compra.tsx` no mesmo formato das linhas vizinhas.

- [ ] **Passo 5: O Passo 17 do roteiro**

Em `docs/verificacao-visual.md`, no fim, acrescente:

```markdown
## Passo 17 — Compra dividida

Feito **em produção (Vercel), logo depois do push**, com a primeira migration do bloco 3 já
aplicada. Use só os lançamentos e os terceiros de teste deste passo, nunca uma linha real.

- [ ] No **Despesas**, crie *Teste jantar*, R$ 300,00, à vista, no cartão. Clique em **Dividir a
      compra**: a primeira parte vem com o destino de agora e R$ 300,00. Mude-a para Conjunto,
      R$ 100,00; a segunda para Terceiro, *Teste Fulana*, R$ 100,00; **+ Parte**, Terceiro,
      *Teste Beltrana*, R$ 100,00. O totalizador acompanha cada tecla (*faltam*, *passou*) e
      fecha em R$ 300,00 de R$ 300,00. *Quem adiantou* aparece com a primeira parte de terceiro.
- [ ] Tente salvar com duas partes do mesmo terceiro, e com a soma errada: o painel recusa com a
      frase certa.
- [ ] Salve. Aparecem três linhas: uma no Conjunto e duas na seção de quem adiantou, com
      *Teste jantar - Teste Fulana* e *Teste jantar - Teste Beltrana*, cada uma com R$ 100,00 e
      a marca *parte de R$ 300,00*. O subtotal de cada seção sobe certo.
- [ ] O **Somado** da coluna do cartão no Resumo subiu R$ 300,00; o *A receber* de quem adiantou
      subiu R$ 200,00; o Conjunto, R$ 100,00.
- [ ] Na seção **A receber de terceiros**, *Teste Fulana* e *Teste Beltrana* aparecem cada uma no
      seu grupo, com *parte de R$ 300,00*. Marque *Recebido* na Fulana: a Beltrana continua em
      aberto.
- [ ] Clique numa das linhas: o painel abre a compra inteira, com as três partes. Remova as
      partes até sobrar a da Beltrana: o painel volta a *Alguém vai devolver*, com *Teste
      Beltrana* e quem adiantou no *De quem*. Feche **sem salvar**.
- [ ] Busque *beltrana*: a compra aparece uma vez, *a receber de Teste Fulana e Teste Beltrana*.
- [ ] Crie *Teste 70/30*, R$ 100,00, dividida em Nardy R$ 70,00 e Nick R$ 30,00: uma linha em
      cada seção, sem *Quem adiantou*.
- [ ] Exclua os dois lançamentos de teste, **todas as parcelas**, e arquive *Teste Fulana* e
      *Teste Beltrana* em Configurações.
```

- [ ] **Passo 6: O estado, o CLAUDE.md e o README**

Em `docs/estado.md`, troque a data do topo por `2026-12-13` e acrescente, como **primeiro**
parágrafo de `## Onde estamos`:

```markdown
**Em 2026-12-13 o bloco 3 (compra dividida) ficou pronto na branch `compra-dividida`, sem merge.**
Uma compra pode ser dividida em partes, cada uma com o seu destino (Nardy, Nick, Conjunto ou um
terceiro) e o seu valor; a grade mostra uma linha por parte, o Resumo e os gráficos contam cada
parte no seu lugar, e o *A receber* marca o devolvido por parte. A migration
`20261213120000_partes_da_compra` só acrescenta duas tabelas e vai para produção **antes** do
push, com a palavra do usuário. `devedorNome` saiu do `schema.prisma`; a coluna sai do banco numa
segunda migration, **depois** do push e do Passo 17 de [`verificacao-visual.md`](verificacao-visual.md)
(ver *`devedorNome` sai em dois tempos* em [`decisoes.md`](decisoes.md)). O desenho está em
[`specs/2026-12-13-compra-dividida-design.md`](specs/2026-12-13-compra-dividida-design.md), e o
plano em [`plans/compra-dividida.md`](plans/compra-dividida.md).
```

No parágrafo do bloco 2, troque a última frase (**O próximo é o bloco 3**…) por "O bloco 3 veio
em seguida." Atualize as contagens de testes que o arquivo cita para as que o `npm test` e o
`npm run test:banco` derem agora, e acrescente `partes.test.ts` onde o arquivo lista os testes
de banco.

Em `CLAUDE.md`:

- Na tabela de documentos, depois da linha de `2026-12-11-comentarios-e-docs-api-design.md`,
  acrescente:
  `| [\`docs/specs/2026-12-13-compra-dividida-design.md\`](docs/specs/2026-12-13-compra-dividida-design.md) | Design do bloco 3: a compra dividida em partes, a fatia de cada parte e a saída do \`devedorNome\` |`
- Em *Vocabulário do domínio*, depois de **Parcela**, acrescente:
  "- **Parte** — numa compra dividida, o pedaço do valor que é de um destino: Nardy, Nick, o
  Conjunto ou um terceiro. Só a compra dividida tem partes. O que aparece num mês é a fatia da
  parte na parcela."
- Na convenção de testes, troque "275" e "377" pelos números que o `npm test` e o
  `npm run test:banco` derem agora.

Em `README.md`, no item **Separa reembolso de terceiro**, acrescente no fim da frase: "e divide
uma compra em partes, quando cada um paga a sua." Na linha da tabela de `docs/specs/`, troque "e
a limpeza de comentários com o `docs/api/`" por "a limpeza de comentários com o `docs/api/`, e a
compra dividida".

- [ ] **Passo 7: Rodar tudo**

Run: `npx tsc --noEmit && npm run lint && npm test && npm run build`
Expected: sem erro; **320 passed | 133 skipped (453)**; build sem erro.

Run: `npm run test:banco`
Expected: **453 passed**.

- [ ] **Passo 8: Commit**

```bash
git add scripts/dados-ficticios.ts docs/regras-de-negocio.md docs/decisoes.md docs/arquitetura.md docs/estado.md docs/verificacao-visual.md CLAUDE.md README.md
git commit -m "$(cat <<'EOF'
Documenta a compra dividida e o roteiro para conferi-la na tela

As regras, as decisoes que parecem melhoraveis (lista controlada, fatia
calculada na leitura, devedorNome em dois tempos) e o Passo 17, que so
o usuario consegue fazer.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

---

## Fechamento

Depois das oito tarefas: revisão final da branch inteira, `npx tsc --noEmit`, `npm run lint`,
`npm test`, `npm run test:banco` e `npm run build`.

**A publicação tem ordem, e cada passo pede a palavra do usuário** (armadilha 23):

1. `npx prisma migrate deploy` contra **produção** (a `DATABASE_URL` e a `DIRECT_URL` do `.env`),
   **antes** do push. O código no ar não lê nada do que ela cria. A saída tem que dizer que
   aplicou `20261213120000_partes_da_compra`.
2. Merge na `main` e push; a Vercel publica. No merge, o parágrafo do `estado.md` que diz "sem
   merge" passa a dizer que o bloco 3 entrou na `main` e que a primeira migration foi aplicada.
3. Conferir o deploy na Vercel e pedir ao usuário o **Passo 17** do roteiro.
4. **Com a palavra do usuário, depois do Passo 17:** a migration de remoção, num commit próprio
   na `main`, como abaixo.

### A migration de remoção

- [ ] **Passo 1: A migration**

`prisma/migrations/20261213130000_tira_devedor_nome/migration.sql`:

```sql
-- Bloco 3, segunda migration: roda depois do push, quando nenhum codigo no ar grava a coluna.
-- Liga uma ultima vez o que o codigo do bloco 1, numa volta pela Vercel, gravou so com o texto.
SELECT ligar_terceiros();

ALTER TABLE "Lancamento" DROP COLUMN "devedorNome";

DROP FUNCTION ligar_terceiros();
DROP FUNCTION chave_terceiro(TEXT);
```

O `schema.prisma` não muda: o campo já saiu na Tarefa 2.

- [ ] **Passo 2: Os testes que gravavam a coluna**

- Em `src/server/repositorios/terceiro.test.ts`, apague os `describe('chave_terceiro', ...)` e
  `describe('ligar_terceiros', ...)` inteiros e os helpers que só eles usam (`reembolsoAntigo`,
  `ligar`, `terceiroDe`, e o import de `chaveDoTerceiro` se ficar sem uso).
- Em `src/server/repositorios/lancamento.test.ts`, apague o caso `'sem mudar nada nao divide,
  mesmo com o texto antigo em outra grafia'`.
- Em `src/domain/terceiro.ts`, apague o comentário que diz que a função SQL `chave_terceiro`
  repete a regra.

- [ ] **Passo 3: A documentação**

- Em `docs/api/servidor.md`, no `### \`Lancamento\``, apague o item de `devedorNome`.
- Em `docs/api/dominio.md`, na entrada de `chaveDoTerceiro`, apague a menção à função SQL.
- Em `docs/decisoes.md`, na seção *`devedorNome` sai em dois tempos*, acrescente que a segunda
  migration foi aplicada, com a data; e na seção *A regra da chave existe duas vezes, no domínio
  e em SQL*, acrescente no topo: "**Desde a segunda migration do bloco 3, só no domínio**: a
  função SQL saiu junto com `devedorNome`."
- Em `docs/estado.md`, registre a segunda migration e as contagens novas; em `CLAUDE.md`, as
  contagens.

- [ ] **Passo 4: Rodar, e aplicar com a palavra do usuário**

Run: `npx tsc --noEmit && npm run lint && npm test && npm run build`
Expected: sem erro.

Run: `npm run test:banco`
Expected: o runner aplica `20261213130000_tira_devedor_nome` na branch de teste, e tudo passa.

**Com a palavra do usuário:** `npx prisma migrate deploy` em produção (a saída diz que aplicou
`20261213130000_tira_devedor_nome`), commit na `main` com a mensagem abaixo, e push.

```bash
git add prisma/migrations/20261213130000_tira_devedor_nome src/server/repositorios/terceiro.test.ts src/server/repositorios/lancamento.test.ts src/domain/terceiro.ts docs/api/servidor.md docs/api/dominio.md docs/decisoes.md docs/estado.md CLAUDE.md
git commit -m "$(cat <<'EOF'
Apaga devedorNome e as funcoes que ligavam o texto ao cadastro

Nenhum codigo no ar grava a coluna desde o push do bloco 3. Antes de
apagar, liga uma ultima vez o que uma volta pela Vercel tenha gravado so
com o texto.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
)"
```

Depois desta migration, **não volte pela Vercel para antes do bloco 3** (ver *`devedorNome` sai
em dois tempos* em `decisoes.md`).
