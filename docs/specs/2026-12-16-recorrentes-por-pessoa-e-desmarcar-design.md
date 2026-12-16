# Recorrentes por pessoa e desmarcar por seção — documento de design

Data: 2026-12-16. O primeiro de três blocos que saíram da segunda lista de melhorias pedidas pelo
usuário depois de usar o sistema. Este bloco junta as duas que **não tocam o banco nem as
actions**: separar a tela de Recorrentes por pessoa (pedido 1) e desmarcar de uma vez as marcas
de conferido de uma seção do Despesas (pedido 2).

## 1. A ordem dos blocos

Decidida com o usuário, pelo que cada pedido toca:

| Bloco | Pedidos | Por que nesta posição |
|---|---|---|
| **A. Este documento** | 1, 2 | Só tela, sem banco; publica logo |
| B. Mensagem de cobrança por terceiro | 4 | Só tela, mas espera o modelo da mensagem, que o usuário quer pensar na hora |
| C. Pago em lançamento de conta Externa | 3 | Banco e migration; antes, decidir o que *pago* marca |

O pedido 3 é o *pedido 6* da lista anterior, que ficou de fora "depois de esclarecido o que ele
marca" (spec [`2026-12-09-total-secoes-e-terceiro-design.md`](2026-12-09-total-secoes-e-terceiro-design.md),
seção 1). **Hoje não existe forma de marcar lançamento externo como pago**: a caixinha de
conferido fica no navegador e não é um status, e o meio de pagamento diz *como*, não *se*.

O **export do Despesas em PDF e Excel**, bloco 4 da lista anterior e ainda não feito, vem depois do
C: é um retrato do que existe, e assim sai com a marca de pago.

## 2. Decisões tomadas com o usuário

| Pergunta | Escolha |
|---|---|
| O cabeçalho de cada seção de Recorrentes | **Igual ao do Despesas**: faixa de cor, nome, contagem e total por mês das ativas |
| A seção de Recorrentes minimiza? | **Não.** A lista é curta |
| Proteção contra o clique sem querer em *Desmarcar* | **Nenhuma**: sem confirmação e sem desfazer |

## 3. Comportamento

### 3.1 Recorrentes separadas por pessoa

A lista única de `/recorrentes` passa a ter **uma seção por pessoa e uma do Conjunto**:

```
▌ Nardy     2 ativas                                          R$ 89,80
  Netflix · Assinatura · C6 · dia 5 · desde jan/2026   R$ 39,90   Editar
  Academia · Saúde · Externa · dia 10 · desde mar/2026 R$ 49,90   Editar
▌ Nick      1 ativa                                           R$ 120,00
  ...
  Spotify (desativada) · ...                           R$ 21,90   Editar
▌ Conjunto  3 ativas                                          R$ 1.450,00
  ...
```

- **As seções são as do Despesas, na mesma ordem e com a mesma chave**: um membro por vez, na
  ordem de cadastro, e o Conjunto por último. A faixa de cor é a do membro; a do Conjunto junta as
  cores dos dois.
- **As três seções aparecem sempre**, mesmo vazias, como no Despesas: a vazia mostra *0 ativas* e
  R$ 0,00, apagados. A exceção é não haver recorrente nenhuma: aí continua só a frase *Nenhuma
  recorrente cadastrada*, como hoje.
- **O cabeçalho conta e soma só as ativas.** *1 ativa*, *2 ativas*. Conta toda recorrente com
  `ativa` ligada, inclusive a que só começa num mês adiante: o número é o fixo cadastrado da
  pessoa, e não o de um mês.
- **A desativada fica na seção do dono**, no fim, apagada e com *(desativada)*, como hoje. Não
  entra na contagem nem no total.
- **A ordem dentro da seção não muda**: ativas primeiro, depois por descrição — a ordem que
  `carregarRecorrentes` já devolve, e que o agrupamento preserva.
- **Não minimiza.** O cabeçalho é só texto.
- **O botão *Nova recorrente* continua no topo**, acima das seções, com o mesmo formulário. O
  formulário de editar continua abrindo no lugar da linha, dentro da seção.
- **Mudar o *De quem* muda a seção.** Ao salvar, a recorrente aparece na seção do novo dono.

**Uma recorrente pessoal sempre tem pessoa** — a action recusa `PESSOAL` sem `membroId` —, então
toda recorrente cai numa seção. Uma pessoa que deixasse de estar ativa faria o agrupamento lançar
erro, como já faz no Despesas; desativar pessoa não existe e não será construído
([`decisoes.md`](../decisoes.md), *Desativar pessoa não será construído*).

### 3.2 Desmarcar por seção no Despesas

Cada seção do Despesas — Nardy, Nick e Conjunto — ganha um botão **Desmarcar (N)** no cabeçalho,
logo depois da contagem:

```
▾ ▌ Nick   12 lançamentos   Desmarcar (3)                      R$ 1.234,56
```

- **N é quantas linhas da seção estão marcadas.** O botão só aparece com N maior que zero, e
  some quando a seção fica sem marca.
- **Desmarca exatamente as linhas que a seção mostra.** A grade já chega filtrada pela conta do
  chip, então com o C6 selecionado o botão limpa só as marcas do C6 daquela pessoa, e as da
  Externa continuam. Com *Todos*, limpa a seção inteira.
- **Não mexe em outra seção nem em outro mês.** As marcas são guardadas por competência, e cada
  linha pertence a uma seção só: as partes de uma compra dividida têm chaves diferentes por
  destino.
- **Funciona com a seção minimizada.** O cabeçalho continua à vista, e o botão limpa as linhas
  escondidas.
- **Desmarca na hora, sem confirmação e sem desfazer.** Escolha do usuário.
- **Não muda número nenhum**, como a marca nunca mudou: subtotal, Resumo e conferência da fatura
  ignoram as marcas.
- **O subtotal não muda de lugar** quando o botão aparece ou some: ele continua encostado à
  direita, e o botão ocupa o espaço vazio entre a contagem e o subtotal.

**O cabeçalho deixa de ser um botão só.** Hoje o cabeçalho inteiro é o botão que minimiza
(`aria-expanded`), e botão dentro de botão não é HTML válido. Passa a ser assim:

- **Clicar em qualquer ponto do cabeçalho fora do *Desmarcar* continua minimizando**, como hoje.
- **O botão de minimizar continua existindo**, com a seta, a faixa, o nome e a contagem, e
  continua sendo o que o teclado e o leitor de tela alcançam, com `aria-expanded`.
- **O *Desmarcar* é um segundo botão**, alcançável pelo Tab, que não minimiza nem abre a seção.
  O nome acessível diz quantas e de quem: *Desmarcar 3 conferidos de Nick*, *Desmarcar 1
  conferido de Nick*.

A forma sugerida para o plano: o clique de minimizar passa para o contêiner do cabeçalho, o botão
de minimizar fica sem tratador próprio (o Enter e o Espaço nele disparam um clique que sobe até o
contêiner), e o *Desmarcar* interrompe a propagação do seu clique.

**Muda uma decisão registrada.** Em 2026-12-06 o "limpar tudo" foi descartado pelo usuário, e
`decisoes.md` dizia para não acrescentá-lo. Em 2026-12-16 o próprio usuário pediu o desmarcar por
seção, respeitando o filtro de conta, "para facilitar". O registro passa a contar a mudança e o
porquê: com dezenas de linhas marcadas num mês, desmarcar uma a uma é o atrito que o pedido
remove.

## 4. Onde mora no código

| Peça | Onde |
|---|---|
| As seções e o total das ativas | `src/components/recorrentes/lista-recorrentes.tsx`. O `agrupar` de `src/domain/agrupamento.ts` roda **duas vezes**, com as mesmas chaves: com todas as recorrentes, para a lista; e só com as ativas, para a contagem e o total do cabeçalho. A tela não soma nada por conta própria |
| A cor dos membros | `src/app/(app)/recorrentes/page.tsx` já carrega os membros ativos em ordem de cadastro; o tipo que a lista recebe passa a ter `cor` |
| A faixa de cor do cabeçalho | `src/components/ui/faixa-cor.tsx`, novo: a `FaixaCor` sai de dentro de `secao-pessoa.tsx` para servir às duas telas |
| Desmarcar uma lista de marcas | `src/components/despesas/conferidos.ts`: função pura `desmarcarConferidos(conferidos, chaves)`, com teste ao lado; o `useConferidos` passa a devolver também `desmarcar(chaves)`, que lê o gravado e grava o resultado, como o `alternar` |
| O botão e o cabeçalho | `src/components/despesas/secao-pessoa.tsx` calcula as chaves das linhas da seção pelo `chaveDoConferido`, conta as marcadas e desenha o botão; `grade-lancamentos.tsx` repassa o `desmarcar` |

**A chave da recorrente é a mesma do Despesas**: o id do membro, ou `CONJUNTO` para o escopo
conjunto (`CHAVE_CONJUNTO` de `secoes-minimizadas.ts`).

## 5. Testes

- **Vitest**, sem banco, em `conferidos.test.ts`: `desmarcarConferidos` tira só as chaves pedidas
  e mantém as outras; chave pedida que não estava marcada é ignorada; lista vazia devolve as
  mesmas marcas; o conjunto original não é alterado.
- **O agrupamento das recorrentes** não ganha teste próprio: é o `agrupar` já testado em
  `agrupamento.test.ts`, chamado da tela.
- **Na tela, pelo usuário:** o Passo 18 novo em [`verificacao-visual.md`](../verificacao-visual.md).
  O Despesas e as Recorrentes exigem login com Google, que os agentes não fazem.

## 6. Documentos que mudam

| Documento | O que muda |
|---|---|
| [`decisoes.md`](../decisoes.md) | Em *A marca de conferido fica no navegador*, o parágrafo *Não acrescente "limpar tudo"* vira o registro da mudança de 2026-12-16: desmarcar por seção, respeitando o filtro, sem confirmação nem desfazer. E uma entrada nova: as recorrentes separadas por pessoa, o total que conta a que começa adiante, e as seções que não minimizam |
| [`arquitetura.md`](../arquitetura.md) | As linhas de `secao-pessoa.tsx`, `conferidos.ts` e `lista-recorrentes.tsx`, e a de `ui/faixa-cor.tsx`, nova |
| [`regras-de-negocio.md`](../regras-de-negocio.md) | Seção 14: sai *Não há "limpar tudo"*, entra o desmarcar por seção. Seção 8: a tela de Recorrentes separada por pessoa, com o total das ativas |
| [`api/componentes.md`](../api/componentes.md) | `desmarcarConferidos` e o `desmarcar` do hook; as props novas de `SecaoPessoa`; as seções de `ListaRecorrentes` |
| [`verificacao-visual.md`](../verificacao-visual.md) | Passo 18 — Recorrentes por pessoa e desmarcar por seção |
| [`estado.md`](../estado.md) | O bloco A entregue, a contagem nova do `npm test` e a fila dos blocos B e C |
| [`CLAUDE.md`](../../CLAUDE.md) | Esta spec na tabela de documentos |

## 7. Publicação

Sem migration e sem mudança no servidor: o merge e o push bastam. O *instant rollback* da Vercel
continua proibido pelo motivo da trava por parcela, e o bloco 3 tirou qualquer volta para antes
dele; nada disso é por este trabalho.

## 8. Fora deste documento

- **Mensagem de cobrança por terceiro no Resumo** (pedido 4) — bloco B, com o modelo da mensagem
  decidido na hora.
- **Pago em lançamento de conta Externa** (pedido 3) — bloco C.
- **Exportar o Despesas em PDF e Excel** — depois do bloco C.
- Confirmação e *desfazer* no *Desmarcar* — descartados pelo usuário.
- Minimizar as seções de Recorrentes — descartado pelo usuário: a lista é curta.
