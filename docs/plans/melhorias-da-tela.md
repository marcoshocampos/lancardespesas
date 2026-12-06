# Melhorias da tela de lançamento — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development
> (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os
> passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** quatro ajustes de tela — a coluna e o campo passam a se chamar *Data da compra*,
lançar começa com a data de hoje, os campos de dinheiro ganham a vírgula de app de banco, e
cada linha da grade ganha uma caixinha de conferido que risca a linha.

**Arquitetura:** nada muda no banco, nas actions ou nos cálculos. A regra da digitação é pura,
em `src/domain/money.ts`, e um componente de campo a liga aos três formulários que recebem
dinheiro. A data de hoje vem do servidor, pela mesma função que já dá a competência atual. As
marcas de conferido vivem no `localStorage`, lidas por `useSyncExternalStore` para não divergir
na hidratação.

**Stack:** Next.js 16 App Router, React 19, TypeScript estrito (`exactOptionalPropertyTypes`,
`noUncheckedIndexedAccess`), Vitest, Tailwind 4, shadcn/ui.

**Desenho:** [`docs/specs/2026-12-06-melhorias-da-tela-design.md`](../specs/2026-12-06-melhorias-da-tela-design.md).
Leia antes de começar: este plano diz **como**, o desenho diz **o quê** e **por quê**. Leia
também as armadilhas de [`docs/arquitetura.md`](../arquitetura.md), em especial a 22.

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
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Na branch `melhorias-da-tela` os
  commits por tarefa estão liberados; **merge na `main` e push só com a palavra do usuário**.
- `git` só pela ferramenta Bash (não está no PATH do PowerShell nesta máquina).
- Verificação de tipos: `npx tsc --noEmit`. O Vitest não confere tipo nenhum. Lint:
  `npm run lint` — o `eslint-plugin-react-hooks` 7 recusa `setState` dentro de `useEffect`.
- O Despesas exige login com Google, que os agentes não fazem: a conferência na tela é do
  usuário, pelo roteiro. Não tente abrir a tela logada.

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `src/domain/money.ts` (+ `.test.ts`) | modificar | `MAXIMO_DE_DIGITOS`, `formatarValorDoCampo`, `normalizarDigitacao`, `lerColagem` |
| `src/components/ui/campo-valor.tsx` | criar | O campo de dinheiro com a vírgula de app de banco |
| `src/components/despesas/painel-lancamento.tsx` | modificar | Usa `CampoValor`; data de hoje; rótulo *Data da compra* |
| `src/components/recorrentes/lista-recorrentes.tsx` | modificar | Usa `CampoValor`, sem negativo |
| `src/components/resumo/conferencia-fatura.tsx` | modificar | Usa `CampoValor` no valor do extrato |
| `src/app/competencia-atual.ts` | modificar | `dataDeHoje()`; `competenciaAtual()` passa a usá-la |
| `src/app/(app)/despesas/page.tsx` | modificar | Passa `hoje` à grade |
| `src/components/despesas/grade-lancamentos.tsx` | modificar | Cabeçalhos; `hoje` ao painel; `useConferidos` |
| `src/components/despesas/conferidos.ts` (+ `.test.ts`) | criar | Chaves, leitura, alternância e serialização das marcas; o hook |
| `src/components/despesas/secao-pessoa.tsx` | modificar | A caixinha e o riscado da linha |
| `docs/…`, `CLAUDE.md`, `README.md` | modificar | Regras, decisões, arquitetura, roteiro, estado, contagens |

---

### Tarefa 1: A regra da digitação

**Arquivos:**
- Modificar: `src/domain/money.ts`
- Testar: `src/domain/money.test.ts`

**Interfaces:**
- Consome: `formatarBRL(valor: Centavos): string` e `reaisParaCentavos(texto: string): Centavos`,
  que já existem no mesmo arquivo.
- Produz (a Tarefa 2 depende destes nomes):
  - `export const MAXIMO_DE_DIGITOS = 9;`
  - `export function formatarValorDoCampo(valor: Centavos): string`
  - `export function normalizarDigitacao(texto: string, permitirNegativo: boolean): string`
  - `export function lerColagem(texto: string, permitirNegativo: boolean): string | null`

- [ ] **Passo 1: Escrever os testes que falham**

Acrescente ao fim de `src/domain/money.test.ts`, e inclua os três nomes novos no `import` do
topo (`import { formatarBRL, formatarValorDoCampo, lerColagem, normalizarDigitacao, reaisParaCentavos } from './money';`):

```ts
describe('formatarValorDoCampo', () => {
  it('formata como o campo mostra, sem o simbolo da moeda', () => {
    expect(formatarValorDoCampo(102551)).toBe('1.025,51');
    expect(formatarValorDoCampo(-5000)).toBe('-50,00');
    expect(formatarValorDoCampo(0)).toBe('0,00');
  });
});

describe('normalizarDigitacao', () => {
  // Cada linha e o texto que o campo tem DEPOIS da tecla, e o que ele passa a mostrar.
  it('preenche os centavos pela direita, como app de banco', () => {
    expect(normalizarDigitacao('1', false)).toBe('0,01');
    expect(normalizarDigitacao('0,012', false)).toBe('0,12');
    expect(normalizarDigitacao('0,123', false)).toBe('1,23');
    expect(normalizarDigitacao('1,234', false)).toBe('12,34');
    expect(normalizarDigitacao('12,345', false)).toBe('123,45');
    expect(normalizarDigitacao('123,456', false)).toBe('1.234,56');
  });

  it('chega a 50,00 digitando 5 0 0 0', () => {
    expect(normalizarDigitacao('5', false)).toBe('0,05');
    expect(normalizarDigitacao('0,050', false)).toBe('0,50');
    expect(normalizarDigitacao('0,500', false)).toBe('5,00');
    expect(normalizarDigitacao('5,000', false)).toBe('50,00');
  });

  it('apaga o ultimo digito com o Backspace', () => {
    expect(normalizarDigitacao('50,0', false)).toBe('5,00');
  });

  it('deixa o campo vazio quando nao sobra digito', () => {
    expect(normalizarDigitacao('', false)).toBe('');
    expect(normalizarDigitacao('0,0', false)).toBe('');
    expect(normalizarDigitacao('0', false)).toBe('');
  });

  it('ignora virgula, ponto e letras digitados', () => {
    expect(normalizarDigitacao('50,00,', false)).toBe('50,00');
    expect(normalizarDigitacao('0,05.', false)).toBe('0,05');
    expect(normalizarDigitacao('0,05a', false)).toBe('0,05');
  });

  it('ignora digitos alem do limite de nove', () => {
    expect(normalizarDigitacao('9.999.999,991', false)).toBe('9.999.999,99');
  });

  it('inverte o sinal com um "-" e desfaz com dois, quando aceita negativo', () => {
    expect(normalizarDigitacao('50,00-', true)).toBe('-50,00');
    expect(normalizarDigitacao('-50,00-', true)).toBe('50,00');
    expect(normalizarDigitacao('50,00', true)).toBe('50,00');
  });

  it('guarda o "-" sozinho, esperando os digitos de um estorno', () => {
    expect(normalizarDigitacao('-', true)).toBe('-');
    expect(normalizarDigitacao('-5', true)).toBe('-0,05');
    expect(normalizarDigitacao('-0,0', true)).toBe('-');
  });

  it('ignora o "-" quando o campo nao aceita negativo', () => {
    expect(normalizarDigitacao('50,00-', false)).toBe('50,00');
    expect(normalizarDigitacao('-', false)).toBe('');
  });
});

describe('lerColagem', () => {
  it('le o valor colado pelo leitor de sempre, e nao pela regra dos digitos', () => {
    expect(lerColagem('1.025,51', false)).toBe('1.025,51');
    expect(lerColagem('R$ 65', false)).toBe('65,00');
    expect(lerColagem('-100,00', true)).toBe('-100,00');
  });

  it('recusa o que o leitor recusa, como o ponto ambiguo', () => {
    expect(lerColagem('1.234', true)).toBeNull();
    expect(lerColagem('abc', true)).toBeNull();
  });

  it('recusa negativo onde ele nao vale', () => {
    expect(lerColagem('-100,00', false)).toBeNull();
  });

  it('recusa o que passa do limite de digitos do campo', () => {
    expect(lerColagem('10.000.000,00', true)).toBeNull();
    expect(lerColagem('9.999.999,99', true)).toBe('9.999.999,99');
  });
});
```

- [ ] **Passo 2: Rodar e ver falhar**

Rode: `npx vitest run src/domain/money.test.ts`
Esperado: FALHA — `formatarValorDoCampo`, `normalizarDigitacao` e `lerColagem` não existem.

- [ ] **Passo 3: Implementar**

Acrescente ao fim de `src/domain/money.ts`:

```ts
/** Maximo de digitos do campo de valor: R$ 9.999.999,99. */
export const MAXIMO_DE_DIGITOS = 9;

/** O texto que o campo de valor mostra, sem o "R$ ": 102551 vira "1.025,51"; -5000, "-50,00". */
export function formatarValorDoCampo(valor: Centavos): string {
  return formatarBRL(valor).replace('R$ ', '');
}

/**
 * Reescreve o texto do campo de valor como num app de banco: os digitos entram
 * pela direita, preenchendo os centavos ("5000" vira "50,00").
 *
 * O valor sai dos DIGITOS do texto inteiro, e nao da tecla apertada: digitar no
 * fim, apagar, editar no meio e o teclado do celular caem todos na mesma regra.
 * Virgula, ponto e qualquer outro caractere sao ignorados. Zeros a esquerda nao
 * contam, e o que passar de MAXIMO_DE_DIGITOS fica de fora.
 *
 * O sinal e a paridade dos "-": um inverte, dois desfazem. Sem nenhum digito, o
 * campo fica vazio (o `required` do formulario continua barrando o envio), ou so
 * com o "-", esperando os digitos de um estorno.
 */
export function normalizarDigitacao(texto: string, permitirNegativo: boolean): string {
  const digitos = texto.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAXIMO_DE_DIGITOS);
  const negativo = permitirNegativo && (texto.match(/-/g)?.length ?? 0) % 2 === 1;
  if (digitos === '') return negativo ? '-' : '';
  const centavos = Number(digitos);
  return formatarValorDoCampo(negativo ? -centavos : centavos);
}

/**
 * O texto colado no campo de valor, ja no formato do campo — ou `null` para
 * recusar a colagem e deixar o campo como estava.
 *
 * Colar NAO segue a regra dos digitos: "R$ 65" viraria 0,65. Passa pelo leitor
 * de sempre, `reaisParaCentavos`, e herda a recusa dele para o ambiguo ("1.234"),
 * pela mesma razao: um ponto de decimal colado de extrato nao pode virar, em
 * silencio, um valor cem vezes maior ou menor. Recusa tambem o negativo onde ele
 * nao vale e o que passa do limite de digitos do campo.
 */
export function lerColagem(texto: string, permitirNegativo: boolean): string | null {
  let centavos: Centavos;
  try {
    centavos = reaisParaCentavos(texto);
  } catch {
    return null;
  }
  if (centavos < 0 && !permitirNegativo) return null;
  if (String(Math.abs(centavos)).length > MAXIMO_DE_DIGITOS) return null;
  return formatarValorDoCampo(centavos);
}
```

- [ ] **Passo 4: Rodar e ver passar**

Rode: `npx vitest run src/domain/money.test.ts`
Esperado: PASSA, todos os testes do arquivo.

- [ ] **Passo 5: Commit**

```bash
git add src/domain/money.ts src/domain/money.test.ts
git commit -m "Ensina o dominio a ler o valor digitado como app de banco

Os digitos entram pela direita e a colagem passa pelo leitor de sempre,
para o campo de valor nunca transformar um ponto de decimal colado num
valor cem vezes maior.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 2: O campo de valor nos três formulários

**Arquivos:**
- Criar: `src/components/ui/campo-valor.tsx`
- Modificar: `src/components/despesas/painel-lancamento.tsx` (o `Input` de `id="campo-valor"`, perto da linha 562)
- Modificar: `src/components/recorrentes/lista-recorrentes.tsx` (o `Input` de `name="valor"`, perto da linha 156)
- Modificar: `src/components/resumo/conferencia-fatura.tsx` (o `Input` de `name="valorReal"`, perto da linha 151)

**Interfaces:**
- Consome (Tarefa 1): `formatarValorDoCampo`, `normalizarDigitacao`, `lerColagem` de `@/domain/money`.
- Produz: `export function CampoValor(props: CampoValorProps)`, com
  `{ id: string; name: string; valorInicial: number | null; permitirNegativo: boolean; required?: boolean | undefined; disabled?: boolean | undefined; className?: string | undefined; 'aria-describedby'?: string | undefined }`.

Não há teste automático de componente neste repositório (Vitest roda em `node`, só no
domínio). A regra foi testada na Tarefa 1; esta tarefa só liga o campo a ela, e a prova é
`tsc`, lint e build, mais o passo do roteiro visual da Tarefa 5.

- [ ] **Passo 1: Criar o componente**

`src/components/ui/campo-valor.tsx`:

```tsx
'use client';

import { useState, type ClipboardEvent } from 'react';
import { Input } from '@/components/ui/input';
import { formatarValorDoCampo, lerColagem, normalizarDigitacao } from '@/domain/money';

export type CampoValorProps = {
  id: string;
  /** O nome no FormData. O formulario le o texto com `reaisParaCentavos`, como sempre leu. */
  name: string;
  /** Centavos ja gravados, ou `null` para comecar vazio. */
  valorInicial: number | null;
  /** Lancamento (estorno) e conferencia (fatura com saldo credor) aceitam negativo; recorrente nao. */
  permitirNegativo: boolean;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  'aria-describedby'?: string | undefined;
};

/**
 * Campo de dinheiro com a virgula de app de banco: os digitos entram pela
 * direita ("5000" mostra "50,00"). A regra e pura e mora em `src/domain/money.ts`
 * (`normalizarDigitacao`, `lerColagem`); aqui so se liga o campo a ela.
 *
 * Controlado, ao contrario dos outros campos dos formularios, porque o texto e
 * reescrito a cada tecla. Isso nao reabre o problema dos campos que voltam ao
 * valor inicial (ver o `onSubmit` de `painel-lancamento.tsx`): o estado e deste
 * componente, e um re-render do pai nao o apaga.
 *
 * Colar substitui o campo inteiro: e um valor de extrato, nao um pedaco dele.
 */
export function CampoValor({ valorInicial, permitirNegativo, className, ...campo }: CampoValorProps) {
  const [texto, setTexto] = useState(valorInicial === null ? '' : formatarValorDoCampo(valorInicial));

  function colar(evento: ClipboardEvent<HTMLInputElement>) {
    evento.preventDefault();
    const lido = lerColagem(evento.clipboardData.getData('text'), permitirNegativo);
    if (lido !== null) setTexto(lido);
  }

  return (
    <Input
      {...campo}
      value={texto}
      onChange={(evento) => setTexto(normalizarDigitacao(evento.target.value, permitirNegativo))}
      onPaste={colar}
      inputMode="numeric"
      autoComplete="off"
      placeholder="0,00"
      className={`text-right tabular-nums ${className ?? ''}`}
    />
  );
}
```

- [ ] **Passo 2: Usar no painel de lançamento**

Em `painel-lancamento.tsx`, troque o `Input` do valor:

```tsx
            <Input
              id="campo-valor"
              name="valor"
              required
              inputMode="decimal"
              placeholder="0,00"
              defaultValue={editando ? formatarBRL(editando.linha.lancamentoValorCentavos).replace('R$ ', '') : ''}
              className="text-right tabular-nums"
            />
```

por:

```tsx
            <CampoValor
              id="campo-valor"
              name="valor"
              required
              permitirNegativo
              valorInicial={editando ? editando.linha.lancamentoValorCentavos : null}
            />
```

e acrescente `import { CampoValor } from '@/components/ui/campo-valor';` junto dos outros
imports de `@/components/ui/`. `formatarBRL` continua em uso (a linha do conflito); não remova.

- [ ] **Passo 3: Usar na recorrente**

Em `lista-recorrentes.tsx`, troque o `Input` de `name="valor"` por:

```tsx
        <CampoValor
          id={`${idBase}-valor`}
          name="valor"
          required
          permitirNegativo={false}
          valorInicial={recorrente ? recorrente.valorCentavos : null}
        />
```

e acrescente o import de `CampoValor`. `formatarBRL` continua em uso (a lista, perto da linha 302).

- [ ] **Passo 4: Usar na conferência da fatura**

Em `conferencia-fatura.tsx`, troque o `Input` de `name="valorReal"` por:

```tsx
            <CampoValor
              key={valorReal ?? 'vazio'}
              id={idCampo}
              name="valorReal"
              permitirNegativo
              valorInicial={valorReal}
              disabled={travada}
              aria-describedby={idEstado}
              className="w-32"
            />
```

O `key` fica: é ele que relê o valor gravado quando o extrato muda. Acrescente o import de
`CampoValor`. **`formatarBRL` fica sem uso neste arquivo**: tire-o do import de
`@/domain/money`, senão o lint falha. Se o `Input` também ficar sem uso, tire o import dele.

- [ ] **Passo 5: Conferir tipos, lint e testes**

Rode: `npx tsc --noEmit` — esperado: sem erro.
Rode: `npm run lint` — esperado: sem erro.
Rode: `npm test` — esperado: tudo passa.

- [ ] **Passo 6: Commit**

```bash
git add src/components/ui/campo-valor.tsx src/components/despesas/painel-lancamento.tsx src/components/recorrentes/lista-recorrentes.tsx src/components/resumo/conferencia-fatura.tsx
git commit -m "Poe a virgula de app de banco nos tres campos de dinheiro

Lancamento, recorrente e extrato da fatura passam a se comportar igual:
digitar 5000 mostra 50,00, sem nunca digitar a virgula. O envio continua
o mesmo texto que o servidor ja le.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 3: "Data da compra" e hoje como padrão

**Arquivos:**
- Modificar: `src/app/competencia-atual.ts`
- Modificar: `src/app/(app)/despesas/page.tsx`
- Modificar: `src/components/despesas/grade-lancamentos.tsx`
- Modificar: `src/components/despesas/painel-lancamento.tsx`

**Interfaces:**
- Produz: `export function dataDeHoje(): DataISO` em `src/app/competencia-atual.ts`; a prop
  `hoje: string` em `GradeLancamentos`, `PainelLancamento` e `Formulario`.
- A Tarefa 4 mexe de novo em `CABECALHOS`, partindo do que esta tarefa deixa.

Sem teste automático: `dataDeHoje` é a única peça que toca o relógio, e por isso fica fora de
`src/domain/` e sem teste, como `competenciaAtual` já ficava.

- [ ] **Passo 1: Expor a data de hoje**

Substitua a função de `src/app/competencia-atual.ts` (mantenha os imports) por:

```ts
/**
 * Data de hoje, no fuso America/Sao_Paulo — nunca no fuso do runtime.
 *
 * Na Vercel o runtime roda em UTC: usar `new Date()` direto faz as telas virarem o dia
 * (e o mes) entre 21h e meia-noite no horario de Brasilia. `Intl.DateTimeFormat('sv-SE',
 * { timeZone })` ja formata a data corrigida como "AAAA-MM-DD", que e o formato de DataISO.
 *
 * Fica fora de src/domain/ de proposito: e a unica peca que toca o relogio, e por isso
 * nao pode ser funcao pura nem tem teste automatizado.
 */
export function dataDeHoje(): DataISO {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

/** Competencia do "hoje", no mesmo fuso — ver `dataDeHoje`. */
export function competenciaAtual(): Competencia {
  return competenciaDeDataISO(dataDeHoje());
}
```

- [ ] **Passo 2: Levar a data até o painel**

Em `src/app/(app)/despesas/page.tsx`: importe `dataDeHoje` junto de `competenciaAtual`
(`import { competenciaAtual, dataDeHoje } from '@/app/competencia-atual';`) e passe
`hoje={dataDeHoje()}` ao `<GradeLancamentos>`.

Em `grade-lancamentos.tsx`: acrescente ao tipo `Props`

```ts
  /** A data de hoje em Sao Paulo, do servidor: e a Data da compra inicial ao lancar. */
  hoje: string;
```

receba `hoje` na desestruturação de `GradeLancamentos` e passe `hoje={hoje}` ao `<PainelLancamento>`.

Em `painel-lancamento.tsx`: acrescente a mesma prop, com o mesmo comentário, aos tipos
`Props` (de `PainelLancamento`) e `FormularioProps`; receba-a nas duas desestruturações e
passe `hoje={hoje}` do `PainelLancamento` ao `<Formulario>`.

- [ ] **Passo 3: Usar a data e trocar o rótulo**

Em `painel-lancamento.tsx`, dentro de `Formulario`:

```ts
  const [dataCompra, setDataCompra] = useState(editando?.linha.dataCompra ?? hoje);
```

e no campo:

```tsx
            <Label htmlFor="campo-data-compra">Data da compra</Label>
            <Input
              id="campo-data-compra"
              name="dataCompra"
              type="date"
              required
              defaultValue={editando?.linha.dataCompra ?? hoje}
              disabled={soValor}
              onChange={(evento) => setDataCompra(evento.target.value)}
            />
```

Com `dataCompra` preenchido desde a abertura, `divergenciaDaData` passa a calcular o aviso já
ao abrir. É o comportamento pedido (spec, 2.2); não o esconda.

- [ ] **Passo 4: Trocar o cabeçalho da grade**

Em `grade-lancamentos.tsx`:

```ts
const CABECALHOS = ['Data da compra', 'Descrição', 'Categoria', 'Parc.', 'Valor', 'Ações'];
```

e no `<th>` do `map`, acrescente `whitespace-nowrap` à classe, para *Data da compra* não
quebrar em duas linhas:

```tsx
                <th
                  key={c}
                  className={`whitespace-nowrap px-3 py-2 font-medium ${c === 'Valor' || c === 'Ações' ? 'text-right' : 'text-left'}`}
                >
```

- [ ] **Passo 5: Conferir tipos, lint, testes e build**

Rode: `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build` — esperado: todos sem erro.

- [ ] **Passo 6: Commit**

```bash
git add src/app/competencia-atual.ts "src/app/(app)/despesas/page.tsx" src/components/despesas/grade-lancamentos.tsx src/components/despesas/painel-lancamento.tsx
git commit -m "Comeca o lancamento com a data de hoje e diz que ela e da compra

Quase todo lancamento e de uma compra recente, e o campo vazio obrigava a
abrir o calendario toda vez. Hoje vem do servidor, no fuso de Sao Paulo,
pela mesma funcao que ja dava a competencia atual.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 4: O check de conferido

**Arquivos:**
- Criar: `src/components/despesas/conferidos.ts`
- Testar: `src/components/despesas/conferidos.test.ts`
- Modificar: `src/components/despesas/grade-lancamentos.tsx`
- Modificar: `src/components/despesas/secao-pessoa.tsx`

**Interfaces:**
- Consome (Tarefa 3): `CABECALHOS` já com `'Data da compra'` e o `<th>` com `whitespace-nowrap`.
- Produz, em `conferidos.ts`:
  - `chaveDoConferido(lancamentoId: string, numero: number): string`
  - `chaveDoArmazenamento(competencia: string): string`
  - `lerConferidos(texto: string | null): ReadonlySet<string>`
  - `alternarConferido(conferidos: ReadonlySet<string>, chave: string): ReadonlySet<string>`
  - `serializarConferidos(conferidos: ReadonlySet<string>): string`
  - `useConferidos(competencia: string): { conferidos: ReadonlySet<string>; alternar: (chave: string) => void }`
- `SecaoPessoa` ganha as props `conferidos: ReadonlySet<string>` e
  `onAlternarConferido: (chave: string) => void`.

- [ ] **Passo 1: Escrever os testes que falham**

`src/components/despesas/conferidos.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  alternarConferido,
  chaveDoArmazenamento,
  chaveDoConferido,
  lerConferidos,
  serializarConferidos,
} from './conferidos';

describe('chaves', () => {
  it('marca pelo lancamento e pelo numero da parcela, e nao pelo id da parcela', () => {
    expect(chaveDoConferido('lanc1', 3)).toBe('lanc1:3');
  });

  it('guarda uma lista por competencia', () => {
    expect(chaveDoArmazenamento('2026-12')).toBe('lancardespesas:conferidos:2026-12');
  });
});

describe('lerConferidos', () => {
  it('le a lista gravada', () => {
    expect([...lerConferidos('["a:1","b:2"]')]).toEqual(['a:1', 'b:2']);
  });

  it('trata ausencia e lixo como nenhuma marca', () => {
    expect(lerConferidos(null).size).toBe(0);
    expect(lerConferidos('nao e json').size).toBe(0);
    expect(lerConferidos('{"a":1}').size).toBe(0);
  });

  it('descarta o que nao for texto dentro da lista', () => {
    expect([...lerConferidos('["a:1",2,null]')]).toEqual(['a:1']);
  });
});

describe('alternarConferido', () => {
  it('marca o que nao estava marcado, e desmarca o que estava', () => {
    const marcado = alternarConferido(new Set(), 'a:1');
    expect(marcado.has('a:1')).toBe(true);
    expect(alternarConferido(marcado, 'a:1').has('a:1')).toBe(false);
  });

  it('nao muda a lista recebida', () => {
    const original = new Set(['a:1']);
    alternarConferido(original, 'b:2');
    expect([...original]).toEqual(['a:1']);
  });
});

describe('serializarConferidos', () => {
  it('grava em ordem, e volta igual pela leitura', () => {
    const texto = serializarConferidos(new Set(['b:2', 'a:1']));
    expect(texto).toBe('["a:1","b:2"]');
    expect([...lerConferidos(texto)]).toEqual(['a:1', 'b:2']);
  });
});
```

- [ ] **Passo 2: Rodar e ver falhar**

Rode: `npx vitest run src/components/despesas/conferidos.test.ts`
Esperado: FALHA — o módulo `./conferidos` não existe.

- [ ] **Passo 3: Implementar**

`src/components/despesas/conferidos.ts`:

```ts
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
```

- [ ] **Passo 4: Rodar e ver passar**

Rode: `npx vitest run src/components/despesas/conferidos.test.ts`
Esperado: PASSA.

- [ ] **Passo 5: A coluna na grade**

Em `grade-lancamentos.tsx`:

1. Importe `import { useConferidos } from './conferidos';`.
2. `CABECALHOS` ganha a coluna na frente:

```ts
const CABECALHOS = ['Conferido', 'Data da compra', 'Descrição', 'Categoria', 'Parc.', 'Valor', 'Ações'];
```

3. O `<th>` do `map` estreita a coluna nova e esconde o texto dela, que fica só para leitor de tela:

```tsx
                <th
                  key={c}
                  className={`whitespace-nowrap px-3 py-2 font-medium ${c === 'Valor' || c === 'Ações' ? 'text-right' : 'text-left'} ${c === 'Conferido' ? 'w-8 pr-0' : ''}`}
                >
                  {c === 'Conferido' ? <span className="sr-only">{c}</span> : c}
                </th>
```

4. Logo abaixo do `useState` de `estado` em `GradeLancamentos` (no corpo do componente, nunca
   dentro do `conteudo`, que é uma função chamada condicionalmente):

```ts
  // So visual: marca o que ja foi conferido contra o extrato. Ver `conferidos.ts`.
  const { conferidos, alternar: alternarConferido } = useConferidos(competencia);
```

5. Passe ao `<SecaoPessoa>`: `conferidos={conferidos}` e `onAlternarConferido={alternarConferido}`.

- [ ] **Passo 6: A caixinha e o riscado na linha**

Em `secao-pessoa.tsx`:

1. Importe `import { chaveDoConferido } from './conferidos';`.
2. Em `Props`, acrescente:

```ts
  /** Marcas de conferido do mes (`conferidos.ts`). So visuais: nenhum numero muda. */
  conferidos: ReadonlySet<string>;
  onAlternarConferido: (chave: string) => void;
```

3. Em `LinhaProps`, acrescente:

```ts
  /** Ja foi conferida contra o extrato: a linha apaga e risca a descricao e o valor. */
  conferida: boolean;
  onAlternarConferido: () => void;
```

4. Em `LinhaDaSecao`, receba `conferida` e `onAlternarConferido` e troque o corpo do `<tr>` por
   este. A barra de acento do destaque passa para a primeira célula, que agora é a da caixinha;
   o resto das células é o de hoje, com a cor apagada e o riscado quando `conferida`:

```tsx
    <tr
      ref={ref}
      data-destaque={destacada || undefined}
      data-conferida={conferida || undefined}
      className={`group border-b border-borda-suave last:border-0 hover:bg-realce ${destacada ? 'bg-acento/10' : ''}`}
    >
      {/* A barra de acento na primeira celula, e nao borda no <tr>: borda e
          sombra em linha de tabela nao desenham igual em todo navegador. */}
      <td className={`w-8 py-2 pl-3 pr-0 ${destacada ? 'shadow-[inset_3px_0_0_var(--color-acento)]' : ''}`}>
        <input
          type="checkbox"
          checked={conferida}
          onChange={onAlternarConferido}
          aria-label={`Conferido: ${linha.descricao}`}
          className="size-4 cursor-pointer align-middle accent-acento"
        />
      </td>
      <td className={`px-3 py-2 ${esmaecida || conferida ? 'text-tinta-apagada' : 'text-tinta-fraca'}`}>
        {linha.dataCompra.slice(8, 10)}/{linha.dataCompra.slice(5, 7)}
      </td>
      <td className="px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={conferida ? 'text-tinta-apagada line-through' : 'text-tinta'}>{linha.descricao}</span>
          {linha.ehReembolso && (
            <Badge variant="secondary" className="bg-atencao-fundo text-atencao">
              a receber
            </Badge>
          )}
        </div>
      </td>
      <td className="px-3 py-2">
        <div className={`flex items-center gap-1.5 ${conferida ? 'text-tinta-apagada' : 'text-tinta-fraca'}`}>
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full"
            style={{ background: categoriaCor }}
          />
          {linha.categoriaNome}
        </div>
      </td>
      <td className={`px-3 py-2 ${conferida ? 'text-tinta-apagada' : 'text-tinta-fraca'}`}>{rotuloParcela(linha)}</td>
      <td
        className={`px-3 py-2 text-right font-medium tabular-nums ${conferida ? 'text-tinta-apagada line-through' : 'text-tinta'}`}
      >
        {formatarBRL(linha.valorCentavos)}
      </td>
      <td className="px-3 py-2 text-right align-top">
        <AcoesLinha linha={linha} competencia={competencia} travadas={travadas} onEditar={() => onEditar(linha)} />
      </td>
    </tr>
```

5. Em `SecaoPessoa`, receba `conferidos` e `onAlternarConferido`, e no `map` das linhas:

```tsx
      {grupo.itens.map((item, indice) => {
        const anterior = grupo.itens[indice - 1];
        const esmaecida = anterior !== undefined && anterior.linha.dataCompra === item.linha.dataCompra;
        const categoriaCor = categorias.find((c) => c.id === item.linha.categoriaId)?.cor;
        const chaveConferido = chaveDoConferido(item.linha.lancamentoId, item.linha.numero);

        return (
          <LinhaDaSecao
            key={item.linha.parcelaId}
            linha={item.linha}
            esmaecida={esmaecida}
            categoriaCor={categoriaCor}
            competencia={competencia}
            travadas={travadas}
            destacada={item.linha.lancamentoId === destaque}
            conferida={conferidos.has(chaveConferido)}
            onAlternarConferido={() => onAlternarConferido(chaveConferido)}
            onEditar={onEditar}
          />
        );
      })}
```

O subtotal da seção (`grupo.subtotalCentavos`) **não** olha a marca: é só visual.

- [ ] **Passo 7: Conferir tipos, lint, testes e build**

Rode: `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build` — esperado: todos sem erro.

- [ ] **Passo 8: Commit**

```bash
git add src/components/despesas/conferidos.ts src/components/despesas/conferidos.test.ts src/components/despesas/grade-lancamentos.tsx src/components/despesas/secao-pessoa.tsx
git commit -m "Deixa riscar na grade o que ja foi conferido contra o extrato

A marca e so visual e fica no navegador: serve para a conferencia de uma
sentada, sem banco, sem fluxo novo e sem mexer em numero nenhum.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 5: Documentação

**Arquivos:**
- Modificar: `docs/regras-de-negocio.md`, `docs/decisoes.md`, `docs/arquitetura.md`,
  `docs/verificacao-visual.md`, `docs/estado.md`, `CLAUDE.md`, `README.md`

Leia cada arquivo antes de editar e siga o tom e o formato dele. Nada de dado financeiro real.

- [ ] **Passo 1: Regras de negócio**

Em `docs/regras-de-negocio.md`:
- Em **Valor digitado** (seção 2): um parágrafo sobre o campo de app de banco — dígitos pela
  direita, `-` inverte o sinal no lançamento e na conferência e é ignorado na recorrente, colar
  passa pelo leitor e o ambíguo é recusado.
- Em **O campo Fatura** (seção 1): ao lançar, *Data da compra* começa em hoje (São Paulo), a
  Fatura continua no mês da tela, e por isso o aviso pode aparecer logo ao abrir.
- Uma seção nova no fim, **14. Marca de conferido**, com o que a spec diz em 2.4: só visual,
  no navegador, por lançamento e número da parcela, não muda número nenhum, não há "limpar tudo".

- [ ] **Passo 2: Decisões**

Em `docs/decisoes.md`, duas entradas no formato das outras (título que afirma a escolha,
**Decisão do usuário, 2026-12-06.**, o porquê e a alternativa descartada):
- **A marca de conferido fica no navegador, e não no banco** — o pedido foi explícito em não
  querer fluxo novo; o casal lança na mesma mesa; a alternativa no banco exigiria coluna,
  action e lock otimista para algo que não muda número.
- **O campo de valor lê os dígitos, e a colagem passa pelo leitor** — a regra pelos dígitos do
  texto inteiro e não pelas teclas; colar pelo `reaisParaCentavos` porque `R$ 65` pela regra
  dos dígitos viraria `0,65`, e o ambíguo continua recusado.

- [ ] **Passo 3: Arquitetura**

Em `docs/arquitetura.md`:
- Nas tabelas de componentes, as linhas de `ui/campo-valor.tsx` e `despesas/conferidos.ts`, no
  formato das vizinhas.
- Uma armadilha nova, numerada depois da última: **`localStorage` só por
  `useSyncExternalStore`, com `getServerSnapshot` nulo.** Ler na renderização reabre o erro de
  hidratação da armadilha 22; `useState` + `useEffect` cai no lint do `react-hooks` 7.

- [ ] **Passo 4: Roteiro visual**

Em `docs/verificacao-visual.md`, um passo novo depois do último, **Melhorias da tela**, no
formato dos outros, com:
- O cabeçalho da grade e o rótulo do painel dizem *Data da compra*.
- *Novo lançamento* abre com a data de hoje; editar abre com a data gravada.
- No painel: digitar `5` `0` `0` `0` mostra `50,00`; Backspace mostra `5,00`; `-` mostra
  `-5,00` e um segundo `-` volta a `5,00`; colar `R$ 65` mostra `65,00`; colar `1.234` não muda
  o campo. Salvar um lançamento de teste e conferir o valor na grade; excluí-lo depois.
- Na recorrente, o `-` não faz nada. Na conferência da fatura, o valor do extrato se digita do
  mesmo jeito.
- Marcar a caixinha de uma linha: ela apaga e risca descrição e valor, e o subtotal da seção
  não muda. Recarregar a página: a marca continua. Editar a descrição dessa linha com *todas*:
  a marca continua. Desmarcar: a linha volta.

- [ ] **Passo 5: Estado, CLAUDE.md e README**

- `docs/estado.md`: no topo de *Onde estamos*, um parágrafo dizendo que as melhorias da tela
  estão na branch `melhorias-da-tela`, sem merge, sem migration, com o link para a spec e para o
  passo do roteiro; e que a divisão entre vários terceiros é o próximo design.
- `CLAUDE.md`: a linha da spec nova na tabela de documentos; as contagens de testes.
- `README.md`: as contagens de testes.

Para as contagens, rode `npm test` e leia o total da linha `Tests`; os testes de banco não
mudam nesta branch, então o total de `npm run test:banco` é o de `npm test` mais os 71 de
banco. Confira rodando `npm run test:banco`.

- [ ] **Passo 6: Commit**

```bash
git add docs CLAUDE.md README.md
git commit -m "Registra as melhorias da tela nas regras, decisoes e no roteiro

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Fechamento

Depois das cinco tarefas: revisão final da branch inteira, `npx tsc --noEmit`, `npm run lint`,
`npm test`, `npm run test:banco` e `npm run build`. **Não há migration.** Merge na `main` e push
só com a palavra do usuário; o push publica na Vercel. A conferência na tela é do usuário, pelo
passo novo do roteiro.
