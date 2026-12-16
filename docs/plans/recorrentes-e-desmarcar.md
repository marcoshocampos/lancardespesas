# Recorrentes por pessoa e desmarcar por seção — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development
> (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os
> passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** a tela de Recorrentes passa a separar as recorrentes em seções Nardy, Nick e
Conjunto, com o total por mês das ativas no cabeçalho; e cada seção do Despesas ganha um botão
*Desmarcar (N)* que limpa de uma vez as marcas de conferido das linhas que ela mostra.

**Arquitetura:** nada muda no banco, nas actions nem no servidor. As seções de Recorrentes usam o
`agrupar` do domínio duas vezes — com todas, para a lista, e só com as ativas, para o cabeçalho —
com as mesmas chaves das seções do Despesas. O desmarcar é uma função pura nova em
`conferidos.ts`, exposta pelo hook `useConferidos`; a seção do Despesas calcula as chaves das
linhas que mostra e desenha o botão. O cabeçalho da seção deixa de ser um botão só: o clique de
minimizar passa para o contêiner, e o *Desmarcar* é um segundo botão que não propaga o clique.

**Stack:** Next.js 16 App Router, React 19, TypeScript estrito (`exactOptionalPropertyTypes`,
`noUncheckedIndexedAccess`), Vitest, Tailwind 4, shadcn/ui, lucide-react.

**Desenho:** [`docs/specs/2026-12-16-recorrentes-por-pessoa-e-desmarcar-design.md`](../specs/2026-12-16-recorrentes-por-pessoa-e-desmarcar-design.md).
Leia antes de começar: este plano diz **como**, o desenho diz **o quê** e **por quê**. Leia
também as armadilhas de [`docs/arquitetura.md`](../arquitetura.md), em especial a 22 e a 26, e a
seção *Comentários* do [`CLAUDE.md`](../../CLAUDE.md).

## Restrições globais

- Dinheiro é `number` inteiro em centavos. Nenhum `float`, nunca.
- `src/domain/` é puro: nada de Prisma, `fetch`, `Date.now()`, `new Date()` ou `window` ali. Este
  plano **não mexe** em `src/domain/`: usa o `agrupar` como ele está.
- Identificadores de domínio em português sem acento; termos técnicos em inglês. **Textos de
  tela com acento**, comentários de código sem acento.
- **Comentários:** só o aviso que evita bug não óbvio, em `//` (ou `{/* */}` em JSX) de até duas
  linhas, sem JSDoc descritivo e sem histórico. O contrato e o porquê de cada export vão para
  `docs/api/`. Toda tarefa que cria ou muda export escreve a entrada dele na mesma tarefa.
- `exactOptionalPropertyTypes` está ligado: prop opcional que pode receber `undefined` se
  declara `campo?: T | undefined`.
- **Este trabalho não tem migration.** Nunca rode `prisma migrate dev` nem `prisma migrate
  deploy`: a `DATABASE_URL` do `.env` é a de **produção**. **Não rode `npm run dev`**: ele
  também aponta para produção.
- Testes de banco **só** por `npm run test:banco`. **Nunca** ligue `TESTE_DESTRUTIVO=1` à mão. Se
  ele recusar com "Banco tem N lançamento(s)", pare e avise: não limpe a branch por conta própria.
- Antes deste plano, `npm test` dá **320 passed | 126 skipped (446)**. A Tarefa 1 acrescenta 4;
  as outras, nenhum.
- **Nenhum nome real de pessoa** em código, teste, comentário ou documento: o repositório é
  público. Nos exemplos, use os nomes que já estão nos documentos (Nardy, Nick) e os inventados
  (Fulana, Beltrana).
- Commits em português, no imperativo, explicando o porquê, terminando com
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Na branch `recorrentes-e-desmarcar`
  os commits por tarefa estão liberados; **merge na `main` e push só com a palavra do usuário**.
  Não commite a pasta `linkedin/` (não é deste trabalho).
- `git` só pela ferramenta Bash (não está no PATH do PowerShell nesta máquina).
- Verificação de tipos: `npx tsc --noEmit`. O Vitest não confere tipo nenhum. Lint:
  `npm run lint` — o `eslint-plugin-react-hooks` 7 recusa `setState` dentro de `useEffect` e
  leitura de `ref.current` durante o render.
- O Despesas e as Recorrentes exigem login com Google, que os agentes não fazem: a conferência na
  tela é do usuário, pelo Passo 18 do roteiro. Não tente abrir a tela logada.
- **Nenhuma cor literal em `src/`.** As cores da faixa vêm do dado (`Membro.cor`), por `style`.

## Antes da Tarefa 1

A spec e este plano estão na `main` sem commit, por escolha do usuário. Crie a branch a partir
da `main`; os dois arquivos vão junto e entram no commit da Tarefa 3.

```bash
git switch main
git switch -c recorrentes-e-desmarcar
```

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `src/components/despesas/conferidos.ts` (+ `.test.ts`) | modificar | `desmarcarConferidos`, puro, e o `desmarcar` do `useConferidos` |
| `src/components/despesas/secao-pessoa.tsx` | modificar | O cabeçalho com dois botões: minimizar e *Desmarcar (N)*; passa a importar `FaixaCor` |
| `src/components/despesas/grade-lancamentos.tsx` | modificar | Repassa o `desmarcar` às seções |
| `src/components/ui/faixa-cor.tsx` | criar | A faixa de cor do cabeçalho de seção, que hoje mora dentro de `secao-pessoa.tsx` e passa a servir também às Recorrentes |
| `src/components/recorrentes/lista-recorrentes.tsx` | modificar | As seções por pessoa, com contagem e total das ativas |
| `docs/api/componentes.md` | modificar | Contrato de `conferidos.ts`, `secao-pessoa.tsx`, `grade-lancamentos.tsx` e `lista-recorrentes.tsx` |
| `docs/…`, `CLAUDE.md`, `README.md` | modificar | Regras, decisões, arquitetura, roteiro, estado, contagens |

---

### Tarefa 1: Desmarcar por seção no Despesas

**Arquivos:**
- Modificar: `src/components/despesas/conferidos.ts`
- Teste: `src/components/despesas/conferidos.test.ts`
- Modificar: `src/components/despesas/secao-pessoa.tsx`
- Modificar: `src/components/despesas/grade-lancamentos.tsx`
- Modificar: `docs/api/componentes.md`

**Interfaces:**
- Produz: `desmarcarConferidos(conferidos: ReadonlySet<string>, chaves: readonly string[]): ReadonlySet<string>`
  em `conferidos.ts`; `useConferidos(competencia)` passa a devolver
  `{ conferidos, alternar, desmarcar }`, com `desmarcar: (chaves: readonly string[]) => void`;
  `SecaoPessoa` ganha a prop obrigatória `onDesmarcar: (chaves: readonly string[]) => void`.

- [ ] **Passo 1: Escrever os testes que falham**

Em `src/components/despesas/conferidos.test.ts`, acrescente `desmarcarConferidos` ao import e um
`describe` novo depois do de `alternarConferido`:

```ts
import { describe, expect, it } from 'vitest';
import {
  alternarConferido,
  chaveDoArmazenamento,
  chaveDoConferido,
  desmarcarConferidos,
  lerConferidos,
  serializarConferidos,
} from './conferidos';
```

```ts
describe('desmarcarConferidos', () => {
  it('tira so as chaves pedidas e mantem as outras', () => {
    const resultado = desmarcarConferidos(new Set(['a:1', 'b:2', 'c:3']), ['a:1', 'c:3']);
    expect([...resultado]).toEqual(['b:2']);
  });

  it('ignora chave pedida que nao estava marcada', () => {
    expect([...desmarcarConferidos(new Set(['a:1']), ['z:9'])]).toEqual(['a:1']);
  });

  it('com lista vazia, devolve as mesmas marcas', () => {
    expect([...desmarcarConferidos(new Set(['a:1', 'b:2']), [])]).toEqual(['a:1', 'b:2']);
  });

  it('nao muda a lista recebida', () => {
    const original = new Set(['a:1', 'b:2']);
    desmarcarConferidos(original, ['a:1']);
    expect([...original]).toEqual(['a:1', 'b:2']);
  });
});
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx vitest run src/components/despesas/conferidos.test.ts`
Expected: FAIL nos quatro testes novos, com `desmarcarConferidos is not a function` (o export
ainda não existe). Os testes antigos continuam passando.

- [ ] **Passo 3: Implementar a função e o `desmarcar` do hook**

Em `src/components/despesas/conferidos.ts`, logo depois de `alternarConferido`:

```ts
export function desmarcarConferidos(conferidos: ReadonlySet<string>, chaves: readonly string[]): ReadonlySet<string> {
  const novo = new Set(conferidos);
  for (const chave of chaves) novo.delete(chave);
  return novo;
}
```

E o `useConferidos` inteiro passa a ser:

```ts
export function useConferidos(competencia: string): {
  conferidos: ReadonlySet<string>;
  alternar: (chave: string) => void;
  desmarcar: (chaves: readonly string[]) => void;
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
  const desmarcar = useCallback(
    (marcas: readonly string[]) =>
      gravar(chave, serializarConferidos(desmarcarConferidos(lerConferidos(lerGravado(chave)), marcas))),
    [chave],
  );
  return { conferidos, alternar, desmarcar };
}
```

O `desmarcar` lê o gravado na hora, e não o `conferidos` do render, pelo mesmo motivo do
`alternar`: uma marca feita em outra aba entre o render e o clique não pode ser apagada sem
querer.

- [ ] **Passo 4: Rodar e ver passar**

Run: `npx vitest run src/components/despesas/conferidos.test.ts`
Expected: PASS em todos.

- [ ] **Passo 5: O cabeçalho da seção com o *Desmarcar***

Em `src/components/despesas/secao-pessoa.tsx`:

1. No tipo `Props`, logo depois de `onAlternarConferido`:

```ts
  onAlternarConferido: (chave: string) => void;
  onDesmarcar: (chaves: readonly string[]) => void;
```

2. Em `SecaoPessoa`, receba `onDesmarcar` na desestruturação (depois de `onAlternarConferido`) e
calcule as marcadas logo abaixo de `const vazia = ...`:

```tsx
  const vazia = grupo.quantidade === 0;
  const marcadas = grupo.itens
    .map((item) => chaveDoConferido(item.linha.lancamentoId, item.linha.numero, item.linha.parte))
    .filter((chave) => conferidos.has(chave));
```

`grupo.itens` já são só as linhas que a seção mostra: a grade chega filtrada pela conta do chip
(`carregarLinhasDaGrade(competencia, conta)`), então desmarcar com o C6 selecionado não toca nas
marcas da Externa. Não filtre de novo por conta aqui.

3. Troque a linha do cabeçalho (o `<tr className="bg-superficie-alta">` inteiro) por:

```tsx
      <tr className="bg-superficie-alta">
        <th scope="rowgroup" colSpan={colSpan} className="p-0 text-left align-middle font-normal">
          {/* O clique de minimizar mora no div, e o Enter no botao sobe ate ele: botao dentro de botao nao vale. */}
          <div
            onClick={onAlternarMinimizada}
            className="flex w-full cursor-pointer items-center gap-3 px-3 py-2 hover:bg-realce"
          >
            <button
              type="button"
              aria-expanded={!minimizada}
              className="flex cursor-pointer items-center gap-3 rounded-campo text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento"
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
            </button>
            {marcadas.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="-my-0.5"
                onClick={(evento) => {
                  evento.stopPropagation();
                  onDesmarcar(marcadas);
                }}
                aria-label={`Desmarcar ${marcadas.length} ${marcadas.length === 1 ? 'conferido' : 'conferidos'} de ${titulo}`}
              >
                Desmarcar ({marcadas.length})
              </Button>
            )}
            <span
              className={`ml-auto text-sm font-semibold tabular-nums ${vazia ? 'text-tinta-apagada' : 'text-tinta'}`}
            >
              {formatarBRL(grupo.subtotalCentavos)}
            </span>
          </div>
        </th>
      </tr>
```

Por que assim, e o que **não** mudar:
- **O botão de minimizar não tem `onClick`.** O Enter e o Espaço nele disparam um clique que
  sobe até o `div`, que minimiza. Pôr `onClick` nele também faria o clique do mouse minimizar e
  abrir de novo no mesmo gesto (duas chamadas).
- **O `stopPropagation` do *Desmarcar* é obrigatório**: sem ele, desmarcar também minimizaria a
  seção.
- **`size="xs"` com `-my-0.5`**: o botão tem 24px, e o cabeçalho, 20px de conteúdo. A margem
  negativa impede que a linha cresça quando o botão aparece. `outline`, e não `ghost`, porque o
  `hover:bg-realce` do `ghost` some contra o `hover:bg-realce` do próprio cabeçalho.
- **O subtotal fica fora dos dois botões, com `ml-auto`**: continua encostado à direita, e
  clicar nele minimiza, pelo `div`.

`Button` já é importado no arquivo (`@/components/ui/button`); `FaixaCor` continua a função
local deste arquivo até a Tarefa 2.

- [ ] **Passo 6: A grade repassa o `desmarcar`**

Em `src/components/despesas/grade-lancamentos.tsx`, troque

```ts
  const { conferidos, alternar: alternarConferido } = useConferidos(competencia);
```

por

```ts
  const { conferidos, alternar: alternarConferido, desmarcar: desmarcarSecao } = useConferidos(competencia);
```

e, no `<SecaoPessoa ...>`, logo depois de `onAlternarConferido={alternarConferido}`:

```tsx
                onDesmarcar={desmarcarSecao}
```

O apelido é `desmarcarSecao`, e não `desmarcarConferidos`, para não se confundir com a função
pura de mesmo nome em `conferidos.ts`.

- [ ] **Passo 7: Tipos, lint e suíte**

Run: `npx tsc --noEmit` — Expected: sem erro.
Run: `npm run lint` — Expected: sem erro.
Run: `npm test` — Expected: `Tests  324 passed | 126 skipped (450)`.

- [ ] **Passo 8: O contrato em `docs/api/componentes.md`**

Leia as seções antes de editar e siga o tom delas.

- Em `## despesas/conferidos.ts`, depois da entrada de `alternarConferido`:

```markdown
### `desmarcarConferidos(conferidos, chaves): ReadonlySet<string>`

Tira de uma vez as marcas das chaves dadas, sem mudar a lista recebida. Chave que não estava
marcada é ignorada. É o *Desmarcar (N)* do cabeçalho de cada seção, que passa as chaves das
linhas que a seção mostra.
```

- Na entrada `### useConferidos(competencia): { conferidos, alternar }`, o título passa a ser
  `### useConferidos(competencia): { conferidos, alternar, desmarcar }`, e acrescente ao fim do
  primeiro parágrafo: *`alternar` e `desmarcar` leem o que está gravado na hora do clique, e não
  o `conferidos` do render: uma marca feita em outra aba nesse meio-tempo não se perde.*
- Em `## despesas/secao-pessoa.tsx`: na lista de props, acrescente `onDesmarcar` depois de
  `onAlternarConferido`. Troque o item **O cabeçalho inteiro é o botão** por:

```markdown
- **Clicar em qualquer ponto do cabeçalho minimiza**, e não só na seta, que é pequena. O clique
  mora no contêiner; o botão de minimizar, com `aria-expanded`, não tem tratador próprio, e o
  Enter e o Espaço nele sobem até o contêiner. É assim porque o cabeçalho tem um segundo botão,
  o *Desmarcar*, e botão dentro de botão não é HTML válido. Minimizada, o cabeçalho fica e as
  linhas somem.
- **Desmarcar (N).** Aparece quando N linhas da seção estão marcadas, e passa as chaves delas a
  `onDesmarcar`. São só as linhas que a seção mostra: com filtro de conta, as marcas de outra
  conta ficam. Funciona com a seção minimizada, interrompe a propagação do clique (senão também
  minimizaria) e não pede confirmação, por decisão do usuário.
```

- Em `## despesas/grade-lancamentos.tsx`, o item **Marca de conferido** passa a dizer: *Lida por
  `useConferidos` ([abaixo](#despesasconferidosts)) e repassada às seções, com o `alternar` de
  cada linha e o `desmarcar` do cabeçalho. É só visual.*

- [ ] **Passo 9: Commit**

```bash
git add src/components/despesas docs/api/componentes.md
git commit -m "Desmarca de uma vez as marcas de conferido de uma secao

Conferido o extrato, as dezenas de linhas marcadas do mes eram
desmarcadas uma a uma. O botao desmarca so as linhas que a secao
mostra, entao respeita o filtro de conta.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 2: Recorrentes separadas por pessoa

**Arquivos:**
- Criar: `src/components/ui/faixa-cor.tsx`
- Modificar: `src/components/despesas/secao-pessoa.tsx` (só o `FaixaCor`)
- Modificar: `src/components/recorrentes/lista-recorrentes.tsx`
- Modificar: `docs/api/componentes.md`

**Interfaces:**
- Consome: `agrupar` e `Grupo` de `src/domain/agrupamento.ts` (sem mudança);
  `CHAVE_CONJUNTO` de `src/components/despesas/secoes-minimizadas.ts`.
- Produz: `FaixaCor({ cores }: { cores: readonly string[] })` em `src/components/ui/faixa-cor.tsx`;
  a prop `membros` de `ListaRecorrentes` passa a ser `{ id: string; nome: string; cor: string }[]`.

Esta tarefa não tem teste automatizado novo: o agrupamento é o `agrupar`, já coberto por
`agrupamento.test.ts`, e o resto é tela, conferida pelo usuário no Passo 18.

- [ ] **Passo 1: Tirar a `FaixaCor` de dentro da seção do Despesas**

Crie `src/components/ui/faixa-cor.tsx`, sem `'use client'` (não tem estado nem efeito):

```tsx
export function FaixaCor({ cores }: { cores: readonly string[] }) {
  return (
    <span aria-hidden="true" className="flex h-5 w-1.5 shrink-0 overflow-hidden rounded-full">
      {cores.map((cor, indice) => (
        <span key={indice} className="flex-1" style={{ backgroundColor: cor }} />
      ))}
    </span>
  );
}
```

Em `src/components/despesas/secao-pessoa.tsx`, apague a função local `FaixaCor` e importe:

```ts
import { FaixaCor } from '@/components/ui/faixa-cor';
```

Run: `npx tsc --noEmit` — Expected: sem erro.

- [ ] **Passo 2: As seções em `lista-recorrentes.tsx`**

Em `src/components/recorrentes/lista-recorrentes.tsx`:

1. Imports novos, junto dos que existem:

```ts
import { CHAVE_CONJUNTO } from '@/components/despesas/secoes-minimizadas';
import { FaixaCor } from '@/components/ui/faixa-cor';
import { agrupar, type Grupo } from '@/domain/agrupamento';
```

2. Os tipos: logo depois de `type Opcao = { id: string; nome: string };`, acrescente
`type Membro = { id: string; nome: string; cor: string };`, e em `Props` troque
`membros: Opcao[];` por `membros: Membro[];`. O `FormularioRecorrente` continua igual: ele recebe
`Omit<Props, 'recorrentes'>` e só lê `id` e `nome` dos membros.

3. Logo antes de `export function ListaRecorrentes`, acrescente:

```tsx
type Secao = { chave: string; titulo: string; cores: string[] };

type ItemDaSecao = { chave: string; valorCentavos: number; recorrente: Recorrente };

function chaveDaRecorrente(recorrente: Recorrente): string {
  return recorrente.escopo === 'CONJUNTO' ? CHAVE_CONJUNTO : (recorrente.membroId ?? CHAVE_CONJUNTO);
}

function paraAgrupar(recorrentes: readonly Recorrente[]): ItemDaSecao[] {
  return recorrentes.map((recorrente) => ({
    chave: chaveDaRecorrente(recorrente),
    valorCentavos: recorrente.valorCentavos,
    recorrente,
  }));
}

function rotuloAtivas(quantidade: number): string {
  return `${quantidade} ${quantidade === 1 ? 'ativa' : 'ativas'}`;
}

type SecaoRecorrentesProps = {
  secao: Secao;
  todas: Grupo<ItemDaSecao>;
  ativas: Grupo<ItemDaSecao>;
  aberto: string | null;
  onAbrir: (id: string) => void;
  onFechar: () => void;
  comuns: Omit<Props, 'recorrentes'>;
};

function SecaoRecorrentes({ secao, todas, ativas, aberto, onAbrir, onFechar, comuns }: SecaoRecorrentesProps) {
  const idTitulo = `recorrentes-de-${secao.chave}`;
  const vazia = ativas.quantidade === 0;

  return (
    <section aria-labelledby={idTitulo}>
      <div className="flex items-center gap-3 bg-superficie-alta px-5 py-2">
        <FaixaCor cores={secao.cores} />
        <h2 id={idTitulo} className="text-sm font-semibold text-tinta">
          {secao.titulo}
        </h2>
        <span className={`text-xs ${vazia ? 'text-tinta-apagada' : 'text-tinta-fraca'}`}>
          {rotuloAtivas(ativas.quantidade)}
        </span>
        <span
          className={`ml-auto text-sm font-semibold tabular-nums ${vazia ? 'text-tinta-apagada' : 'text-tinta'}`}
        >
          {formatarBRL(ativas.subtotalCentavos)}
        </span>
      </div>

      {todas.itens.length > 0 && (
        <ul className="divide-y divide-borda-suave border-t border-borda-suave">
          {todas.itens.map(({ recorrente }) => (
            <li key={recorrente.id} className="px-5 py-3">
              {aberto === recorrente.id ? (
                <FormularioRecorrente recorrente={recorrente} onFechar={onFechar} {...comuns} />
              ) : (
                <LinhaRecorrente recorrente={recorrente} onEditar={() => onAbrir(recorrente.id)} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
```

4. `ListaRecorrentes` inteira passa a ser:

```tsx
export function ListaRecorrentes({ recorrentes, contas, categorias, membros, competenciaPadrao }: Props) {
  const [aberto, setAberto] = useState<string | null>(null);
  const fechar = () => setAberto(null);
  const comuns = { contas, categorias, membros, competenciaPadrao };

  const secoes: Secao[] = [
    ...membros.map((membro) => ({ chave: membro.id, titulo: membro.nome, cores: [membro.cor] })),
    { chave: CHAVE_CONJUNTO, titulo: 'Conjunto', cores: membros.map((m) => m.cor) },
  ];
  const ordem = secoes.map((secao) => secao.chave);
  // A lista mostra as desativadas, mas o cabecalho conta e soma so as ativas: por isso duas passadas.
  const todas = agrupar(paraAgrupar(recorrentes), ordem);
  const ativas = agrupar(paraAgrupar(recorrentes.filter((r) => r.ativa)), ordem);

  return (
    <section
      aria-label="Recorrentes cadastradas"
      className="overflow-hidden rounded-caixa border border-borda bg-superficie"
    >
      <div className="border-b border-borda px-5 py-4">
        <div>
          {aberto === 'nova' ? (
            <FormularioRecorrente recorrente={null} onFechar={fechar} {...comuns} />
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={() => setAberto('nova')}>
              <Plus aria-hidden="true" />
              Nova recorrente
            </Button>
          )}
        </div>
      </div>

      {recorrentes.length === 0 ? (
        <p className="px-5 py-4 text-sm text-tinta-fraca">Nenhuma recorrente cadastrada.</p>
      ) : (
        <div className="divide-y divide-borda">
          {secoes.map((secao, indice) => {
            const grupoTodas = todas[indice];
            const grupoAtivas = ativas[indice];
            if (!grupoTodas || !grupoAtivas) {
              throw new Error(`Falha interna: grupo ausente para a secao ${secao.chave}`);
            }

            return (
              <SecaoRecorrentes
                key={secao.chave}
                secao={secao}
                todas={grupoTodas}
                ativas={grupoAtivas}
                aberto={aberto}
                onAbrir={setAberto}
                onFechar={fechar}
                comuns={comuns}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
```

O que segura o comportamento da spec, e não deve ser "simplificado":
- **As duas passadas do `agrupar`, com a mesma `ordem`.** Uma passada só somaria as
  desativadas no total do cabeçalho.
- **A ordem dentro da seção vem de `carregarRecorrentes`** (ativas primeiro, depois descrição), e
  o `agrupar` a preserva. Não reordene na tela.
- **`overflow-hidden` na caixa**: sem ele, o fundo do cabeçalho da última seção vazia vaza pelos
  cantos arredondados. Os `Select` do formulário abrem em portal, então não são cortados.
- **Recorrente de pessoa fora da lista de membros ativos faz o `agrupar` lançar**, como na grade
  do Despesas. É o comportamento esperado: desativar pessoa não existe (ver `decisoes.md`).

A página `src/app/(app)/recorrentes/page.tsx` **não muda**: o `prisma.membro.findMany` dela já
devolve `cor`, em ordem de cadastro, só os ativos.

- [ ] **Passo 3: Tipos, lint e suíte**

Run: `npx tsc --noEmit` — Expected: sem erro.
Run: `npm run lint` — Expected: sem erro.
Run: `npm test` — Expected: `Tests  324 passed | 126 skipped (450)`.

- [ ] **Passo 4: O contrato em `docs/api/componentes.md`**

Em `## recorrentes/lista-recorrentes.tsx`, leia a seção inteira e acrescente, depois do parágrafo
que termina com o estado `aberto`:

```markdown
**Uma seção por pessoa e uma do Conjunto**, na ordem e com as chaves das seções do Despesas (o
id do membro, ou `CHAVE_CONJUNTO`). As três aparecem sempre, mesmo vazias; a exceção é não haver
recorrente nenhuma, que mostra só *Nenhuma recorrente cadastrada*. O cabeçalho tem a
`FaixaCor`, o nome, *N ativas* e o total por mês das ativas — inclusive a que só começa num mês
adiante: é o fixo cadastrado, e não o de um mês. A desativada fica na seção do dono, no fim, fora
da contagem e do total. O `agrupar` roda duas vezes com a mesma ordem: com todas, para a lista;
só com as ativas, para o cabeçalho. As seções não minimizam (decisão do usuário: a lista é curta).
`membros` passa a trazer `cor`, para a faixa.
```

- [ ] **Passo 5: Commit**

```bash
git add src/components/ui/faixa-cor.tsx src/components/despesas/secao-pessoa.tsx src/components/recorrentes/lista-recorrentes.tsx docs/api/componentes.md
git commit -m "Separa as recorrentes por pessoa, com o total das ativas

Numa lista unica, saber a quem pertence cada recorrente pedia ler a
linha de baixo de cada uma. As secoes sao as do Despesas, e a faixa
de cor passa a morar em ui/ para servir as duas telas.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 3: Documentação

**Arquivos:**
- Modificar: `docs/regras-de-negocio.md`, `docs/decisoes.md`, `docs/arquitetura.md`,
  `docs/verificacao-visual.md`, `docs/estado.md`, `CLAUDE.md`, `README.md`
- Entram no commit também: `docs/specs/2026-12-16-recorrentes-por-pessoa-e-desmarcar-design.md`
  e este plano, `docs/plans/recorrentes-e-desmarcar.md`

Leia cada arquivo antes de editar e siga o tom e o formato dele. Nada de dado financeiro real:
os valores de exemplo são inventados.

- [ ] **Passo 1: Regras de negócio**

Em `docs/regras-de-negocio.md`:

- Na seção **8. Despesas recorrentes**, depois do primeiro parágrafo (o que termina em
  *mensalidade.*), um parágrafo novo:

```markdown
Na tela **Recorrentes**, a lista é separada em seções por pessoa e uma do Conjunto, na ordem das
seções do Despesas. O cabeçalho de cada seção mostra quantas recorrentes **ativas** a pessoa tem e
o total delas por mês — inclusive a que só começa num mês adiante, porque o número é o fixo
cadastrado, e não o de um mês. A desativada continua na seção do dono, no fim e apagada, fora da
contagem e do total. As seções não minimizam.
```

- Na seção **14. Marca de conferido**, troque o item `- Desmarcar é clicar de novo. **Não há
  "limpar tudo".**` por:

```markdown
- Desmarcar uma linha é clicar de novo. **Desmarcar uma seção inteira** é o botão
  *Desmarcar (N)* do cabeçalho dela, que aparece quando N linhas da seção estão marcadas.
- O botão desmarca **só as linhas que a seção mostra**: com o filtro no C6, as marcas da Externa
  continuam. Não mexe em outra seção nem em outro mês, e funciona com a seção minimizada.
- **Desmarca na hora**, sem confirmação e sem desfazer. Decisão do usuário.
```

- Na seção **15. Seções da grade e terceiro na linha**, a primeira frase passa a ser: *Cada seção
  do Despesas (Nardy, Nick e Conjunto) tem uma seta ao lado do nome, e clicar em qualquer ponto do
  cabeçalho minimiza ou abre — menos no botão Desmarcar (seção 14).*

- [ ] **Passo 2: Decisões**

Em `docs/decisoes.md`, na entrada **A marca de conferido fica no navegador, e não no banco**,
troque o parágrafo que começa com `**Não acrescente "limpar tudo".**` por:

```markdown
**Desmarcar é por seção, e sem confirmação.** Em 2026-12-06 o "limpar tudo" foi descartado pelo
usuário: desmarcar era clicar de novo. **Em 2026-12-16 o próprio usuário pediu** um botão por
seção que limpa as marcas de uma vez, "para facilitar": com dezenas de linhas marcadas num mês,
desmarcar uma a uma é atrito. O botão desmarca só as linhas que a seção mostra, então respeita
o filtro de conta. **Sem confirmação e sem desfazer**, também por escolha dele: as alternativas
eram uma caixa de confirmação ou um aviso com *Desfazer*. Não acrescente nenhuma das duas sem o
usuário pedir.

A marca é do lançamento e do número da parcela, e não do id da parcela, porque editar no lugar
regera as parcelas com ids novos.
```

Logo depois da entrada **As seções minimizadas ficam num cookie, e não no `localStorage`**,
uma entrada nova:

```markdown
## As recorrentes são separadas por pessoa, e as seções não minimizam

**Onde:** `src/components/recorrentes/lista-recorrentes.tsx`.

**Decisão do usuário, 2026-12-16.** A tela de Recorrentes ganhou as seções do Despesas — por
pessoa e Conjunto, na mesma ordem —, com o total por mês das **ativas** no cabeçalho. O número
conta inclusive a recorrente que só começa num mês adiante: responde "quanto de fixo é meu", e
não "quanto cai neste mês", que é a pergunta da faixa do Despesas.

**Alternativa descartada:** a seta para minimizar, como no Despesas. A lista é curta, e guardar
mais um cookie por uma seção de quatro linhas é peça sem uso.
```

- [ ] **Passo 3: Arquitetura**

Em `docs/arquitetura.md`:
- Na tabela de `despesas/`, a linha de `secao-pessoa.tsx` passa a dizer: *Um grupo da grade:
  cabeçalho com a seta (`aria-expanded`), a cor do membro, o subtotal e o botão *Desmarcar (N)*,
  com o clique de minimizar no contêiner; as linhas, que somem quando minimizada, com o nome do
  terceiro depois da descrição.* A linha de `conferidos.ts` acrescenta *e `desmarcarConferidos`,
  que limpa de uma vez as chaves de uma seção*.
- Na tabela de `recorrentes/`, a linha de `lista-recorrentes.tsx` passa a dizer: *Criar, editar e
  desativar recorrente, em seções por pessoa e Conjunto com o total das ativas. É a página
  `/recorrentes` inteira, sem título próprio.*
- Na tabela de `ui/`, depois de `campo-valor.tsx`, a linha nova: `| faixa-cor.tsx | não |
  **Nosso, não do shadcn.** A faixa de cor do cabeçalho de seção: uma cor pinta a faixa inteira,
  duas a bipartem (o Conjunto). Serve ao Despesas e às Recorrentes; a cor vem do dado, por
  `style` |`.

- [ ] **Passo 4: Roteiro visual**

Em `docs/verificacao-visual.md`, um passo novo depois do último, no formato dos outros:

```markdown
## Passo 18 — Recorrentes por pessoa e desmarcar por seção

Feito **em produção (Vercel), logo depois do push**. Nada aqui grava no banco: as Recorrentes só
são olhadas, e as marcas de conferido ficam no navegador.

- [ ] Em **Recorrentes**, a lista aparece em três seções — Nardy, Nick e Conjunto —, cada uma com
      a faixa de cor, o nome, *N ativas* e um valor. Some de cabeça as ativas de uma seção: bate
      com o valor do cabeçalho.
- [ ] Uma recorrente desativada aparece no fim da seção do dono, apagada, e não entra no número
      nem no valor do cabeçalho.
- [ ] Clique em **Editar** numa recorrente: o formulário abre no lugar dela, dentro da seção.
      Clique em **Cancelar** sem salvar.
- [ ] No **Despesas**, com **Todos**, marque três linhas do Nick: duas do C6 e uma da Externa. O
      cabeçalho do Nick mostra **Desmarcar (3)**, e o subtotal não sai do lugar.
- [ ] Clique no chip **C6**: o cabeçalho mostra **Desmarcar (2)**. Clique nele: as duas linhas
      do C6 ficam desmarcadas e o botão some. A seção **não** minimizou.
- [ ] Volte para **Todos**: a linha da Externa continua marcada, e o botão mostra
      **Desmarcar (1)**.
- [ ] Minimize a seção do Nick e clique em **Desmarcar (1)**: a seção continua minimizada.
      Abra-a: nenhuma linha marcada.
- [ ] Pelo teclado: Tab até o nome de uma seção e Enter minimiza e abre. Marque uma linha, Tab
      até o **Desmarcar** e Enter desmarca, sem minimizar.
- [ ] Clicar no subtotal de uma seção continua minimizando e abrindo.
```

- [ ] **Passo 5: Estado, CLAUDE.md e README**

Para as contagens, rode `npm test` e `npm run test:banco` e copie os totais da linha `Tests` de
cada um (esperado: `324 passed | 126 skipped (450)` e `450 passed (450)`). Se `test:banco` recusar
com "Banco tem N lançamento(s)", pare e avise: não limpe a branch por conta própria.

- `docs/estado.md`:
  - Atualize a data no topo (*Atualizado em …*) para a do dia.
  - No topo de *Onde estamos*, um parágrafo novo: o bloco A da segunda lista de melhorias
    (recorrentes por pessoa e desmarcar por seção) está na branch `recorrentes-e-desmarcar`, sem
    merge e **sem migration**, com o link para a spec e para o Passo 18 do roteiro. Os próximos
    são o bloco B (mensagem de cobrança por terceiro no Resumo, com o modelo da mensagem a decidir
    com o usuário) e o bloco C (pago em lançamento de conta Externa, que hoje não existe); depois,
    o export do Despesas em PDF e Excel. A ordem está na seção 1 da spec.
  - Em *O que já funciona*, a contagem do `npm test` (a saída literal) e a da suíte de banco.
- `CLAUDE.md`: a linha da spec nova na tabela de documentos, no formato das outras (*Design do
  bloco A da segunda lista: recorrentes por pessoa e desmarcar por seção*), e as contagens de
  testes na seção *Convenções*.
- `README.md`: as contagens de testes.

- [ ] **Passo 6: Commit**

```bash
git add docs CLAUDE.md README.md
git commit -m "Registra as recorrentes por pessoa e o desmarcar por secao

O desmarcar por secao desfaz uma decisao de 2026-12-06, e o registro
conta a mudanca para que ninguem a reverta achando que corrige.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Confira com `git status` que a pasta `linkedin/`, se existir, ficou de fora.

---

## Fechamento

Depois das três tarefas: revisão final da branch inteira, `npx tsc --noEmit`, `npm run lint`,
`npm test`, `npm run test:banco` e `npm run build`. **Não há migration.** Merge na `main` e push
só com a palavra do usuário; o push publica na Vercel. No merge, o parágrafo do `estado.md` que
diz "sem merge" passa a dizer que o bloco A entrou na `main`. A conferência na tela é do
usuário, pelo Passo 18 do roteiro.
