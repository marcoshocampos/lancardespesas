# Total por pessoa, seções minimizáveis e terceiro na linha — documento de design

Data: 2026-12-09. O primeiro de quatro blocos que saíram de uma lista de oito melhorias pedidas
pelo usuário. Este bloco junta as três que **não tocam o banco nem as actions**: o total por
pessoa no Resumo (pedido 3), a seta para minimizar uma seção do Despesas (pedido 4) e o nome do
terceiro na linha da grade (pedido 7).

## 1. A ordem dos blocos

Decidida com o usuário, pela dependência entre os pedidos:

| Bloco | Pedidos | Por que nesta posição |
|---|---|---|
| **1. Este documento** | 3, 4, 7 | Só tela e um cálculo novo no domínio; publica logo |
| 2. Terceiros como cadastro | 8, 5 | Os pedidos 5, 7, 1 e a divisão leem o nome do terceiro; somar texto livre junta errado |
| 3. Dividir um lançamento entre vários terceiros | — | Cada parte aponta para um terceiro do cadastro |
| 4. Exportar em PDF e Excel | 1, 2 | Retrato de tudo o que veio antes; antes da divisão, a parte de terceiros seria refeita |

O pedido 6, *PAGO* em lançamento de conta Externa gravado no banco, não depende de nenhum
bloco. Entra entre dois deles, depois de esclarecido o que ele marca.

## 2. Decisões tomadas com o usuário

| Pergunta | Escolha |
|---|---|
| Onde aparece o total por pessoa | **No cartão do Resumo**, que passa a mostrar o que a pessoa paga no mês, e numa linha nova da matriz |
| A seção minimizada continua minimizada? | **Sempre**: vale para todos os meses, até a pessoa abrir de novo |
| Como a escolha é guardada | **Cookie lido pelo servidor**, para a página já chegar com a seção fechada |
| Descrição longa | **Continua quebrando em duas linhas**, como hoje. Sem reticências |

## 3. Comportamento

### 3.1 Total por pessoa

Hoje o cartão da Nardy no Resumo mostra o *Cabe a Nardy*: o pessoal dela mais a metade do
conjunto. O que ela comprou para alguém de fora devolver fica fora — e, nas palavras do pedido,
*"ela pagará esse valor e só depois vai receber o valor dos terceiros"*. O total novo é:

```
Total de Nardy = Cabe a Nardy + A receber por Nardy
```

**No cartão.** O número grande passa a ser o *Total*. A linha de baixo mostra a conta:
`R$ 1.800,00 próprio + R$ 400,00 da metade + R$ 150,00 a receber`. A parcela **a receber só aparece
quando não é zero**; sem reembolso no mês, o cartão fica igual ao de hoje, porque o Total é o
próprio *Cabe a*.

**Na matriz.** A banda *Resultado* ganha uma linha **Total de ‹pessoa›** por membro, logo abaixo
das linhas *A receber por ‹pessoa›* e acima do *Somado*:

```
Cabe a Nardy
Cabe a Nick
A receber por Nardy
A receber por Nick
Total de Nardy      ← novas
Total de Nick       ←
Somado
```

- **Só aparece no mês que tem reembolso**, junto com as *A receber* e pela mesma razão: sem
  reembolso o Total é igual ao *Cabe a*, e a linha só repetiria o número de cima.
- **Os Totais voltam a somar o *Somado***, coluna por coluna. É a propriedade da planilha que o
  reembolso tinha quebrado ([`regras-de-negocio.md`](../regras-de-negocio.md), seção 6): com as
  linhas novas, a última conta da matriz volta a fechar à vista.

**Na faixa do Despesas.** A faixa de totais no topo do Despesas mostra hoje o *Cabe a* de cada
pessoa. **Passa a mostrar o Total**, pelo mesmo cálculo. Sem isso, "Nardy" teria um número no
Despesas e outro no Resumo, no mesmo mês. Esta parte não foi pedida com todas as letras; é a
consequência de o cartão do Resumo mudar.

**O que não muda.** *Cabe a*, *Metade*, *Conjunto* e os gráficos continuam respondendo "quanto o
casal gastou", sem reembolso. O subtotal de cada seção do Despesas também não muda: ele já soma
todas as linhas da pessoa, reembolso incluído.

### 3.2 Seta para minimizar uma seção

Cada seção do Despesas — Nardy, Nick e Conjunto — ganha uma **seta ao lado do nome**. Clicar
minimiza a seção; clicar de novo abre.

- **Minimizada, o cabeçalho fica**: a faixa de cor, o nome, a contagem e o subtotal. Somem as
  linhas.
- **A escolha vale para todos os meses** e continua ao recarregar, até a pessoa abrir de novo.
  Cada navegador guarda a sua — cada um de vocês tem a sua.
- **O cabeçalho inteiro é o alvo do clique**, e não só a seta, que é pequena. Ele vira um
  botão, com `aria-expanded`, para o teclado e o leitor de tela.
- **Quem chega pela busca a uma linha de seção minimizada encontra a seção aberta.** A busca
  manda mostrar aquela linha (`?destaque=`); ela não pode estar escondida. A seção fica aberta
  enquanto o destaque estiver na URL, sem mudar a escolha guardada: trocar de mês solta o
  destaque, como já solta o realce da linha, e a seção volta a ficar minimizada. Clicar na seta
  dessa seção minimiza de verdade, como em qualquer outra.
- **Lançar numa seção minimizada não a abre.** A contagem e o subtotal do cabeçalho mudam, e é
  o que confirma o lançamento.
- O filtro por conta e a busca não interferem: a seção minimizada continua minimizada com
  qualquer filtro.

**Por que cookie, e não `localStorage` como a marca de conferido.** O `localStorage` só é lido
depois que a página monta (armadilha 26 de [`arquitetura.md`](../arquitetura.md)). Para a
marca de conferido isso é um tique numa caixinha; aqui seria a seção do Nick, com trinta linhas,
aparecendo e sumindo meio segundo depois — um salto de layout a cada carregamento. O cookie é
lido pelo servidor, e a página já chega com a seção fechada. É o mesmo arranjo do tema claro e
escuro (`tema-compartilhado.ts`).

O cookie guarda as chaves das seções minimizadas, separadas por ponto: o id do membro, ou
`CONJUNTO`. Ponto, e não vírgula: a vírgula não é caractere válido em valor de cookie (RFC 6265),
e o id do membro só tem letras e números. Chave sem seção não casa com nada — um membro que
deixasse de existir não quebra a página. Pedaço malformado é descartado.

### 3.3 Terceiro no nome da linha

Na grade do Despesas, um lançamento de terceiro **com o nome preenchido** mostra o nome depois
da descrição:

```
presente 03/10 - Fulana
```

- **Lançamento de terceiro** é o que tem a marca de reembolso ligada (`ehReembolso`). Sem nome
  preenchido, a linha fica como hoje.
- **O selo *a receber* continua** ao lado.
- **A descrição continua quebrando em duas linhas** quando não cabe, como hoje. Decisão do
  usuário: é mais fácil de ler do que cortar com reticências.
- **Riscar a linha conferida risca o nome junto**, porque ele é parte da descrição exibida.
- **Só na exibição.** A descrição gravada não muda, e editar o lançamento continua mostrando a
  descrição e o nome nos seus campos separados.

O nome vem de `devedorNome`, o campo de texto de hoje. Quando o bloco 2 trocar o texto livre
por um cadastro, muda só de onde o nome é lido.

## 4. Onde mora no código

| Peça | Onde |
|---|---|
| O Total de cada pessoa, por conta | `src/domain/totais.ts`: `ResumoMes` ganha `totalComReembolso`, calculado em `calcularResumo` como `totalGeral + reembolso`. Teste em `totais.test.ts`, incluindo a soma dos Totais igual ao `somado` em cada coluna |
| O cartão | `src/components/resumo/cartoes-resumo.tsx` lê `totalComReembolso` e mostra a conta com o *a receber* |
| A linha da matriz | `src/components/resumo/matriz-resumo.tsx`, dentro do bloco que já depende de `temReembolso` |
| A faixa do Despesas | `src/app/(app)/despesas/page.tsx` passa `totalComReembolso` à `FaixaCompetencia` |
| Ler, alternar e serializar as seções minimizadas | `src/components/despesas/secoes-minimizadas.ts`, novo, sem `'use client'` — o servidor e o cliente leem o mesmo nome de cookie, como em `tema-compartilhado.ts`. Funções puras, com teste ao lado |
| Ler o cookie | `src/app/(app)/despesas/page.tsx`, com `cookies()`, e passa as chaves à grade |
| A seta e o estado | `grade-lancamentos.tsx` guarda o estado e grava o cookie; `secao-pessoa.tsx` desenha o cabeçalho-botão e esconde as linhas |
| O nome do terceiro na linha | `secao-pessoa.tsx`, na célula da descrição |

**O Total é calculado no domínio, e não no componente.** São três telas que mostram o mesmo
número — cartão, matriz e faixa —, e o PDF do bloco 4 será a quarta. Um cálculo só, com teste,
é o que impede que divirjam.

## 5. Testes

- **Vitest**, sem banco:
  - `calcularResumo`: o Total de cada pessoa por conta, com reembolso pessoal e de conjunto;
    sem reembolso, Total igual ao *Cabe a*; a soma dos Totais igual ao `somado` em cada coluna.
  - As seções minimizadas: ler cookie vazio, ler cookie com chave desconhecida, ler valor
    malformado, alternar e serializar.
- **Na tela, pelo usuário:** um passo novo em [`verificacao-visual.md`](../verificacao-visual.md).
  O Despesas e o Resumo exigem login com Google, que os agentes não fazem.

Junto com este bloco, o [`estado.md`](../estado.md) passa a registrar que a suíte de banco foi
observada passando, `326 passed (326)` (a suíte com os testes deste bloco), em 2026-12-09, depois
de a branch de teste nova do Neon ser esvaziada pelo procedimento da armadilha 19 de [`arquitetura.md`](../arquitetura.md).

## 6. Publicação

Sem migration e sem mudança no servidor: o merge e o push bastam. O *instant rollback* da
Vercel continua proibido pelo motivo da trava por parcela, e não por este trabalho.

## 7. Fora deste documento

- **Terceiros como cadastro e total por terceiro** (pedidos 8 e 5) — bloco 2.
- **Dividir um lançamento entre vários terceiros** — bloco 3.
- **Exportar o Despesas em PDF e Excel**, com o resumo por pessoa (pedidos 1 e 2) — bloco 4.
- **PAGO em lançamento de conta Externa** (pedido 6) — depois de esclarecido o que ele marca.
- Cortar a descrição longa com reticências — descartado pelo usuário.
