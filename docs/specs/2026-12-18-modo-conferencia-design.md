# Modo conferência — documento de design

Data: 2026-12-18. Um pedido feito depois do bloco C da segunda lista de melhorias, e antes do
export do Despesas: as caixinhas de conferido do Despesas ficam ocultas, e só aparecem num
**modo conferência** que se liga e desliga por um botão. **Não toca o banco, os cálculos nem as
actions**: é só a camada de tela.

O pedido, nas palavras do usuário: as caixinhas "só serão exibidas ao clicar em um botão chamado
*modo conferência*. E depois é só clicar em *sair do modo conferência* que os quadrados ficam
ocultos novamente".

## 1. Decisões tomadas com o usuário

| Pergunta | Escolha |
|---|---|
| Fora do modo, a linha conferida continua apagada e riscada? | **Não.** Fora do modo a grade fica limpa, sem caixinha, sem riscado e sem *Desmarcar (N)*. As marcas continuam guardadas e voltam ao entrar no modo |
| Recarregar a página ou voltar ao Despesas desliga o modo? | **Não.** O navegador lembra o modo até alguém clicar em *Sair do modo conferência* |

## 2. Comportamento

### 2.1 O botão

Fica na barra do Despesas, entre os chips de conta e o *Novo lançamento*:

```
[Todos] [C6] [Externa]                    [☑ Modo conferência] [+ Novo lançamento]
[Todos] [C6] [Externa]             [✕ Sair do modo conferência] [+ Novo lançamento]
```

- **Desligado**, diz *Modo conferência*, com contorno, como os outros botões secundários.
- **Ligado**, diz *Sair do modo conferência*, e fica realçado na cor de acento, para se ver de
  longe que o modo está ativo. Não é preenchido como o *Novo lançamento*, para os dois não
  disputarem o olho.
- **É um botão só, que troca o texto.** Sem `aria-pressed`: o texto que muda já diz o que o
  clique vai fazer, e um botão de alternância com rótulo que muda confunde o leitor de tela. O
  foco fica no botão depois do clique.
- **Aparece em todo mês e com qualquer filtro de conta**, inclusive no mês sem lançamento, para
  não sumir de um mês para o outro. Na busca ele não aparece, como a grade: não há caixinha nos
  resultados.

### 2.2 Fora do modo (o padrão)

- **A coluna das caixinhas some**, com o cabeçalho. A grade fica com seis colunas, e o cabeçalho
  de cada seção ocupa as seis.
- **Nenhuma linha fica apagada nem riscada pela marca.** A linha conferida se desenha como uma
  linha qualquer. O apagado da data repetida (a linha com a mesma data da anterior) continua: ele
  não é da marca.
- **O *Desmarcar (N)* das seções some**, mesmo com marcas guardadas.
- **As marcas não mudam.** Continuam no navegador, por mês, como hoje, e reaparecem ao ligar o
  modo.
- **O realce do lançamento destacado continua na primeira célula da linha**, que passa a ser a da
  data. Hoje ele mora na célula da caixinha.

### 2.3 No modo

A grade é **exatamente a de hoje**: a coluna das caixinhas, a linha conferida apagada e riscada, e
o *Desmarcar (N)* no cabeçalho da seção que tem linha marcada. Nada novo aparece.

### 2.4 O que o modo é

- **Vale para todos os meses e todos os filtros de conta.** Trocar de mês, de chip ou buscar não
  liga nem desliga o modo.
- **Fica lembrado no navegador**, e só desliga no botão. Recarregar a página, ir ao Resumo e
  voltar, ou fechar o navegador e abrir no dia seguinte mantêm o modo como estava.
- **É de cada navegador**, como as marcas: o modo ligado num computador não liga o do outro.
- **Não muda número nenhum.** Subtotal, Resumo e conferência da fatura já ignoravam a marca, e
  continuam ignorando.
- **A busca não muda.** Os resultados da busca nunca tiveram caixinha.

## 3. Onde mora no código

| Peça | Onde |
|---|---|
| O nome do cookie e a leitura do valor | `src/components/despesas/modo-conferencia.ts`, novo, sem `'use client'`, puro e com teste ao lado: `COOKIE_MODO_CONFERENCIA` e `lerModoConferencia(valor): boolean` |
| Achar o valor de um cookie no `document.cookie` | `valorDoCookie`, de `secoes-minimizadas.ts`, passa a receber o nome do cookie, para servir às seções e ao modo, sem uma segunda cópia |
| A leitura no servidor | `src/app/(app)/despesas/page.tsx` lê o cookie, como já lê o das seções, e passa `modoConferenciaInicial` à grade |
| O estado no cliente e o botão | `grade-lancamentos.tsx`: o modo se lê por `useSyncExternalStore` sobre o cookie, com a prop só como snapshot do servidor, e grava pelo mesmo aviso aos assinantes que as seções usam. Fora do modo, o cabeçalho sai sem *Conferido* |
| A seção e a linha | `secao-pessoa.tsx` recebe o modo: fora dele, nem a célula da caixinha, nem o riscado, nem o *Desmarcar* |

**Cookie, e não `localStorage`.** O servidor lê o cookie e a página já nasce com ou sem a coluna.
Com `localStorage`, que só se lê depois que a página monta, quem estivesse no modo veria a grade
carregar sem a coluna e a coluna entrar um instante depois, empurrando a tabela inteira — o
mesmo salto de layout que levou as seções minimizadas para o cookie
([`decisoes.md`](../decisoes.md), *As seções minimizadas ficam num cookie*). E a prop do servidor é
só o snapshot da hidratação: um estado nascido dela voltaria velho no Voltar do navegador
(armadilha 27 de [`arquitetura.md`](../arquitetura.md)).

**O valor é `1` com o modo ligado**, e o cookie é apagado ao sair (`max-age=0`), como o das seções
vazio. Qualquer outro valor, e a ausência, leem como desligado: desligado é o estado seguro, o que
a grade mostrava antes de existir a marca. Dura um ano, com `SameSite=Lax` e sem `Secure`, pelo
mesmo motivo do cookie das seções (em `localhost` o navegador descartaria).

## 4. Testes

- **Vitest**, sem banco, em `modo-conferencia.test.ts`: `1` lê como ligado; ausência, vazio e
  qualquer outro valor leem como desligado.
- **Em `secoes-minimizadas.test.ts`**, os casos de `valorDoCookie` passam o nome do cookie, e um
  caso novo mostra que, com os dois cookies gravados, cada nome acha o seu valor.
- **Na tela, pelo usuário:** o Passo 21 novo em [`verificacao-visual.md`](../verificacao-visual.md).
  O Despesas exige login com Google, que os agentes não fazem.

## 5. Documentos que mudam

| Documento | O que muda |
|---|---|
| [`decisoes.md`](../decisoes.md) | Uma entrada nova: o modo conferência, por que fora do modo a grade fica limpa, por que o modo fica lembrado, e por que cookie |
| [`regras-de-negocio.md`](../regras-de-negocio.md) | Seção 14: a caixinha, o riscado e o *Desmarcar* só aparecem no modo conferência, e o que o modo é |
| [`arquitetura.md`](../arquitetura.md) | A linha de `modo-conferencia.ts`, nova; as de `grade-lancamentos.tsx`, `secao-pessoa.tsx` e `secoes-minimizadas.ts` |
| [`api/componentes.md`](../api/componentes.md) | `despesas/modo-conferencia.ts`, novo; `valorDoCookie` com o nome; a prop `modoConferenciaInicial` da grade e o modo da `SecaoPessoa` |
| [`verificacao-visual.md`](../verificacao-visual.md) | Passo 21 — Modo conferência |
| [`estado.md`](../estado.md) | O modo conferência entregue, a contagem nova do `npm test`, e o export como próximo |
| [`CLAUDE.md`](../../CLAUDE.md) e [`README.md`](../../README.md) | Esta spec na tabela de documentos, e as contagens |

## 6. Publicação

Sem migration e sem mudança no servidor além da leitura do cookie: o merge e o push bastam.

## 7. Fora deste documento

- **Exportar o Despesas em PDF e Excel** — o próximo, depois deste.
- Atalho de teclado para ligar o modo, e contador de linhas conferidas no modo — não pedidos.
- Marca de conferido compartilhada entre os dois, no banco — continua descartada
  ([`decisoes.md`](../decisoes.md), *A marca de conferido fica no navegador*).
