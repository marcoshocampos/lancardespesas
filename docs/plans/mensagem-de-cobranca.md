# Mensagem de cobrança por terceiro — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development
> (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os
> passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** cada terceiro da seção *A receber de terceiros* do Resumo ganha um botão *Copiar
cobrança*, que copia para a área de transferência uma mensagem pronta para colar no WhatsApp,
com os itens ainda em aberto, a data de cada compra e o total em negrito.

**Arquitetura:** o texto é montado por uma função pura nova no domínio, `montarCobranca`, com
teste. A leitura do A receber (`carregarReembolsosDaCompetencia`) passa a trazer a data da
compra, um campo a mais no `select`. O botão mora no cabeçalho do grupo do terceiro em
`secao-a-receber.tsx`, chama a função com as linhas do grupo e grava pelo
`navigator.clipboard.writeText`. Nada é gravado no banco.

**Stack:** Next.js 16 App Router, React 19, TypeScript estrito (`exactOptionalPropertyTypes`,
`noUncheckedIndexedAccess`), Prisma 6, Vitest, Tailwind 4, shadcn/ui, lucide-react, sonner.

**Desenho:** [`docs/specs/2026-12-16-mensagem-de-cobranca-design.md`](../specs/2026-12-16-mensagem-de-cobranca-design.md).
Leia antes de começar: este plano diz **como**, o desenho diz **o quê** e **por quê**. A seção 2
dele tem o texto exato da mensagem. Leia também a seção *Comentários* do
[`CLAUDE.md`](../../CLAUDE.md).

## Restrições globais

- Dinheiro é `number` inteiro em centavos. Nenhum `float`, nunca.
- `src/domain/` é puro: nada de Prisma, `fetch`, `Date.now()`, `new Date()` ou `window` ali. A
  data sai da string `AAAA-MM-DD` por fatia.
- Identificadores de domínio em português sem acento; termos técnicos em inglês. **Textos de
  tela com acento**, comentários de código sem acento.
- **Comentários:** só o aviso que evita bug não óbvio, em `//` (ou `{/* */}` em JSX) de até duas
  linhas, sem JSDoc descritivo e sem histórico. O contrato e o porquê de cada export vão para
  `docs/api/`, e `scripts/docs-api.test.ts` (dentro do `npm test`) **falha** se um export de
  `src/domain/` ou `src/server/` não aparecer entre crases em algum arquivo de `docs/api/`. Toda
  tarefa que cria ou muda export escreve a entrada dele na mesma tarefa.
- `exactOptionalPropertyTypes` está ligado: prop opcional que pode receber `undefined` se
  declara `campo?: T | undefined`.
- **Este trabalho não tem migration.** Nunca rode `prisma migrate dev` nem `prisma migrate
  deploy`: a `DATABASE_URL` do `.env` é a de **produção**. **Não rode `npm run dev`**: ele
  também aponta para produção.
- Testes de banco **só** por `npm run test:banco`. **Nunca** ligue `TESTE_DESTRUTIVO=1` à mão. Se
  ele recusar com "Banco tem N lançamento(s)", pare e avise: não limpe a branch por conta própria.
- Antes deste plano, `npm test` dá **324 passed | 126 skipped (450)**. A Tarefa 1 acrescenta 8;
  as outras, nenhum.
- **Nenhum nome real de pessoa** em código, teste, comentário ou documento: o repositório é
  público. Nos exemplos, use os nomes que já estão nos documentos (Nardy, Nick) e os inventados
  (Fulana, Beltrana). Valores de exemplo são inventados.
- Commits em português, no imperativo, explicando o porquê, terminando com
  `Co-Authored-By: <o modelo que escreveu o commit> <noreply@anthropic.com>`, no formato dos
  commits anteriores. Na branch `mensagem-de-cobranca` os commits por tarefa estão liberados;
  **merge na `main` só com a palavra do usuário, e nada de push**: o usuário decidiu subir os
  blocos A, B e C juntos, num push só, depois do bloco C. Não commite a pasta `linkedin/`.
- `git` só pela ferramenta Bash (não está no PATH do PowerShell nesta máquina).
- Verificação de tipos: `npx tsc --noEmit`. O Vitest não confere tipo nenhum. Lint:
  `npm run lint`.
- O Resumo exige login com Google, que os agentes não fazem: a conferência na tela é do usuário,
  pelo Passo 19 do roteiro. Não tente abrir a tela logada.

## Antes da Tarefa 1

A spec e este plano estão na `main` sem commit, por escolha do usuário. Crie a branch a partir
da `main`; os dois arquivos vão junto e entram no commit da Tarefa 3.

```bash
git switch main
git switch -c mensagem-de-cobranca
```

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `src/domain/cobranca.ts` (+ `.test.ts`) | criar | `ItemDaCobranca` e `montarCobranca`: o texto exato da mensagem |
| `src/server/repositorios/resumo.ts` | modificar | `LinhaAReceber.dataCompra`, lida no `select` de `carregarReembolsosDaCompetencia` |
| `src/components/resumo/secao-a-receber.tsx` | modificar | O botão *Copiar cobrança* no cabeçalho do grupo do terceiro |
| `docs/api/dominio.md`, `docs/api/servidor.md`, `docs/api/componentes.md` | modificar | O contrato de cada peça, na tarefa que a cria |
| `docs/…`, `CLAUDE.md`, `README.md` | modificar | Regras, decisões, arquitetura, roteiro, estado, contagens |

---

### Tarefa 1: A mensagem no domínio

**Arquivos:**
- Criar: `src/domain/cobranca.ts`
- Teste: `src/domain/cobranca.test.ts`
- Modificar: `docs/api/dominio.md`

**Interfaces:**
- Consome: `formatarBRL(valor: Centavos): string` e `type Centavos` de `src/domain/money.ts`
  (`formatarBRL(32000)` devolve `'R$ 320,00'`, com espaço comum).
- Produz: `type ItemDaCobranca = { dataCompra: string; descricao: string; valorCentavos: Centavos; numero: number; numeroParcelas: number; parcelaValorCentavos: Centavos; parteId: string | null; recebido: boolean }`
  e `montarCobranca(terceiroNome: string, itens: readonly ItemDaCobranca[]): string | null`.

- [ ] **Passo 1: Escrever os testes que falham**

Crie `src/domain/cobranca.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { montarCobranca, type ItemDaCobranca } from './cobranca';

const item = (campos: Partial<ItemDaCobranca> = {}): ItemDaCobranca => ({
  dataCompra: '2026-12-03',
  descricao: 'Presente de aniversário',
  valorCentavos: 15000,
  numero: 1,
  numeroParcelas: 1,
  parcelaValorCentavos: 15000,
  parteId: null,
  recebido: false,
  ...campos,
});

describe('montarCobranca', () => {
  it('monta a mensagem inteira, com a formatacao do WhatsApp', () => {
    const texto = montarCobranca('Fulana', [
      item({
        dataCompra: '2026-11-20',
        descricao: 'Cinema',
        valorCentavos: 7000,
        parcelaValorCentavos: 7000,
        numero: 2,
        numeroParcelas: 3,
      }),
      item(),
      item({
        dataCompra: '2026-12-13',
        descricao: 'Jantar',
        valorCentavos: 10000,
        parcelaValorCentavos: 30000,
        parteId: 'p1',
      }),
    ]);

    expect(texto).toBe(
      [
        'Oi, Fulana! Tudo bem?',
        'Segue o que ficou em aberto:',
        '',
        '• 20/11 · Cinema (parcela 2/3) — R$ 70,00',
        '• 03/12 · Presente de aniversário — R$ 150,00',
        '• 13/12 · Jantar (sua parte de R$ 300,00) — R$ 100,00',
        '',
        '*Total: R$ 320,00*',
        '',
        'Obrigado!',
      ].join('\n'),
    );
  });

  it('deixa de fora o item recebido, e o total e so o dos em aberto', () => {
    const texto = montarCobranca('Fulana', [
      item(),
      item({ descricao: 'Cinema', valorCentavos: 7000, recebido: true }),
    ]);

    expect(texto).not.toContain('Cinema');
    expect(texto).toContain('*Total: R$ 150,00*');
  });

  it('sem item em aberto, nao ha mensagem', () => {
    expect(montarCobranca('Fulana', [item({ recebido: true })])).toBeNull();
    expect(montarCobranca('Fulana', [])).toBeNull();
  });

  it('compra a vista sem parte vai sem parenteses', () => {
    expect(montarCobranca('Fulana', [item()])).toContain('• 03/12 · Presente de aniversário — R$ 150,00\n');
  });

  it('parcelado e parte juntos ficam no mesmo parenteses', () => {
    const texto = montarCobranca('Fulana', [
      item({
        descricao: 'Jantar',
        numero: 2,
        numeroParcelas: 3,
        valorCentavos: 10000,
        parcelaValorCentavos: 30000,
        parteId: 'p1',
      }),
    ]);

    expect(texto).toContain('• 03/12 · Jantar (parcela 2/3, sua parte de R$ 300,00) — R$ 100,00\n');
  });

  it('com um item so, o total aparece mesmo assim', () => {
    expect(montarCobranca('Fulana', [item()])).toContain('*Total: R$ 150,00*');
  });

  it('a data sai como DD/MM, sem o ano', () => {
    expect(montarCobranca('Fulana', [item({ dataCompra: '2025-01-09' })])).toContain('• 09/01 · ');
  });

  it('mantem a ordem recebida, sem reordenar', () => {
    const texto = montarCobranca('Fulana', [
      item({ dataCompra: '2026-12-13', descricao: 'Jantar' }),
      item({ dataCompra: '2026-11-20', descricao: 'Cinema' }),
    ]);

    expect(texto?.indexOf('Jantar')).toBeLessThan(texto?.indexOf('Cinema') ?? -1);
  });
});
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx vitest run src/domain/cobranca.test.ts`
Expected: FAIL — o arquivo `./cobranca` não existe (`Failed to resolve import "./cobranca"` ou
equivalente).

- [ ] **Passo 3: Implementar**

Crie `src/domain/cobranca.ts`:

```ts
import { formatarBRL, type Centavos } from './money';

export type ItemDaCobranca = {
  dataCompra: string;
  descricao: string;
  valorCentavos: Centavos;
  numero: number;
  numeroParcelas: number;
  parcelaValorCentavos: Centavos;
  parteId: string | null;
  recebido: boolean;
};

function complemento(item: ItemDaCobranca): string {
  const pedacos: string[] = [];
  if (item.numeroParcelas > 1) pedacos.push(`parcela ${item.numero}/${item.numeroParcelas}`);
  if (item.parteId !== null) pedacos.push(`sua parte de ${formatarBRL(item.parcelaValorCentavos)}`);
  return pedacos.length === 0 ? '' : ` (${pedacos.join(', ')})`;
}

function linhaDoItem(item: ItemDaCobranca): string {
  const dia = item.dataCompra.slice(8, 10);
  const mes = item.dataCompra.slice(5, 7);
  return `• ${dia}/${mes} · ${item.descricao}${complemento(item)} — ${formatarBRL(item.valorCentavos)}`;
}

export function montarCobranca(terceiroNome: string, itens: readonly ItemDaCobranca[]): string | null {
  const emAberto = itens.filter((item) => !item.recebido);
  if (emAberto.length === 0) return null;
  const total = emAberto.reduce((soma, item) => soma + item.valorCentavos, 0);
  return [
    `Oi, ${terceiroNome}! Tudo bem?`,
    'Segue o que ficou em aberto:',
    '',
    ...emAberto.map(linhaDoItem),
    '',
    `*Total: ${formatarBRL(total)}*`,
    '',
    'Obrigado!',
  ].join('\n');
}
```

Os caracteres são exatamente `•` (U+2022), `·` (U+00B7) e `—` (U+2014), como no teste. Não
reordene os itens: a ordem é a da lista do A receber, que a consulta já entrega por data da
compra.

- [ ] **Passo 4: Rodar e ver passar**

Run: `npx vitest run src/domain/cobranca.test.ts`
Expected: PASS, 8 testes.

- [ ] **Passo 5: O contrato em `docs/api/dominio.md`**

Logo depois da seção `## a-receber.ts` inteira (antes do `## ` seguinte), acrescente:

```markdown
## cobranca.ts

A mensagem de cobrança de um terceiro, para colar no WhatsApp, montada com os itens do grupo
dele na seção *A receber de terceiros*. É pura porque soma dinheiro e porque o formato é regra: o
texto exato está no [design](../specs/2026-12-16-mensagem-de-cobranca-design.md), seção 2.

### `ItemDaCobranca`

Tipo: `ItemDaCobranca`. O mínimo de um item: `dataCompra` (`AAAA-MM-DD`), `descricao`,
`valorCentavos` (o que cai neste mês; numa compra dividida, a fatia da parte), `numero` e
`numeroParcelas`, `parcelaValorCentavos` (a parcela inteira da compra), `parteId` (`null` sem
divisão) e `recebido`. É estrutural: a `LinhaAReceber` do servidor cabe nele sem conversão, e o
domínio não importa nada do servidor.

### `montarCobranca(terceiroNome, itens): string | null`

O texto da mensagem, ou `null` quando nenhum item está em aberto.

- **Regra:** só os itens com `recebido` falso, na ordem em que chegaram (a da lista, por data da
  compra). Cada um vira `• DD/MM · descrição (complemento) — R$ X`; o complemento junta
  `parcela N/T` (só com mais de uma parcela) e `sua parte de R$ Y` (só em parte, com Y a parcela
  inteira), e some quando não há nenhum dos dois. O total é a soma dos em aberto, entre
  asteriscos para o negrito do WhatsApp, e aparece mesmo com um item só. Fecha com *Obrigado!*.
- **Por quê:** a data é a da compra, e não o mês da competência, porque no cartão a competência é
  o mês da fatura e confundiria quem lembra da compra noutro mês. Um total só, sem separar quem
  pagou: o casal acerta entre si. A descrição vai como foi digitada, sem escapar asterisco. Ver
  [a decisão](../decisoes.md#a-cobrança-é-copiada-com-um-total-só-e-a-data-de-cada-compra).
```

O link para `decisoes.md` aponta para a entrada que a Tarefa 3 cria; até lá ele não resolve, e
isso é esperado.

- [ ] **Passo 6: Tipos, lint e suíte**

Run: `npx tsc --noEmit` — Expected: sem erro.
Run: `npm run lint` — Expected: sem erro.
Run: `npm test` — Expected: `Tests  332 passed | 126 skipped (458)`. Se o `docs-api.test.ts`
falhar citando `cobranca.ts`, a entrada do Passo 5 está faltando ou sem crases.

- [ ] **Passo 7: Commit**

```bash
git add src/domain/cobranca.ts src/domain/cobranca.test.ts docs/api/dominio.md
git commit -m "Monta a mensagem de cobranca de um terceiro

O formato e regra decidida com o usuario: so o em aberto, a data de
cada compra e um total so. Puro, para o texto exato ficar coberto por
teste.

Co-Authored-By: <o modelo que escreveu o commit> <noreply@anthropic.com>"
```

---

### Tarefa 2: O botão no A receber

**Arquivos:**
- Modificar: `src/server/repositorios/resumo.ts`
- Modificar: `src/components/resumo/secao-a-receber.tsx`
- Modificar: `docs/api/servidor.md`, `docs/api/componentes.md`

**Interfaces:**
- Consome: `montarCobranca(terceiroNome: string, itens: readonly ItemDaCobranca[]): string | null`
  de `@/domain/cobranca` (Tarefa 1). `ItemDaCobranca` exige `dataCompra: string`, que
  `LinhaAReceber` ainda não tem: esta tarefa o acrescenta.
- Produz: `LinhaAReceber.dataCompra: string`.

Esta tarefa não tem teste automatizado novo: a regra do texto está testada na Tarefa 1, a
leitura só acrescenta um campo ao `select`, e o botão é tela, conferida pelo usuário no Passo 19.

- [ ] **Passo 1: A data da compra na leitura**

Em `src/server/repositorios/resumo.ts`:

1. No tipo `LinhaAReceber`, logo depois de `descricao: string;`:

```ts
  descricao: string;
  dataCompra: string;
```

2. Em `carregarReembolsosDaCompetencia`, no `select` de `lancamento`, logo depois de
`descricao: true,`:

```ts
          descricao: true,
          dataCompra: true,
```

3. No objeto `base` do `flatMap`, logo depois de `descricao: l.descricao,`:

```ts
      descricao: l.descricao,
      dataCompra: l.dataCompra,
```

`dataCompra` já é `String` no schema (`AAAA-MM-DD`, ver *Datas são `String`* em
`docs/decisoes.md`); não converta para `Date`.

Run: `npx tsc --noEmit` — Expected: sem erro.

- [ ] **Passo 2: O botão no cabeçalho do grupo**

Em `src/components/resumo/secao-a-receber.tsx`:

1. Imports novos, junto dos que existem:

```ts
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { montarCobranca } from '@/domain/cobranca';
```

2. Logo antes de `function GrupoAReceber`, a função que copia:

```tsx
async function copiarCobranca(texto: string, terceiroNome: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(texto);
    toast.success(`Cobrança de ${terceiroNome} copiada.`);
  } catch {
    toast.error('Não foi possível copiar.');
  }
}
```

Fora de contexto seguro, `navigator.clipboard` não existe e a chamada lança dentro do `try`; o
`catch` cobre isso e a recusa de permissão.

3. `GrupoAReceber` inteiro passa a ser:

```tsx
function GrupoAReceber({ grupo, sincronia }: { grupo: GrupoDoTerceiro<LinhaAReceber>; sincronia: Sincronia }) {
  const idTitulo = `a-receber-de-${grupo.terceiroId ?? 'sem-terceiro'}`;
  const terceiroNome = grupo.terceiroNome;
  const cobranca = terceiroNome === null ? null : montarCobranca(terceiroNome, grupo.linhas);

  return (
    <section aria-labelledby={idTitulo}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-borda-suave pb-1.5">
        <h3 id={idTitulo} className="text-sm font-medium text-tinta">
          {terceiroNome ?? 'Sem terceiro'}
        </h3>
        <div className="flex items-center gap-3">
          <p className="text-xs text-tinta-fraca">
            <ValorEmAberto aberto={grupo.abertoCentavos} total={grupo.totalCentavos} />
          </p>
          {cobranca !== null && terceiroNome !== null && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => copiarCobranca(cobranca, terceiroNome)}
              aria-label={`Copiar cobrança de ${terceiroNome}`}
            >
              <Copy aria-hidden="true" />
              Copiar cobrança
            </Button>
          )}
        </div>
      </div>

      <ul className="divide-y divide-borda-suave">
        {grupo.linhas.map((linha) => (
          <ItemAReceber key={chaveDoItem(linha)} linha={linha} sincronia={sincronia} />
        ))}
      </ul>
    </section>
  );
}
```

O que segura o comportamento da spec, e não deve ser "simplificado":
- **O botão só existe com `cobranca !== null`**: `montarCobranca` devolve `null` quando nada
  está em aberto, e assim o botão some quando tudo do terceiro foi recebido.
- **O grupo *Sem terceiro* não tem botão** (`terceiroNome === null`): não há nome para a
  saudação.
- **A mensagem vem de `grupo.linhas`**, como vieram do servidor, e não do estado otimista de cada
  `ItemAReceber`. Ligar *Recebido* e copiar no mesmo instante pode levar o estado de um momento
  antes; a spec aceita isso. Não suba o estado dos itens para o grupo.
- **O cabeçalho passou de `items-baseline` para `items-center`**, para o botão alinhar com o
  texto; o resto da classe fica igual.

- [ ] **Passo 3: Tipos, lint e suíte**

Run: `npx tsc --noEmit` — Expected: sem erro.
Run: `npm run lint` — Expected: sem erro.
Run: `npm test` — Expected: `Tests  332 passed | 126 skipped (458)`.

- [ ] **Passo 4: O contrato em `docs/api/servidor.md` e `docs/api/componentes.md`**

Leia as seções antes de editar e siga o tom delas.

- Em `docs/api/servidor.md`, na entrada `### LinhaAReceber`, um item novo logo depois do de
  `valorCentavos`:

```markdown
- `dataCompra` é a data da compra (`AAAA-MM-DD`), a do lançamento, igual em todas as parcelas: é
  o que a mensagem de cobrança mostra em cada item.
```

- Em `docs/api/componentes.md`, na seção `## resumo/secao-a-receber.tsx`, um item novo no fim da
  lista:

```markdown
- **Copiar cobrança.** No cabeçalho de cada grupo com terceiro e com algo em aberto, um botão
  monta o texto por `montarCobranca` ([`cobranca.ts`](dominio.md#cobrancats)) e o grava na área
  de transferência (`navigator.clipboard.writeText`), com o aviso *Cobrança de ‹nome› copiada.*;
  se o navegador recusar, *Não foi possível copiar.* O grupo *Sem terceiro* não tem botão: não há
  nome para a saudação. A mensagem usa as linhas como vieram do servidor, e não o estado otimista
  dos interruptores: ligar *Recebido* e copiar no mesmo instante pode levar o estado de um
  momento antes, e isso foi aceito.
```

- [ ] **Passo 5: Commit**

```bash
git add src/server/repositorios/resumo.ts src/components/resumo/secao-a-receber.tsx docs/api/servidor.md docs/api/componentes.md
git commit -m "Copia a cobranca de cada terceiro no A receber

Para cobrar um terceiro era preciso escrever a mensagem olhando a
lista. O botao copia o texto pronto, com a data de cada compra, que a
leitura passa a trazer.

Co-Authored-By: <o modelo que escreveu o commit> <noreply@anthropic.com>"
```

---

### Tarefa 3: Documentação

**Arquivos:**
- Modificar: `docs/regras-de-negocio.md`, `docs/decisoes.md`, `docs/arquitetura.md`,
  `docs/verificacao-visual.md`, `docs/estado.md`, `CLAUDE.md`, `README.md`
- Entram no commit também: `docs/specs/2026-12-16-mensagem-de-cobranca-design.md` e este plano,
  `docs/plans/mensagem-de-cobranca.md`

Leia cada arquivo antes de editar e siga o tom e o formato dele. Nada de dado financeiro real:
os valores de exemplo são inventados. `docs/api/` não muda nesta tarefa.

- [ ] **Passo 1: Regras de negócio**

Em `docs/regras-de-negocio.md`, seção **6. Reembolso de terceiro**, subseção **A seção *A
receber de terceiros***: logo antes do parágrafo que começa com *Marcar passa pelo **lock
otimista***, acrescente:

````markdown
**Copiar cobrança.** No cabeçalho de cada terceiro com algo em aberto, um botão copia uma
mensagem pronta para colar no WhatsApp:

```
Oi, Fulana! Tudo bem?
Segue o que ficou em aberto:

• 20/11 · Cinema (parcela 2/3) — R$ 70,00
• 03/12 · Presente de aniversário — R$ 150,00
• 13/12 · Jantar (sua parte de R$ 300,00) — R$ 100,00

*Total: R$ 320,00*

Obrigado!
```

- Só os itens ainda em aberto, na ordem da lista; o total é o em aberto do grupo, entre
  asteriscos, que o WhatsApp mostra em negrito.
- Cada item tem a **data da compra**, e a mensagem não diz o mês: no cartão, o mês da competência
  é o da fatura, e confundiria quem lembra da compra noutro mês.
- `(parcela 2/3)` só em parcelado; `(sua parte de R$ X)` só em compra dividida, com X a parcela
  inteira da compra.
- **Um total só**, mesmo quando a Nardy pagou uns itens e o Nick outros: o casal acerta entre si.
- O grupo *Sem terceiro* não tem botão. Copiar não grava nada e não marca nada como cobrado.
````

- [ ] **Passo 2: Decisões**

Em `docs/decisoes.md`, logo depois da entrada **O total de cada terceiro é do mês, no Resumo**,
uma entrada nova:

```markdown
## A cobrança é copiada, com um total só e a data de cada compra

**Onde:** `montarCobranca` em `src/domain/cobranca.ts`, e o botão *Copiar cobrança* de
`secao-a-receber.tsx`.

**Decisão do usuário, 2026-12-16.** Cada terceiro do *A receber* ganhou um botão que copia uma
mensagem pronta para o WhatsApp. O formato foi desenhado com o usuário a partir de um rascunho:

- **A data da compra em cada item, e o cabeçalho sem mês.** No cartão, a competência é o mês da
  fatura: "dezembro" confundiria quem lembra da compra de 20 de novembro.
- **Um total só**, sem separar o que a Nardy e o Nick pagaram. As alternativas eram o total
  separado por quem pagou, ou um botão por pessoa; o casal preferiu acertar entre si.
- **Sem chave Pix**: o fim é só *Obrigado!*. A chave teria de morar no banco, por pessoa, porque
  o repositório é público.

**Alternativa descartada:** abrir o WhatsApp com o texto já escrito, pelo link `wa.me`. O pedido
era copiar, e o link depende do WhatsApp instalado ou logado no navegador.
```

O título tem de ser exatamente esse: a entrada de `docs/api/dominio.md` aponta para a âncora
`#a-cobrança-é-copiada-com-um-total-só-e-a-data-de-cada-compra`.

- [ ] **Passo 3: Arquitetura**

Em `docs/arquitetura.md`:
- Na tabela do domínio, logo depois da linha de `a-receber.ts`, a linha nova:
  `| `cobranca.ts` | A mensagem de cobrança de um terceiro, pronta para colar no WhatsApp: só o em aberto, a data de cada compra, um total só | [dominio.md#cobrancats](api/dominio.md#cobrancats) |`
- Na tabela de `resumo/`, a linha de `secao-a-receber.tsx` acrescenta ao fim do papel: *, e o
  botão* Copiar cobrança *no cabeçalho de cada terceiro com algo em aberto* (com o *Copiar
  cobrança* em itálico, como os outros nomes de controle da tabela).

- [ ] **Passo 4: Roteiro visual**

Em `docs/verificacao-visual.md`, um passo novo depois do Passo 18, no formato dos outros:

```markdown
## Passo 19 — Mensagem de cobrança

Feito **em produção (Vercel), depois do push que sobe os blocos A, B e C juntos**, num mês que
tenha reembolso de terceiro. Nada aqui grava no banco: só se olha e se copia.

- [ ] No **Resumo**, na seção *A receber de terceiros*, cada terceiro com algo em aberto mostra
      o botão **Copiar cobrança** ao lado do valor em aberto. O grupo *Sem terceiro*, se
      aparecer, não tem o botão.
- [ ] Clique em **Copiar cobrança** de um terceiro: aparece o aviso *Cobrança de ‹nome›
      copiada.*
- [ ] Cole numa conversa do WhatsApp consigo mesmo (sem enviar a ninguém). A mensagem começa com
      *Oi, ‹nome›! Tudo bem?*, lista cada item com a data da compra (`DD/MM`), e o total aparece
      em **negrito**. Termina com *Obrigado!*.
- [ ] Um item parcelado mostra *(parcela N/T)*; uma parte de compra dividida mostra *(sua parte
      de R$ X)*, com X igual ao *parte de R$ X* da lista.
- [ ] O total da mensagem é igual ao *em aberto* do cabeçalho do terceiro. Se o terceiro tiver
      algum item já marcado como *Recebido*, esse item não está na mensagem.
- [ ] Num terceiro com tudo recebido, se houver, o botão não aparece.
```

- [ ] **Passo 5: Estado, CLAUDE.md e README**

Para as contagens, rode `npm test` e `npm run test:banco` e copie os totais da linha `Tests` de
cada um (esperado: `332 passed | 126 skipped (458)` e `458 passed (458)`). Se `test:banco`
recusar com "Banco tem N lançamento(s)", pare e avise: não limpe a branch por conta própria. Se
falhar por outro motivo (rede, credencial), registre só as contagens que de fato viu.

- `docs/estado.md`:
  - No topo de *Onde estamos*, **antes** do parágrafo do bloco A, um parágrafo novo: em
    2026-12-16 o bloco B da segunda lista (mensagem de cobrança por terceiro) ficou pronto na
    branch `mensagem-de-cobranca`, sem merge, sem migration e sem push, com o link para a spec e
    para o Passo 19 do roteiro; cada terceiro do *A receber* ganhou o botão *Copiar cobrança*. O
    próximo é o bloco C (pago em lançamento de conta Externa, que hoje não existe); depois, o
    export do Despesas em PDF e Excel. Os blocos A, B e C sobem juntos, num push só, depois do C.
  - No parágrafo do bloco A, tire a frase que começa com *Os próximos são o bloco B* (e vai até
    *A ordem está na seção 1 da spec.*): a fila passa a morar no parágrafo do bloco B.
  - Em *O que já funciona*, a contagem do `npm test` (a saída literal) e a da suíte de banco.
- `CLAUDE.md`: a linha da spec nova na tabela de documentos, logo depois da do bloco A, no
  formato das outras (*Design do bloco B da segunda lista: a mensagem de cobrança por terceiro,
  copiada para o WhatsApp*), e as contagens de testes na seção *Convenções*.
- `README.md`: as contagens de testes; e, na linha da tabela de `docs/specs/`, a lista passa a
  terminar em *…, a compra dividida, as recorrentes por pessoa com o desmarcar por seção, e a
  mensagem de cobrança*.

- [ ] **Passo 6: Commit**

```bash
git add docs CLAUDE.md README.md
git commit -m "Registra a mensagem de cobranca por terceiro

O formato da mensagem foi decidido com o usuario item por item, e o
registro guarda o porque de cada escolha para ninguem desfaze-la
achando que corrige.

Co-Authored-By: <o modelo que escreveu o commit> <noreply@anthropic.com>"
```

Confira com `git status` que a pasta `linkedin/`, se existir, ficou de fora.

---

## Fechamento

Depois das três tarefas: revisão final da branch inteira, `npx tsc --noEmit`, `npm run lint`,
`npm test`, `npm run test:banco` e `npm run build`. **Não há migration.** Merge na `main` só com
a palavra do usuário, e **sem push**: os blocos A, B e C sobem juntos depois do C. No merge, o
parágrafo do `estado.md` que diz "sem merge" passa a dizer que o bloco B entrou na `main`, ainda
sem push. A conferência na tela é do usuário, pelo Passo 19 do roteiro, depois do push.
