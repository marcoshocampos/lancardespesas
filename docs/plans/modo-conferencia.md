# Modo conferência — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development
> (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os
> passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** as caixinhas de conferido do Despesas ficam ocultas e só aparecem no **modo
conferência**, ligado e desligado por um botão na barra da grade e lembrado num cookie.

**Arquitetura:** um módulo puro novo, `modo-conferencia.ts`, com o nome do cookie e a leitura do
valor; `valorDoCookie`, de `secoes-minimizadas.ts`, passa a receber o nome, para servir aos dois
cookies. A página lê o cookie no servidor e passa o valor à grade, que o usa só como snapshot do
servidor no `useSyncExternalStore`, como já faz com as seções minimizadas. Fora do modo, a grade
tira a coluna *Conferido* e a `SecaoPessoa` não desenha caixinha, riscado nem *Desmarcar*.

**Stack:** Next.js 16 App Router, React 19 (`useSyncExternalStore`), TypeScript estrito
(`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`), Vitest, Tailwind 4, shadcn/ui,
lucide-react.

**Desenho:** [`docs/specs/2026-12-18-modo-conferencia-design.md`](../specs/2026-12-18-modo-conferencia-design.md).
Leia antes de começar: este plano diz **como**, o desenho diz **o quê** e **por quê**. Leia
também a seção *Comentários* do [`CLAUDE.md`](../../CLAUDE.md) e as armadilhas 26 e 27 de
[`docs/arquitetura.md`](../arquitetura.md).

## Restrições globais

- **Nada de banco, action, cálculo ou migration.** Só a camada de tela e a leitura de um cookie
  na página. Nenhum número da grade, do Resumo ou da conferência da fatura muda.
- **O cookie:** nome `modo-conferencia`, valor `1` com o modo ligado. Ligar grava com
  `path=/; max-age=31536000; SameSite=Lax`, **sem `Secure`** (em `localhost` o navegador
  descartaria o cookie); sair apaga com `max-age=0`. **Qualquer valor que não seja `1`, e a
  ausência, leem como desligado.**
- **Textos de tela, exatos:** *Modo conferência* (desligado) e *Sair do modo conferência*
  (ligado). Sem `aria-pressed`.
- **Fora do modo:** sem a coluna *Conferido* (cabeçalho e células), sem o apagado e o riscado da
  linha conferida, sem *Desmarcar (N)*. As marcas do `localStorage` **não** são tocadas. O
  apagado da data repetida continua, porque não é da marca.
- **No modo:** a grade é exatamente a de antes deste plano.
- **O realce do lançamento destacado** (`shadow-[inset_3px_0_0_var(--color-acento)]`) fica
  sempre na **primeira célula visível** da linha: a da caixinha no modo, a da data fora dele.
- Identificadores de domínio em português sem acento; termos técnicos em inglês. **Textos de
  tela com acento**, comentários de código sem acento.
- **Comentários:** só o aviso que evita bug não óbvio, em `//` (ou `{/* */}` em JSX) de até duas
  linhas, sem JSDoc descritivo e sem histórico. O contrato e o porquê de cada export vão para
  `docs/api/`; toda tarefa que cria ou muda export escreve a entrada dele na mesma tarefa.
- `exactOptionalPropertyTypes` está ligado: prop opcional que pode receber `undefined` se
  declara `campo?: T | undefined`.
- **A `DATABASE_URL` do `.env` é a de produção.** Nunca rode `npm run dev`, `prisma migrate dev`,
  `prisma migrate deploy` nem `prisma db push`.
- Testes de banco **só** por `npm run test:banco`. **Nunca** ligue `TESTE_DESTRUTIVO=1` à mão. Se
  ele recusar com "Banco tem N lançamento(s)", pare e avise: não limpe a branch por conta própria.
- Antes deste plano: `npm test` dá `Test Files  24 passed | 8 skipped (32)` e
  `Tests  332 passed | 139 skipped (471)`, e `npm run test:banco` dá `Tests  471 passed (471)`. A
  Tarefa 1 acrescenta um arquivo com 4 testes e 1 teste num arquivo que já existe; as outras,
  nenhum. Ao fim: `Test Files  25 passed | 8 skipped (33)`, `Tests  337 passed | 139 skipped (476)`
  e `Tests  476 passed (476)`.
- `npm test` imprime um aviso do Vite sobre `vitest.config.ts` que é anterior a este plano; não
  é seu.
- **Nenhum nome real de pessoa** em código, teste, comentário ou documento: o repositório é
  público. Nos exemplos, Nardy, Nick, Fulana, Beltrana; valores inventados.
- Commits em português, no imperativo, explicando o porquê, terminando com
  `Co-Authored-By: <o seu modelo> <noreply@anthropic.com>`. Na branch `modo-conferencia` os
  commits por tarefa estão liberados; **merge na `main` e push só com a palavra do usuário.** Não
  commite a pasta `linkedin/`.
- `git` só pela ferramenta Bash (não está no PATH do PowerShell nesta máquina). Python não está
  instalado; para script, use Node.
- Verificação de tipos: `npx tsc --noEmit` (o Vitest não confere tipo). Lint: `npm run lint`.
- O Despesas exige login com Google, que os agentes não fazem: a conferência na tela é do usuário,
  pelo Passo 21 do roteiro. Não tente abrir a tela logada. Não há teste de componente no projeto;
  a tela se verifica por `tsc`, `lint`, `build` e pelo roteiro.

## Antes da Tarefa 1

A spec e este plano estão na `main` sem commit, por escolha do usuário. Crie a branch a partir
da `main`; os dois arquivos vão junto e entram no commit da Tarefa 3.

```bash
git switch main
git switch -c modo-conferencia
```

## Mapa de arquivos

| Arquivo | Tarefa | O que muda |
|---|---|---|
| `src/components/despesas/modo-conferencia.ts` | 1 | Novo: `COOKIE_MODO_CONFERENCIA`, `MODO_CONFERENCIA_LIGADO`, `lerModoConferencia` |
| `src/components/despesas/modo-conferencia.test.ts` | 1 | Novo: 4 testes |
| `src/components/despesas/secoes-minimizadas.ts` | 1 | `valorDoCookie(cookies, nome)` |
| `src/components/despesas/secoes-minimizadas.test.ts` | 1 | As chamadas passam o nome; 1 teste novo |
| `src/components/despesas/grade-lancamentos.tsx` | 1, 2 | 1: a leitura das seções passa o nome. 2: o modo, o botão e os cabeçalhos |
| `src/app/(app)/despesas/page.tsx` | 2 | Lê o cookie do modo e passa `modoConferenciaInicial` |
| `src/components/despesas/secao-pessoa.tsx` | 2 | Prop `modoConferencia`: a caixinha, o riscado, o *Desmarcar* e o realce |
| `docs/api/componentes.md` | 1, 2 | `modo-conferencia.ts`, `valorDoCookie`, a grade e a seção |
| `docs/regras-de-negocio.md`, `docs/decisoes.md`, `docs/arquitetura.md`, `docs/verificacao-visual.md`, `docs/estado.md`, `CLAUDE.md`, `README.md` | 3 | A documentação do modo e as contagens |

---

### Tarefa 1: O cookie do modo

**Arquivos:**
- Criar: `src/components/despesas/modo-conferencia.ts`
- Criar: `src/components/despesas/modo-conferencia.test.ts`
- Modificar: `src/components/despesas/secoes-minimizadas.ts` (a função `valorDoCookie`, no fim)
- Modificar: `src/components/despesas/secoes-minimizadas.test.ts` (o `describe('valorDoCookie')`)
- Modificar: `src/components/despesas/grade-lancamentos.tsx` (`lerCookieCru`, perto da linha 63)
- Modificar: `docs/api/componentes.md` (seção `despesas/secoes-minimizadas.ts` e uma seção nova)

**Interfaces:**
- Produz, para a Tarefa 2:
  - `COOKIE_MODO_CONFERENCIA: 'modo-conferencia'` e `MODO_CONFERENCIA_LIGADO: '1'`, de
    `./modo-conferencia`;
  - `lerModoConferencia(valor: string | null | undefined): boolean`;
  - `valorDoCookie(cookies: string, nome: string): string`, de `./secoes-minimizadas`;
  - em `grade-lancamentos.tsx`, a função local `lerMinimizadasCru()` (o antigo `lerCookieCru`).

- [ ] **Passo 1: O teste do módulo novo, falhando**

`src/components/despesas/modo-conferencia.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { COOKIE_MODO_CONFERENCIA, MODO_CONFERENCIA_LIGADO, lerModoConferencia } from './modo-conferencia';

describe('constantes', () => {
  it('nomeia o cookie e o valor ligado', () => {
    expect(COOKIE_MODO_CONFERENCIA).toBe('modo-conferencia');
    expect(MODO_CONFERENCIA_LIGADO).toBe('1');
  });
});

describe('lerModoConferencia', () => {
  it('le 1 como ligado', () => {
    expect(lerModoConferencia('1')).toBe(true);
  });

  it('le ausencia e vazio como desligado', () => {
    expect(lerModoConferencia(undefined)).toBe(false);
    expect(lerModoConferencia(null)).toBe(false);
    expect(lerModoConferencia('')).toBe(false);
  });

  it('le qualquer outro valor como desligado', () => {
    expect(lerModoConferencia('0')).toBe(false);
    expect(lerModoConferencia('true')).toBe(false);
    expect(lerModoConferencia('11')).toBe(false);
    expect(lerModoConferencia(' 1')).toBe(false);
  });
});
```

- [ ] **Passo 2: Os testes de `valorDoCookie` com o nome**

Em `src/components/despesas/secoes-minimizadas.test.ts`, troque o `describe('valorDoCookie', ...)`
inteiro por este (as quatro chamadas antigas passam `COOKIE_SECOES_MINIMIZADAS`, e o último caso
é novo):

```ts
describe('valorDoCookie', () => {
  it('acha o valor do cookie entre os outros', () => {
    expect(valorDoCookie('tema=escuro; secoes-minimizadas=cm1abc.CONJUNTO; outro=1', COOKIE_SECOES_MINIMIZADAS)).toBe(
      'cm1abc.CONJUNTO',
    );
  });

  it('acha o cookie quando e o primeiro e quando e o ultimo', () => {
    expect(valorDoCookie('secoes-minimizadas=a; tema=claro', COOKIE_SECOES_MINIMIZADAS)).toBe('a');
    expect(valorDoCookie('tema=claro; secoes-minimizadas=a', COOKIE_SECOES_MINIMIZADAS)).toBe('a');
  });

  it('devolve vazio quando o cookie nao existe', () => {
    expect(valorDoCookie('', COOKIE_SECOES_MINIMIZADAS)).toBe('');
    expect(valorDoCookie('tema=escuro', COOKIE_SECOES_MINIMIZADAS)).toBe('');
  });

  it('nao confunde com um cookie de nome parecido', () => {
    expect(valorDoCookie('outras-secoes-minimizadas=x; secoes-minimizadas-2=y', COOKIE_SECOES_MINIMIZADAS)).toBe('');
  });

  it('acha cada cookie pelo seu nome, com os dois gravados', () => {
    const cookies = 'secoes-minimizadas=CONJUNTO; modo-conferencia=1';
    expect(valorDoCookie(cookies, COOKIE_SECOES_MINIMIZADAS)).toBe('CONJUNTO');
    expect(valorDoCookie(cookies, COOKIE_MODO_CONFERENCIA)).toBe('1');
  });
});
```

E acrescente o import, depois do import de `./secoes-minimizadas`:

```ts
import { COOKIE_MODO_CONFERENCIA } from './modo-conferencia';
```

- [ ] **Passo 3: Rodar e ver falhar**

Run: `npx vitest run src/components/despesas/modo-conferencia.test.ts src/components/despesas/secoes-minimizadas.test.ts`
Expected: FAIL — `modo-conferencia.test.ts` não acha o módulo `./modo-conferencia`, e o
`secoes-minimizadas.test.ts` também falha ao importá-lo.

- [ ] **Passo 4: O módulo novo**

`src/components/despesas/modo-conferencia.ts`:

```ts
// Sem 'use client': a pagina, que e componente de servidor, importa este arquivo.

export const COOKIE_MODO_CONFERENCIA = 'modo-conferencia';

export const MODO_CONFERENCIA_LIGADO = '1';

export function lerModoConferencia(valor: string | null | undefined): boolean {
  return valor === MODO_CONFERENCIA_LIGADO;
}
```

- [ ] **Passo 5: Rodar e ver só o caso novo de `valorDoCookie` falhar**

Run: `npx vitest run src/components/despesas/modo-conferencia.test.ts src/components/despesas/secoes-minimizadas.test.ts`
Expected: os 4 de `modo-conferencia.test.ts` passam; em `secoes-minimizadas.test.ts`, só
`acha cada cookie pelo seu nome, com os dois gravados` falha (a função ainda ignora o nome e
procura sempre o das seções: o modo volta `'CONJUNTO'`, e não `'1'`).

- [ ] **Passo 6: `valorDoCookie` recebe o nome**

Em `src/components/despesas/secoes-minimizadas.ts`, troque a função do fim por:

```ts
export function valorDoCookie(cookies: string, nome: string): string {
  const prefixo = `${nome}=`;
  const achado = cookies.split('; ').find((parte) => parte.startsWith(prefixo));
  return achado ? achado.slice(prefixo.length) : '';
}
```

Em `src/components/despesas/grade-lancamentos.tsx`, a função local

```ts
function lerCookieCru(): string {
  return valorDoCookie(document.cookie);
}
```

passa a ser

```ts
function lerMinimizadasCru(): string {
  return valorDoCookie(document.cookie, COOKIE_SECOES_MINIMIZADAS);
}
```

e a chamada `useSyncExternalStore(assinar, lerCookieCru, () =>` passa a
`useSyncExternalStore(assinar, lerMinimizadasCru, () =>`. `COOKIE_SECOES_MINIMIZADAS` já é
importado no arquivo.

- [ ] **Passo 7: Rodar tudo**

Run: `npx vitest run src/components/despesas/modo-conferencia.test.ts src/components/despesas/secoes-minimizadas.test.ts`
Expected: PASS, todos.

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: sem erro de tipo nem de lint; `Test Files  25 passed | 8 skipped (33)` e
`Tests  337 passed | 139 skipped (476)`.

- [ ] **Passo 8: A documentação dos dois módulos**

Em `docs/api/componentes.md`, na seção `## despesas/secoes-minimizadas.ts`, troque a entrada

```md
### `valorDoCookie(cookies): string`

O valor cru do cookie das seções dentro de um `document.cookie` inteiro. Vazio quando ausente,
o mesmo que o leitor trata como nenhuma seção.
```

por

```md
### `valorDoCookie(cookies, nome): string`

O valor cru do cookie `nome` dentro de um `document.cookie` inteiro. Vazio quando ausente, o que
os dois leitores tratam como nada guardado. Serve às seções e ao modo conferência
([abaixo](#despesasmodo-conferenciats)). O prefixo é o nome inteiro mais o `=`, então um nome não
casa com outro que o contenha.
```

Logo depois dela, antes de `## despesas/descricao-da-linha.ts`, acrescente a seção nova:

```md
## despesas/modo-conferencia.ts

O modo conferência do Despesas, guardado num cookie: ligado, a grade mostra a caixinha de
conferido, o riscado da linha conferida e o *Desmarcar (N)*; desligado, nada disso. Ver
[o modo conferência](../decisoes.md#o-modo-conferência-esconde-a-marca-e-fica-num-cookie) e
[a regra](../regras-de-negocio.md#14-marca-de-conferido).

Cookie, e não `localStorage`, pelo mesmo motivo das seções minimizadas: o servidor lê o cookie,
e a página já nasce com ou sem a coluna das caixinhas, sem a tabela mudar de largura depois de
montar. O arquivo **não** tem `'use client'`, porque a página, que é componente de servidor, lê o
mesmo nome que a grade grava.

Constantes: `COOKIE_MODO_CONFERENCIA` (o nome do cookie) e `MODO_CONFERENCIA_LIGADO` (`'1'`, o
único valor gravado; sair do modo apaga o cookie).

### `lerModoConferencia(valor): boolean`

Ligado só com `'1'`. Ausência, vazio e qualquer outro valor leem como desligado, o estado seguro:
a grade como era antes de existir a marca.
```

- [ ] **Passo 9: Commit**

```bash
git add src/components/despesas/modo-conferencia.ts src/components/despesas/modo-conferencia.test.ts src/components/despesas/secoes-minimizadas.ts src/components/despesas/secoes-minimizadas.test.ts src/components/despesas/grade-lancamentos.tsx docs/api/componentes.md
git commit -m "Guarda o modo conferencia num cookie que o servidor le

O servidor precisa saber do modo para a pagina ja nascer com ou sem a
coluna das caixinhas. O achar do valor no document.cookie passa a
receber o nome, para servir as secoes e ao modo sem uma segunda copia.

Co-Authored-By: <o seu modelo> <noreply@anthropic.com>"
```

---

### Tarefa 2: O modo na tela

**Arquivos:**
- Modificar: `src/app/(app)/despesas/page.tsx` (a leitura do cookie, perto da linha 22, e o
  `<GradeLancamentos>`, perto da linha 98)
- Modificar: `src/components/despesas/grade-lancamentos.tsx`
- Modificar: `src/components/despesas/secao-pessoa.tsx`
- Modificar: `docs/api/componentes.md` (seções `despesas/grade-lancamentos.tsx` e
  `despesas/secao-pessoa.tsx`)

**Interfaces:**
- Consome, da Tarefa 1: `COOKIE_MODO_CONFERENCIA`, `MODO_CONFERENCIA_LIGADO`,
  `lerModoConferencia` (de `@/components/despesas/modo-conferencia`), `valorDoCookie(cookies,
  nome)` e a função local `lerMinimizadasCru` da grade.
- Produz: a prop `modoConferenciaInicial: boolean` de `GradeLancamentos` e a prop
  `modoConferencia: boolean` de `SecaoPessoa`.

Não há teste de componente no projeto. Esta tarefa se verifica por `tsc`, `lint`, `npm test` e
`npm run build`; a tela é do usuário, pelo Passo 21 que a Tarefa 3 escreve.

- [ ] **Passo 1: A página lê o cookie**

Em `src/app/(app)/despesas/page.tsx`, acrescente o import, depois do de `secoes-minimizadas`:

```ts
import { COOKIE_MODO_CONFERENCIA, lerModoConferencia } from '@/components/despesas/modo-conferencia';
```

Troque a linha

```ts
  const minimizadas = lerSecoesMinimizadas((await cookies()).get(COOKIE_SECOES_MINIMIZADAS)?.value);
```

por

```ts
  const cookieStore = await cookies();
  const minimizadas = lerSecoesMinimizadas(cookieStore.get(COOKIE_SECOES_MINIMIZADAS)?.value);
  const modoConferencia = lerModoConferencia(cookieStore.get(COOKIE_MODO_CONFERENCIA)?.value);
```

E no `<GradeLancamentos ...>`, depois de `minimizadasIniciais={minimizadas}`, acrescente
`modoConferenciaInicial={modoConferencia}`.

- [ ] **Passo 2: A grade lê e grava o modo**

Em `src/components/despesas/grade-lancamentos.tsx`:

1. O import do lucide passa a ser

   ```ts
   import { ListChecks, Plus, X } from 'lucide-react';
   ```

   e, depois de `import { useConferidos } from './conferidos';`, acrescente

   ```ts
   import { COOKIE_MODO_CONFERENCIA, MODO_CONFERENCIA_LIGADO, lerModoConferencia } from './modo-conferencia';
   ```

2. Em `Props`, depois de `minimizadasIniciais: string[];`, acrescente
   `modoConferenciaInicial: boolean;`.

3. Logo depois de `gravarSecoesMinimizadas` (a função de módulo), acrescente:

   ```ts
   function lerModoCru(): string {
     return valorDoCookie(document.cookie, COOKIE_MODO_CONFERENCIA);
   }

   function gravarModoConferencia(ligado: boolean): void {
     // Sem Secure de proposito: em localhost o navegador descartaria o cookie.
     document.cookie = ligado
       ? `${COOKIE_MODO_CONFERENCIA}=${MODO_CONFERENCIA_LIGADO}; path=/; max-age=31536000; SameSite=Lax`
       : `${COOKIE_MODO_CONFERENCIA}=; path=/; max-age=0; SameSite=Lax`;
     for (const aoMudar of assinantes) aoMudar();
   }
   ```

4. Na desestruturação das props do componente, depois de `minimizadasIniciais,`, acrescente
   `modoConferenciaInicial,`. E logo depois do `useMemo` de `minimizadas`, acrescente:

   ```ts
   const valorDoModo = useSyncExternalStore(assinar, lerModoCru, () =>
     modoConferenciaInicial ? MODO_CONFERENCIA_LIGADO : '',
   );
   const modoConferencia = lerModoConferencia(valorDoModo);
   ```

   É o mesmo arranjo das seções: a prop é só o snapshot do servidor, para a hidratação bater. Não
   nasça estado dela (armadilha 27).

- [ ] **Passo 3: Os cabeçalhos e as seções**

Ainda em `grade-lancamentos.tsx`, dentro de `conteudo`, logo antes do `return (` que desenha a
`<div className="overflow-x-auto">`, acrescente:

```ts
    const cabecalhos = modoConferencia ? CABECALHOS : CABECALHOS.filter((c) => c !== 'Conferido');
```

No `<thead>`, troque `{CABECALHOS.map((c) => (` por `{cabecalhos.map((c) => (`. No
`<SecaoPessoa ...>`, troque `colSpan={CABECALHOS.length}` por `colSpan={cabecalhos.length}` e
acrescente `modoConferencia={modoConferencia}` antes de `conferidos={conferidos}`.

- [ ] **Passo 4: O botão na barra**

Ainda em `grade-lancamentos.tsx`, troque o botão *Novo lançamento* da barra

```tsx
        <Button id={ID_BOTAO_NOVO_LANCAMENTO} type="button" onClick={abrirCriacao}>
          <Plus aria-hidden="true" />
          Novo lançamento
        </Button>
```

por

```tsx
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => gravarModoConferencia(!modoConferencia)}
            className={
              modoConferencia ? 'border-acento bg-acento/10 text-acento hover:bg-acento/15 hover:text-acento' : ''
            }
          >
            {modoConferencia ? <X aria-hidden="true" /> : <ListChecks aria-hidden="true" />}
            {modoConferencia ? 'Sair do modo conferência' : 'Modo conferência'}
          </Button>
          <Button id={ID_BOTAO_NOVO_LANCAMENTO} type="button" onClick={abrirCriacao}>
            <Plus aria-hidden="true" />
            Novo lançamento
          </Button>
        </div>
```

É um botão só que troca o texto, **sem `aria-pressed`**: o texto que muda já diz o que o clique
faz. O foco fica no mesmo botão depois do clique, porque o elemento não é trocado. O botão fica
fora de `conteudo`, então aparece também no estado vazio, como a spec pede.

- [ ] **Passo 5: A seção e a linha obedecem ao modo**

Em `src/components/despesas/secao-pessoa.tsx`:

1. Em `Props`, antes de `conferidos: ReadonlySet<string>;`, acrescente `modoConferencia: boolean;`.
   Em `LinhaProps`, antes de `conferida: boolean;`, acrescente `modoConferencia: boolean;`.

2. Em `LinhaDaSecao`, acrescente `modoConferencia,` na desestruturação, antes de `conferida,`.
   Logo depois do `useEffect` do `scrollIntoView`, antes do `return (`, acrescente:

   ```ts
   // Acento na primeira celula, e nao no tr: borda e sombra em linha de tabela variam entre navegadores.
   const realce = destacada ? 'shadow-[inset_3px_0_0_var(--color-acento)]' : '';
   ```

3. Troque as duas primeiras células da linha — o comentário JSX do acento, a célula da caixinha e
   a célula da data:

   ```tsx
         {/* Acento na primeira celula, e nao no tr: borda e sombra em linha de tabela variam entre navegadores. */}
         <td className={`w-8 py-2 pl-3 pr-0 ${destacada ? 'shadow-[inset_3px_0_0_var(--color-acento)]' : ''}`}>
           <input
             type="checkbox"
             checked={conferida}
             onChange={onAlternarConferido}
             aria-label={`Conferido: ${descricao}`}
             className="size-4 cursor-pointer align-middle accent-acento"
           />
         </td>
         <td className={`px-3 py-2 ${esmaecida || conferida ? 'text-tinta-apagada' : 'text-tinta-fraca'}`}>
   ```

   por

   ```tsx
         {modoConferencia && (
           <td className={`w-8 py-2 pl-3 pr-0 ${realce}`}>
             <input
               type="checkbox"
               checked={conferida}
               onChange={onAlternarConferido}
               aria-label={`Conferido: ${descricao}`}
               className="size-4 cursor-pointer align-middle accent-acento"
             />
           </td>
         )}
         <td
           className={`px-3 py-2 ${modoConferencia ? '' : realce} ${esmaecida || conferida ? 'text-tinta-apagada' : 'text-tinta-fraca'}`}
         >
   ```

   O resto da linha não muda: o riscado e o apagado já dependem de `conferida`, que fora do modo
   chega `false` (passo seguinte).

4. Em `SecaoPessoa`, acrescente `modoConferencia,` na desestruturação, antes de `conferidos,`, e
   troque o cálculo de `marcadas` por:

   ```ts
   const marcadas = modoConferencia
     ? grupo.itens
         .map((item) => chaveDoConferido(item.linha.lancamentoId, item.linha.numero, item.linha.parte))
         .filter((chave) => conferidos.has(chave))
     : [];
   ```

   Assim o *Desmarcar (N)* não aparece fora do modo, sem mexer no JSX dele.

5. No `<LinhaDaSecao ...>`, acrescente `modoConferencia={modoConferencia}` e troque
   `conferida={conferidos.has(chaveConferido)}` por
   `conferida={modoConferencia && conferidos.has(chaveConferido)}`.

- [ ] **Passo 6: Rodar**

Run: `npx tsc --noEmit && npm run lint && npm test && npm run build`
Expected: sem erro de tipo nem de lint; `Tests  337 passed | 139 skipped (476)`; o build termina
com `✓ Compiled successfully`.

Confira à mão: `grep -n "CABECALHOS" src/components/despesas/grade-lancamentos.tsx` mostra só a
declaração e o `cabecalhos = ...`; e `grep -n "lerCookieCru" -r src` não acha nada.

- [ ] **Passo 7: A documentação da grade e da seção**

Em `docs/api/componentes.md`:

1. Na seção `## despesas/grade-lancamentos.tsx`, depois do item **Seções minimizadas num cookie,
   lido por `useSyncExternalStore`.** (o que termina em "mudar `document.cookie` não dispara evento
   algum."), acrescente o item:

   ```md
   - **Modo conferência, no mesmo arranjo.** O botão da barra, entre os chips e o *Novo
     lançamento*, liga e desliga o modo ([`modo-conferencia.ts`](#despesasmodo-conferenciats)).
     O cliente lê o cookie na hora por `useSyncExternalStore`, e a prop `modoConferenciaInicial`,
     que a página leu, é só o snapshot do servidor. `gravarModoConferencia` grava `1` por um ano,
     com `SameSite=Lax` e sem `Secure`, apaga ao sair, e avisa os mesmos assinantes das seções.
     É um botão só que troca o texto (*Modo conferência*, *Sair do modo conferência*), sem
     `aria-pressed`, e fica fora do conteúdo da grade, então aparece também no estado vazio.
   ```

2. No item **Marca de conferido.**, acrescente ao fim: "Só no modo conferência: fora dele a grade
   não mostra caixinha, riscado nem *Desmarcar*, e as marcas guardadas não mudam."

3. Troque a frase final da seção, "Os cabeçalhos da tabela estão em `CABECALHOS`, e `colSpan` das
   seções vem do tamanho dessa lista.", por: "Os cabeçalhos da tabela estão em `CABECALHOS`. Fora do
   modo conferência sai *Conferido*, e o `colSpan` das seções vem do tamanho da lista que sobra."

4. Na seção `## despesas/secao-pessoa.tsx`, na lista de props, troque "`destaque`, `conferidos`,"
   por "`destaque`, `modoConferencia`, `conferidos`,".

5. No item **Desmarcar (N).**, depois de "Aparece quando N linhas da seção estão marcadas", acrescente
   ", só no modo conferência,".

6. No item **Linha destacada.**, troque "A barra de acento fica na primeira célula e não numa borda
   do `tr`" por "A barra de acento fica na primeira célula visível — a da caixinha no modo
   conferência, a da data fora dele — e não numa borda do `tr`".

7. Troque o item **Conferida.** inteiro por:

   ```md
   - **Conferida.** Marca visual guardada no navegador: apaga a linha e risca a descrição e o
     valor. A chave é `chaveDoConferido(lancamentoId, numero)`. **Só no modo conferência**
     (`modoConferencia`): fora dele não há a célula da caixinha, e a linha chega com `conferida`
     falso, sem apagado nem riscado.
   ```

- [ ] **Passo 8: Commit**

```bash
git add "src/app/(app)/despesas/page.tsx" src/components/despesas/grade-lancamentos.tsx src/components/despesas/secao-pessoa.tsx docs/api/componentes.md
git commit -m "Esconde as caixinhas de conferido fora do modo conferencia

A caixinha so serve enquanto se confere o extrato, e no resto do tempo
e ruido na grade. Fora do modo a grade fica limpa, sem riscado nem
Desmarcar; as marcas continuam guardadas e voltam ao ligar o modo.

Co-Authored-By: <o seu modelo> <noreply@anthropic.com>"
```

---

### Tarefa 3: Documentação

**Arquivos:**
- Modificar: `docs/regras-de-negocio.md` (seção 14)
- Modificar: `docs/decisoes.md` (entrada nova)
- Modificar: `docs/arquitetura.md` (tabela de `despesas/`)
- Modificar: `docs/verificacao-visual.md` (Passo 21 novo e três ajustes)
- Modificar: `docs/estado.md`, `CLAUDE.md`, `README.md`
- Commitar junto: `docs/specs/2026-12-18-modo-conferencia-design.md` e
  `docs/plans/modo-conferencia.md`

**Interfaces:** nenhuma de código. O título da entrada de `decisoes.md` tem que ser exatamente
*O modo conferência esconde a marca, e fica num cookie*: a Tarefa 1 já aponta para a âncora
`#o-modo-conferência-esconde-a-marca-e-fica-num-cookie`.

- [ ] **Passo 1: A regra, seção 14**

Em `docs/regras-de-negocio.md`, na `## 14. Marca de conferido`:

1. A frase de abertura, "Cada linha da grade tem uma caixinha, para ir riscando o que já foi lançado
   enquanto se confere o extrato. É **só visual**:", passa a ser "Cada linha da grade tem uma
   caixinha, para ir riscando o que já foi lançado enquanto se confere o extrato. **A caixinha só
   aparece no modo conferência** (abaixo). É **só visual**:".

2. Depois do último item da seção (o do navegador que recusa armazenamento), acrescente:

   ```md
   - **Modo conferência.** A caixinha, o apagado e o riscado da linha conferida e o
     *Desmarcar (N)* só aparecem com o modo ligado, pelo botão *Modo conferência* da barra do
     Despesas. Fora dele a grade não mostra marca nenhuma, mas as marcas continuam guardadas e
     voltam ao ligar o modo.
   - Ligado, o botão diz *Sair do modo conferência*. O modo vale para todos os meses e filtros de
     conta, e fica lembrado no navegador até alguém sair dele: recarregar a página ou voltar ao
     Despesas depois não o desliga. Como as marcas, é de cada navegador.
   ```

- [ ] **Passo 2: A decisão**

Em `docs/decisoes.md`, logo depois da entrada *As seções minimizadas ficam num cookie, e não no
`localStorage`* (antes da entrada *As recorrentes são separadas por pessoa, e as seções não
minimizam*), acrescente:

```md
## O modo conferência esconde a marca, e fica num cookie

**Onde:** `src/components/despesas/modo-conferencia.ts`, lido por `despesas/page.tsx` e, no
cliente, por `useSyncExternalStore` em `grade-lancamentos.tsx`, onde mora o botão.

**Decisão do usuário, 2026-12-18.** A caixinha de conferido só serve enquanto se confere o
extrato, e no resto do tempo é ruído na grade. Ela passa a aparecer só no **modo conferência**,
ligado e desligado por um botão na barra do Despesas.

**Fora do modo a grade fica limpa**: sem caixinha, sem o apagado e o riscado da linha conferida e
sem *Desmarcar (N)*. As marcas continuam guardadas e voltam ao ligar o modo. **Alternativa
descartada:** manter a linha riscada fora do modo. Ela ficaria marcada sem jeito de desmarcar ali,
e o pedido era justamente a grade sem a conferência à vista.

**O modo fica lembrado até alguém sair dele.** Recarregar a página, ir a outra tela, trocar de mês
ou de filtro não o desliga. **Alternativa descartada:** começar sempre desligado, que perderia uma
conferência longa a cada recarregar. Como as marcas, o modo é de cada navegador.

**Cookie, e não `localStorage`**, como as seções minimizadas: com `localStorage`, quem estivesse no
modo veria a grade nascer sem a coluna e a coluna entrar um instante depois, empurrando a tabela
inteira. O valor é `1` com o modo ligado, e sair apaga o cookie; qualquer outro valor lê como
desligado, o estado seguro.
```

- [ ] **Passo 3: A arquitetura**

Em `docs/arquitetura.md`, na tabela de `### \`despesas/\` — a grade do mês`:

1. Na linha de `grade-lancamentos.tsx`, o papel "A grade do mês, uma linha por **parcela**; abre o
   painel e guarda os dois estados vazios" passa a "A grade do mês, uma linha por **parcela**; abre
   o painel, guarda os dois estados vazios e tem o botão do modo conferência, lido de um cookie".
2. Na linha de `secao-pessoa.tsx`, depois de "o subtotal e o botão *Desmarcar (N)*", acrescente
   "(este, a caixinha e o riscado só no modo conferência)".
3. Na linha de `secoes-minimizadas.ts`, troque "achar o valor no `document.cookie`" por "achar o
   valor de um cookie pelo nome no `document.cookie` (serve também ao modo conferência)".
4. Logo depois da linha de `secoes-minimizadas.ts`, acrescente:

   ```md
   | `modo-conferencia.ts` | não | O modo conferência da grade: nome do cookie, o valor ligado e a leitura, que trata tudo que não é `1` como desligado; puro, sem `'use client'` porque o servidor e o cliente leem o mesmo nome, com teste ao lado |
   ```

- [ ] **Passo 4: O roteiro**

Em `docs/verificacao-visual.md`:

1. No passo das melhorias da tela, troque "- [ ] Marque a caixinha de uma parcela do lançamento de
   teste:" por "- [ ] Ligue o **Modo conferência**, na barra do Despesas, e marque a caixinha de uma
   parcela do lançamento de teste:".
2. No Passo 18, troque "- [ ] No **Despesas**, com **Todos**, marque três linhas do Nick:" por
   "- [ ] No **Despesas**, ligue o **Modo conferência** e, com **Todos**, marque três linhas do
   Nick:".
3. No Passo 20, troque "- [ ] A marca de conferido (a caixinha) continua funcionando à parte, e não
   muda o selo." por "- [ ] A marca de conferido (a caixinha, com o **Modo conferência** ligado)
   continua funcionando à parte, e não muda o selo."
4. No fim do arquivo, depois do Passo 20, acrescente:

   ```md

   ## Passo 21 — Modo conferência

   Feito **em produção (Vercel), depois do push**. Nada aqui grava no banco: o modo e as marcas
   ficam no navegador.

   - [ ] Abra o **Despesas**: a grade não tem a coluna das caixinhas, e na barra, entre os filtros
         de conta e o *Novo lançamento*, há o botão **Modo conferência**.
   - [ ] Clique nele: a coluna das caixinhas aparece, e o botão passa a dizer **Sair do modo
         conferência**, realçado na cor de acento.
   - [ ] Marque duas linhas de uma seção: elas ficam apagadas e riscadas, e o cabeçalho da seção
         mostra *Desmarcar (2)*.
   - [ ] Recarregue a página: o modo continua ligado, a coluna já aparece com a tabela (sem entrar
         depois e empurrar as outras), e as duas marcas continuam.
   - [ ] Troque de mês pelas setas e troque o filtro de conta: o modo continua ligado.
   - [ ] Clique em **Sair do modo conferência**: a coluna some, as duas linhas voltam ao normal,
         sem riscado, e o *Desmarcar (2)* some.
   - [ ] Recarregue: o modo continua desligado. Ligue de novo: as duas marcas estão lá.
   - [ ] Busque um lançamento e clique no resultado: a linha destacada tem a barra de acento na
         primeira célula, com o modo ligado e com o modo desligado.
   - [ ] Num mês sem lançamento, o botão continua na barra.
   - [ ] Nenhum total, subtotal ou número do Resumo muda ao ligar ou desligar o modo.
   - [ ] No fim, desmarque as duas linhas de teste e saia do modo, se quiser a grade limpa.
   ```

- [ ] **Passo 5: Rodar as duas suítes**

Run: `npm test`
Expected: `Test Files  25 passed | 8 skipped (33)` e `Tests  337 passed | 139 skipped (476)`.

Run: `npm run test:banco`
Expected: `Test Files  33 passed (33)` e `Tests  476 passed (476)`. Se recusar com "Banco tem N
lançamento(s)", pare e avise.

- [ ] **Passo 6: O estado, o CLAUDE.md e o README**

Em `docs/estado.md`:

1. "Atualizado em 2026-12-16." passa a "Atualizado em 2026-12-18.".
2. Logo abaixo de `## Onde estamos`, antes do parágrafo do bloco C, acrescente:

   ```md
   **Em 2026-12-18 o modo conferência ficou pronto na branch `modo-conferencia`, sem merge e sem
   push.** As caixinhas de conferido do Despesas ficam ocultas e só aparecem no modo conferência,
   ligado e desligado por um botão na barra da grade e lembrado num cookie. Fora do modo a grade
   fica limpa, sem riscado nem *Desmarcar*; as marcas continuam guardadas. Sem migration e sem
   mudança no banco. O desenho está em
   [`specs/2026-12-18-modo-conferencia-design.md`](specs/2026-12-18-modo-conferencia-design.md), e
   a conferência na tela, que é do usuário, no Passo 21 de [`verificacao-visual.md`](verificacao-visual.md).
   O próximo é o export do Despesas em PDF e Excel.
   ```

3. No parágrafo do bloco C, apague a última frase, "O próximo é o export do Despesas em PDF e
   Excel.", que passou para o parágrafo novo.
4. Em `## O que já funciona`: "**`npm test` hoje: 332 passando e 139 pulados.**" passa a
   "**`npm test` hoje: 337 passando e 139 pulados.**"; a saída literal passa a
   `Test Files  25 passed | 8 skipped (33)` e `Tests  337 passed | 139 skipped (476)`; e a frase da
   suíte de banco passa a "**A suíte de banco, `npm run test:banco`, foi observada passando em
   2026-12-18**: `476 passed (476)`, os 337 de cima mais os 139 de banco." (o resto do parágrafo
   não muda).

Em `CLAUDE.md`:

1. Na tabela de documentos, logo depois da linha da spec `2026-12-16-pago-em-conta-externa-design.md`,
   acrescente:

   ```md
   | [`docs/specs/2026-12-18-modo-conferencia-design.md`](docs/specs/2026-12-18-modo-conferencia-design.md) | Design do modo conferência: as caixinhas de conferido só aparecem no modo, ligado por um botão e lembrado num cookie |
   ```

2. Em *Testes*, "`npm test` roda 332 sem banco nem rede; `npm run test:banco` roda os 471" passa a
   "`npm test` roda 337 sem banco nem rede; `npm run test:banco` roda os 476".

Em `README.md`:

1. "São 332 testes em cerca de um segundo" passa a "São 337 testes em cerca de um segundo".
2. "Roda os 471, incluindo os que tocam banco." passa a "Roda os 476, incluindo os que tocam banco.".
3. Na linha de `docs/specs/`, o fim "…, a mensagem de cobrança, e o pago na conta Externa" passa a
   "…, a mensagem de cobrança, o pago na conta Externa, e o modo conferência".

Confira com `grep -rn "332\|471" CLAUDE.md README.md docs/estado.md` que não sobrou contagem velha
(a única ocorrência aceitável é dentro de texto histórico que não fale da contagem atual).

- [ ] **Passo 7: Commit**

```bash
git add docs CLAUDE.md README.md
git commit -m "Registra o modo conferencia

Cada escolha do modo foi do usuario, e o registro guarda o porque de
cada uma, para ninguem trocar o cookie pelo localStorage ou deixar o
riscado a mostra achando que corrige.

Co-Authored-By: <o seu modelo> <noreply@anthropic.com>"
```

Confira com `git status` que a pasta `linkedin/`, se existir, ficou de fora.

---

## Fechamento

Depois das três tarefas: revisão final da branch inteira, `npx tsc --noEmit`, `npm run lint`,
`npm test`, `npm run test:banco` e `npm run build`. Depois, **com a palavra do usuário**: merge na
`main` e push. Sem migration, nada vai ao banco de produção antes. No merge, o parágrafo do
`estado.md` que diz "sem merge e sem push" passa a dizer que o modo conferência entrou na `main` e
foi publicado.

A conferência na tela é do usuário, pelo Passo 21 do roteiro, depois do push.
