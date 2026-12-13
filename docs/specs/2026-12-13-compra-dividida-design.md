# Compra dividida — documento de design

Data: 2026-12-13. O terceiro dos quatro blocos que saíram da lista de melhorias pedidas pelo
usuário; a ordem está na seção 1 de
[`2026-12-09-total-secoes-e-terceiro-design.md`](2026-12-09-total-secoes-e-terceiro-design.md).
Este bloco **divide uma compra em partes**, cada uma com o seu destino, e **apaga
`devedorNome`**, o texto que o bloco 2 deixou gravado só para a volta ao deploy anterior.

Hoje um lançamento tem um destino só: é de Nardy, de Nick, do Conjunto (50/50), ou é um
reembolso inteiro de um terceiro. A conta do restaurante paga no cartão não cabe nisso: R$ 300,
dos quais R$ 100 são de vocês, R$ 100 da Fulana e R$ 100 da Beltrana. Tampouco cabe a compra que
vocês dividem 70/30 em vez de meio a meio.

## 1. Decisões tomadas com o usuário

| Pergunta | Escolha |
|---|---|
| O que se divide? | **O valor total da compra**, entre vocês e terceiros. Tudo continua na fatura do cartão; só a parte de vocês é gasto. Uma divisão diferente de 50/50 entre vocês é uma parte para cada um, referindo o mesmo total |
| Quem adiantou a parte de um terceiro | **Uma escolha para a compra inteira**, Nardy, Nick ou Conjunto, que todas as partes de terceiros herdam |
| Como digitar o tamanho de cada parte | **Em R$**. O painel mostra quanto falta para fechar o total. 70/30 de R$ 300 é R$ 210 e R$ 90 |
| Onde mora a divisão | **Partes dentro do lançamento**, numa tabela nova, só para a compra dividida. A compra sem divisão fica exatamente como hoje |

Duas alternativas foram descartadas na conversa:

- **Lançamentos irmãos ligados por um grupo**: a leitura não mudaria, mas toda gravação viraria
  gravação em grupo — editar *esta e as seguintes* dividiria N lançamentos de uma vez, cada um
  com o seu lock e a sua trava —, e as parcelas de cada irmão teriam que ser derivadas das do
  total para o mês bater com o extrato (R$ 300 em 3x em três partes de R$ 100 daria R$ 100,02
  num mês).
- **Partes em todo lançamento**, com escopo, membro, rateio e terceiro saindo do lançamento: o
  modelo mais limpo, mas uma migration que reescreve todo lançamento de produção e impede a
  volta ao deploy anterior.

O bloco 2 previa que cada ligação dele viraria "uma parte única de 100%" (seção 1 de
[`2026-12-09-terceiros-como-cadastro-design.md`](2026-12-09-terceiros-como-cadastro-design.md)).
É isso, mas **implícita**: a compra sem divisão não ganha linha na tabela de partes.

## 2. A compra dividida

- **A compra continua sendo um lançamento só.** Descrição, data da compra, conta, categoria,
  valor, parcelas e faixa são da compra, e a fatura soma o valor inteiro, como hoje.
  **Categoria e descrição são da compra**, não de cada parte.
- **Dividir acrescenta partes, no mínimo duas.** Cada parte tem:
  - um **valor em R$**, maior que zero;
  - um **destino**: Nardy, Nick, **Conjunto** (com o rateio 50/50 de hoje) ou **um terceiro** do
    cadastro.
- **A soma das partes fecha com o valor digitado** da compra, na mesma unidade: com o total,
  quando se digitou o total; com a parcela, quando se digitou a parcela.
- **Um destino não se repete** na mesma compra: duas partes da Nardy, duas do Conjunto ou duas da
  mesma pessoa de fora (pela chave do terceiro) são recusadas.
- **70/30 entre vocês** são duas partes: Nardy R$ 210 e Nick R$ 90. Não há rateio diferente de
  50/50 no Conjunto.
- **Quem adiantou.** Com alguma parte de terceiro, a compra pede quem adiantou o dinheiro:
  Nardy, Nick ou Conjunto. É o que o escopo do reembolso faz hoje: decide a seção do Despesas
  onde as partes de terceiros aparecem e alimenta o *A receber por ‹pessoa›* do Resumo. Sem
  parte de terceiro, o campo não aparece.
- **A compra sem divisão não muda nada**: vale como uma parte única de 100% com o destino de
  hoje (o *De quem*, ou o terceiro do reembolso).
- **Estorno não se divide**: a compra dividida tem valor maior que zero. **Recorrente não gera
  compra dividida.**

### 2.1 A fatia de cada parte em cada parcela

A parte é da compra; o que aparece num mês é a **fatia** dela na parcela daquele mês, calculada
na leitura, como a cota do rateio:

- a fatia é a parcela **na proporção do valor da parte sobre a soma das partes**, truncada nos
  centavos;
- **a sobra vai para a primeira parte**, na ordem em que aparecem no painel — sempre a mesma, de
  forma determinística, como a sobra do rateio;
- **a soma das fatias é sempre exatamente a parcela.** Por isso o *Somado* e a conferência da
  fatura não mudam.

R$ 300,00 em 3x, digitado como total, em três partes de R$ 100,00: as parcelas são 100,00 +
100,00 + 100,00, e cada uma se divide em 33,34 + 33,33 + 33,33. À vista, as fatias são os
próprios valores das partes.

A proporção é sobre **a soma das partes**, e não sobre o valor da compra, de propósito: se as
duas coisas divergirem — o código do bloco 2, numa volta pela Vercel, muda o valor de uma compra
dividida sem saber das partes —, cada parcela continua somando certo, e o painel pede para
acertar as partes na próxima edição.

O Conjunto de uma parte se divide entre vocês como hoje: a fatia da parte é rateada 50/50, com a
sobra de centavos para quem tem `absorveSobra`.

### 2.2 O que fica no lançamento

Na compra dividida, **a marca de reembolso e o terceiro do lançamento ficam vazios**: quem é
reembolso são as partes de terceiros. O escopo e o membro do lançamento guardam **quem
adiantou**; numa divisão só entre vocês eles não são lidos, e o painel grava Conjunto. A compra
grava o rateio 50/50 de hoje sempre que alguma parte, ou quem adiantou, é Conjunto.

## 3. Comportamento

### 3.1 Painel do lançamento

- Um botão **Dividir a compra**, junto de *De quem* e de *Alguém vai devolver*. Ao clicar, os
  dois dão lugar a uma lista **Partes**:
  - a primeira parte já vem com o destino atual da compra e o valor inteiro; a segunda, vazia;
  - cada linha tem o **destino** (Nardy, Nick, Conjunto ou Terceiro), o **nome do terceiro**
    quando é terceiro — o mesmo campo com sugestões e avisos de *Novo* e *Arquivado* do bloco 2
    —, o **valor** no campo de app de banco, e um botão de **remover**;
  - **+ Parte** acrescenta uma linha.
- Embaixo da lista, um **totalizador**: *R$ 200,00 de R$ 300,00 — faltam R$ 100,00*, ou *passou
  R$ 20,00*. Ele diz também o que impede salvar: menos de duas partes, destino repetido, nome de
  terceiro vazio, parte sem valor.
- Com alguma parte de terceiro, aparece **Quem adiantou** (Nardy, Nick, Conjunto).
- O servidor confere tudo de novo e recusa com as mesmas frases.
- **Remover partes até sobrar uma** volta o painel ao formato de hoje, com o destino dessa parte
  em *De quem* ou, se for terceiro, em *Alguém vai devolver* e *Quem vai devolver*, com quem
  adiantou no *De quem*.
- Editar abre a compra com as partes na ordem gravada. No alcance *só esta* (mudar só o valor de
  uma parcela), as partes aparecem desabilitadas, como o *De quem* hoje.

**A lista de partes é controlada**: linhas entram e saem, e o totalizador soma os valores a cada
tecla. É a segunda exceção à regra dos campos não controlados do painel, e vai registrada em
[`decisoes.md`](../decisoes.md) ao lado de *O seletor de categoria é controlado, e só ele*. Os
demais campos do painel continuam como estão.

### 3.2 Grade do Despesas

- **Cada parte vira uma linha**, na seção do seu destino: Nardy, Nick ou Conjunto. A parte de
  terceiro vai para a seção de **quem adiantou**, com o nome do terceiro depois da descrição,
  como o reembolso de hoje (*Jantar - Fulana*).
- O **valor da linha é a fatia** da parte naquela parcela, e o subtotal de cada seção sai certo
  sem regra nova.
- Uma marca discreta na linha diz **parte de R$ 300,00**: o valor da parcela inteira.
- **Clicar em qualquer parte abre a compra inteira** no painel.
- A **caixinha de conferido** passa a ser por parte. A chave das linhas sem divisão não muda, e as
  marcas já guardadas no navegador continuam valendo.

### 3.3 Resumo e gráficos

O cálculo da matriz, `calcularResumo`, já soma item a item, e **não muda**. Muda o que entra
nele: **cada parte de cada parcela vira um item**, com a fatia como valor:

- parte de Nardy ou de Nick → pessoal de cada um;
- parte do Conjunto → conjunto, com as cotas 50/50;
- parte de terceiro → reembolso, com o escopo de quem adiantou.

A compra sem divisão continua entrando como um item, como hoje. O *Somado* de cada conta segue
sendo a soma das parcelas inteiras, e os cartões por pessoa e a faixa do Despesas saem desses
mesmos totais.

**Gráficos**: entram só as partes de vocês (Nardy, Nick, Conjunto), na categoria da compra. As
partes de terceiros ficam fora, como o reembolso hoje.

### 3.4 *A receber de terceiros*

- Cada parte de terceiro aparece **no grupo do seu terceiro**, com a fatia do mês.
- A segunda linha do item fica *pago por ‹quem adiantou› no ‹conta› · parte de R$ 300,00*.
- O interruptor **Recebido passa a ser por parte e por parcela**: Fulana devolver não marca
  Beltrana. Fica numa tabela própria; o recebido da compra sem divisão continua em
  `Parcela.reembolsoRecebido`.
- Marcar continua passando pelo **lock otimista** do lançamento, e marcar uma parte que não é de
  terceiro é recusado, como marcar um lançamento que não é reembolso.

### 3.5 Busca

O resultado continua sendo **uma linha por compra**. Ela casa pelo nome de **qualquer terceiro
das partes**, e mostra *a receber de Fulana e Beltrana*.

## 4. Edição, trava e lixeira

- **As partes são da compra**, como o *De quem* hoje, e seguem os alcances que já existem
  ([`regras-de-negocio.md`](../regras-de-negocio.md), seção 2):
  - **todas**: muda a compra inteira;
  - **esta e as seguintes**: `separar` divide em dois lançamentos; o pedaço novo leva as partes
    novas, o anterior fica com as antigas;
  - **só esta**: muda só o valor de uma parcela; as partes não mudam, e as fatias se
    recalculam na proporção.
- **`separar` copia as partes** para os pedaços que cria fora do alcance editado, como copia o
  rateio e o terceiro.
- **O recebido acompanha o terceiro e o número da parcela.** Editar preserva o recebido da parte
  de um terceiro que continua na compra; tirar o terceiro tira o recebido dele. Dividir uma
  compra que era reembolso leva o recebido de cada parcela para a parte desse terceiro, e
  desfazer a divisão até sobrar a parte de um terceiro o traz de volta para a parcela.
- **A trava, o lock otimista e o salvar sem mudança** valem como hoje, olhando também as partes.
  Mudar as partes muda as linhas exibidas nos meses do alcance, e por isso é recusado se algum
  deles está travado, com a frase de `descreverTrava`.
- **O terceiro de cada parte se resolve como no bloco 2**: pela chave, arquivados incluídos,
  com *upsert*, e só **depois das recusas** da gravação, para não deixar terceiro órfão. Salvar
  sem mudança usa a procura que não cria.
- **Excluir e restaurar** levam a compra inteira, com as partes e os recebidos.

## 5. Banco e publicação

### 5.1 O modelo

- Tabela nova **`ParteDoLancamento`**: `id`, `lancamentoId` (apaga junto com o lançamento),
  `ordem`, `valorCentavos`, `destino` (`MEMBRO`, `CONJUNTO` ou `TERCEIRO`), `membroId` e
  `terceiroId` opcionais. A coerência entre o destino e os dois ids é garantida no domínio e na
  gravação.
- Tabela nova **`ParteRecebida`**: `parteId` (apaga junto com a parte) e `numero` da parcela,
  únicos juntos. Existir a linha é ter sido devolvido.
- `Lancamento`, `Parcela` e `Rateio` não ganham coluna. A fatia não é gravada: é calculada na
  leitura, como a cota do rateio.

### 5.2 Duas migrations, em dois momentos

**A primeira só acrescenta** as duas tabelas. Vai para produção **antes** do push, com a palavra
do usuário (armadilha 23 de [`arquitetura.md`](../arquitetura.md)). O código no ar nessa janela
não conhece as partes e não cria nenhuma.

**`devedorNome` sai do `schema.prisma` no código deste bloco**, que deixa de gravá-lo. A coluna
continua no banco até a segunda migration; o Prisma não a lê nem a escreve, e ela aceita nulo.
Assim, a volta para o deploy deste bloco continua possível depois que a coluna sumir.

**A segunda remove**, e vem **depois** do push e da conferência na tela pelo usuário, com a palavra
dele:

1. chama `ligar_terceiros()` uma última vez, para os reembolsos que o código do bloco 1, numa
   volta pela Vercel, tenha gravado só com o texto;
2. apaga a coluna `devedorNome`;
3. apaga as funções `ligar_terceiros()` e `chave_terceiro`.

É a ordem inversa da armadilha 23, e de propósito: antes do push, o código no ar ainda grava a
coluna. Como o campo sai do `schema.prisma` já neste bloco, os testes de banco que gravam
`devedorNome` passam a gravá-lo por SQL; eles e os que exercitam `ligar_terceiros()` e
`chave_terceiro` saem junto com a segunda migration.

### 5.3 A volta pela Vercel

- **Para o deploy do bloco 2**, entre o push e a segunda migration: as compras divididas aparecem
  inteiras no destino de quem adiantou, porque aquele código não conhece as partes. **Não edite
  nem exclua compra dividida nessa volta.** A edição no lugar apaga os rateios e só os recria em
  `CONJUNTO`; uma compra de quem adiantou com parte Conjunto volta ao bloco 3 sem rateio, e a
  leitura do mês lança "Rateio exige ao menos um membro": Despesas e Resumo quebram em todo mês
  dessa compra, e só SQL conserta. Editar ou excluir com alcance deixa pedaços sem partes, com a
  parte do terceiro contada como gasto do casal. Se só o valor mudar, e a compra não tem parte
  Conjunto ou quem adiantou é Conjunto, as fatias continuam somando a parcela (2.1), e o painel
  pede para acertar as partes na próxima edição; nos demais casos vale o dos rateios, acima.
- **Para antes do bloco 3, depois da segunda migration**: não há volta ao bloco 2. Sem a coluna
  `devedorNome`, toda leitura de `Lancamento` do bloco 2 quebra (o Prisma seleciona todo escalar
  do schema): a grade, `lerOriginal` e a lixeira, e não só a gravação de reembolso. Fica
  registrado em [`decisoes.md`](../decisoes.md), ao lado da proibição que já existe para antes da
  trava por parcela.

## 6. Onde mora no código

| Peça | Onde |
|---|---|
| A fatia, a validação e o desdobramento | `src/domain/partes.ts`, novo: a fatia de cada parte na parcela, a validação das partes (as frases de recusa) e o desdobramento de uma parcela em itens para o Resumo, a grade e os gráficos. Teste ao lado. **Não** em `divisao.ts`, que é a divisão por faixa de parcelas do `separar` |
| O A receber por parte | `src/domain/a-receber.ts` recebe itens de parte; o agrupamento por terceiro não muda |
| O modelo e a migration | `prisma/schema.prisma`, sem `devedorNome`; a migration aditiva das partes. A de remoção vem depois (5.2) |
| Gravar | `src/server/repositorios/lancamento.ts`: criar, editar, `separar` e `marcarReembolso` com partes e recebido por parte; a conversão entre dividida e não dividida |
| A entrada | `src/server/actions/lancamento.ts`: o esquema ganha as partes e quem adiantou |
| O painel | `src/components/despesas/painel-lancamento.tsx`, com a lista de partes num componente próprio |
| As linhas por parte | `src/server/repositorios/resumo.ts` (grade, Resumo e A receber), `src/server/repositorios/busca.ts`, o repositório dos gráficos, `descricao-da-linha.ts`, `conferidos.ts`, `secao-a-receber.tsx`, `resultados-busca.tsx` |
| O contrato | `docs/api/`: toda função exportada nova ganha a sua entrada, que `scripts/docs-api.test.ts` cobra |
| Os dados fictícios | `scripts/dados-ficticios.ts` cria uma compra dividida |

## 7. Testes

- **Vitest**, sem banco:
  - A fatia: à vista, parcelado com sobra, a sobra na primeira parte, soma igual à parcela,
    partes que não somam o valor da compra.
  - A validação: menos de duas partes, soma que não fecha, destino repetido (membro, Conjunto e
    terceiro pela chave), parte sem valor, terceiro sem nome, quem adiantou ausente com parte de
    terceiro, estorno dividido.
  - O desdobramento: a matriz de um mês com compra dividida fecha, com `somado = soma dos
    totalComReembolso`; o Conjunto de uma parte rateado com a sobra; gráficos sem as partes de
    terceiros; o A receber por parte.
  - A linha da grade e a busca de uma compra dividida.
- **`npm run test:banco`**, na branch de teste:
  - Criar uma compra dividida; recusar soma que não fecha.
  - Editar nos três alcances, com `separar` copiando as partes e o recebido.
  - A trava recusando mudança de partes num mês travado, sem deixar terceiro órfão.
  - Dividir um reembolso e desfazer a divisão, com o recebido indo e voltando.
  - Recebido por parte, com lock otimista; recusa numa parte que não é de terceiro.
  - Salvar sem mudança numa compra dividida.
  - Excluir e restaurar.
- **Na tela, pelo usuário:** um passo novo em [`verificacao-visual.md`](../verificacao-visual.md):
  lançar a conta de um jantar dividida, conferir as linhas nas seções, o *A receber* e o *Somado*
  contra a fatura.

## 8. Publicação

1. `npm run test:banco` passando na branch de teste, com a migration aditiva aplicada pelo runner.
2. **Com a palavra do usuário**, `prisma migrate deploy` em produção, **antes** do push.
3. Merge e push; a Vercel publica.
4. O usuário confere na tela, pelo passo novo de `verificacao-visual.md`.
5. **Com a palavra do usuário**, a migration de remoção (5.2), num commit próprio: aplicada na
   branch de teste pela suíte e depois em produção, e só então o push dela.

## 9. Fora deste documento

- **Rateio diferente de 50/50 no Conjunto** — a divisão desigual entre vocês é uma parte para
  cada um.
- **Categoria ou descrição por parte** — são da compra.
- **Partes em porcentagem** — o usuário escolheu R$.
- **Quem adiantou por parte** — é um só, da compra.
- **Dividir estorno** e **recorrente dividida**.
- **Exportar o Despesas em PDF e Excel** (pedidos 1 e 2) — bloco 4, que agora lê as partes.
- **PAGO em lançamento de conta Externa** (pedido 6) — depois de esclarecido o que ele marca.
