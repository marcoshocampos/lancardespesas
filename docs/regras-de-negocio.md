# Regras de negócio

Como o sistema se comporta, caso a caso. A [spec de design](specs/2026-08-08-sistema-despesas-casal-design.md)
define o que o sistema é; este documento define o que ele faz quando alguém clica.

Itens marcados com **[a confirmar]** são decisões que eu tomei para não deixar o
comportamento indefinido, mas que o casal ainda não validou. Todo o resto decorre de decisões
já tomadas.

---

## 1. Competência

A competência é o mês ao qual a parcela pertence, no formato `AAAA-MM`.

### Conta de cartão

A partir da data da compra e do dia de fechamento. **A compra feita no próprio dia do
fechamento entra na fatura que fecha naquele dia** — o dia do fechamento é inclusive.

Para o C6, que fecha 04 e vence 10:

| Data da compra | Fatura fecha | Vence | Competência |
|---|---|---|---|
| 04/08 | 04/08 | 10/08 | `2026-08` |
| 05/08 | 04/09 | 10/09 | `2026-09` |
| 20/07 | 04/08 | 10/08 | `2026-08` |

Quando o dia de vencimento cai em fim de semana ou feriado, o banco cobra no dia útil
seguinte, mas **isso não altera a competência** — ela continua sendo o mês do vencimento
nominal.

Meses que não têm o dia configurado (fechamento 31 em fevereiro, por exemplo) usam o último
dia do mês. **[a confirmar]**

### Conta externa

A competência é o mês da data do pagamento. Não há fechamento nem vencimento.

### O campo Fatura

O painel de lançamento tem o campo **Fatura**: o mês em que a parcela cai, e, para cartão, o mês
do vencimento da fatura — a competência de sempre. **Ele começa no mês que está na tela**, e não
no mês que a data da compra daria. Quem está em dezembro conferindo a fatura de dezembro lança
nela sem pensar em data de fechamento; a compra de 3/11 que só apareceu na fatura de dezembro é
o caso típico.

- É um seletor de **12 meses para trás a 12 para frente** do mês da tela. Os meses com fatura
  `TRAVADA` **na conta escolhida** aparecem desabilitados, marcados *travada*; trocar de conta
  recalcula quais ficam assim. Conta externa não tem fatura, e nada fica desabilitado
- **A data não decide mais o mês.** Se pela data a compra cairia em outro mês, um aviso aparece
  abaixo do campo — *"Pela data, cairia em janeiro de 2027"* — e não impede o envio. A
  comparação é entre **competências base**: a que a data dá para a parcela 1, e
  `Fatura − (k − 1)`, em que `k` é o número da parcela que a Fatura descreve. Assim a parcela 9
  de uma compra de abril, aberta em dezembro, não acusa diferença nenhuma
- **Recorrentes e o importador continuam calculando a competência pela data.** O campo Fatura é
  do painel
- **Ao lançar, a *Data da compra* começa em hoje**, no fuso `America/Sao_Paulo` — o campo se
  chamava *Data* e sempre gravou a data da compra. A Fatura continua começando no mês da tela, e
  por isso **o aviso pode aparecer logo ao abrir**: quando hoje cai em outra fatura, numa compra
  de cartão feita depois do fechamento ou com a tela num mês passado. É o aviso fazendo o
  trabalho dele, e a pessoa escolhe. Ao editar, vem a data gravada

Em compra parcelada, a parcela 1 cai na Fatura escolhida e as seguintes nos meses seguintes. Para
lançar uma compra antiga que só agora apareceu, o campo **Começa na parcela X de N** grava só as
parcelas `X` a `N`, e a Fatura escolhida recebe a parcela `X`. Ver a seção 2.

### Mudança no dia de fechamento

Alterar o fechamento ou o vencimento de uma conta **não recalcula lançamentos já gravados**.
Vale apenas para os próximos. Recalcular retroativamente moveria parcelas entre faturas já
conferidas, inclusive travadas.

---

## 2. Parcelamento

### Geração

Um lançamento em `n` parcelas gera `n` registros de parcela. A parcela `i` cai na competência
base mais `i-1` meses.

Exemplo real: `moto`, R$ 432,10 por parcela, 12x, parcela 2 em `2026-08`. Gera as
parcelas 3 a 12 de `2026-09` até `2027-06`.

### Valor digitado

O usuário informa **o valor da parcela** ou **o valor total**, e diz qual dos dois está
digitando. A planilha sempre usou o valor da parcela, então esse é o padrão.

Quando o valor informado é o total, a divisão é em centavos e **a diferença vai na última
parcela**. R$ 100,00 em 3x vira 33,33 + 33,33 + 33,34.

O campo de valor se comporta como o de app de banco, e é o mesmo nos três lugares onde se
digita dinheiro: o *Valor* do painel, o *Valor por mês* da recorrente e o valor real do extrato
na conferência da fatura. Os dígitos entram **pela direita**, preenchendo os centavos (`5` `0`
`0` `0` mostra `50,00`; Backspace volta a `5,00`), e todo caractere que não é dígito é ignorado,
vírgula e ponto digitados por hábito inclusive; o limite é de nove dígitos. Campo apagado fica
vazio, e não `0,00`, para o `required` continuar barrando o envio sem valor. Um `-` em qualquer
ponto **inverte o sinal**, no lançamento (estornos, seção 7) e na conferência (fatura com saldo
credor); na recorrente ele é ignorado, porque o servidor já recusa valor menor ou igual a zero.
**Colar** não segue a regra dos dígitos: o texto passa por `reaisParaCentavos`, e `R$ 65` entra
como `65,00`. Se o leitor recusar o texto, como `1.234`, que pode ser mil ou um real e vinte e
três, a colagem é ignorada e o campo fica como estava — o mesmo vale para sinal negativo onde ele
não vale (recorrente) e para valor acima de nove dígitos. O envio não muda: o servidor recebe o
texto formatado, `50,00` ou `-50,00`.

### Editar parte de um parcelado

Ao abrir a edição de uma linha que é parcela de um parcelado, o topo do painel mostra o
**alcance**, um controle segmentado:

| Alcance | O que muda | O que fica |
|---|---|---|
| **Só esta parcela** (padrão) | O valor desta parcela; os outros campos ficam desabilitados | Todas as outras parcelas, em tudo |
| **Esta e as seguintes** | Qualquer campo, inclusive a Fatura e o número total de parcelas | As parcelas anteriores, em tudo — descrição, categoria, pessoa e cartão, não só o valor |
| **Todas** | Qualquer campo, em todas as parcelas do lançamento | — |

- **Só esta** é o jeito de registrar os juros que aparecem na parcela 7, ou qualquer ajuste de
  uma fatura só. A Fatura fica fixa: não move a parcela de mês
- **Esta e as seguintes** serve para reajuste, correção que vale dali em diante e renegociação
- **Todas** é o comportamento antigo, e fica **desabilitado quando alguma parcela do lançamento
  está em fatura travada**, com a frase da trava escrita abaixo dele. A tela só enxerga as
  travadas da janela de ±12 meses; uma travada mais distante, num parcelado longo, aparece como
  recusa do servidor ao salvar. Quem decide é sempre o servidor
- **Num lançamento de valor `TOTAL`, *só esta* e *esta e as seguintes* ficam bloqueadas**, com o
  motivo na tela: ali o campo de valor mostra o total da compra, e "o valor desta parcela" não
  tem leitura honesta. Os lançamentos de hoje são todos `POR_PARCELA`, e o painel só grava esse;
  o bloqueio protege um caminho que a tela não alcança
- O alcance substitui a confirmação *"Editar regera as N parcelas"*: quem escolheu o alcance já
  disse o que quer regerar
- Um lançamento de uma parcela só — à vista, ou um pedaço de uma parcela só — abre sem o controle

A Fatura, na edição, começa no mês da parcela que foi clicada. Em *esta e as seguintes* e em
*todas*, mudá-la desloca as parcelas alcançadas.

**Dividir cria lançamentos com faixa.** Descrição, categoria, pessoa, conta e rateio moram no
lançamento, e não na parcela. Para dezembro mudar de categoria com novembro intacto, o
lançamento se divide em pedaços, e cada um é a faixa `[parcelaInicial .. parcelaFinal]` de uma
compra de `numeroParcelas` parcelas. O pedaço de antes, quando existe, fica com o id original e
as linhas onde estão; o do alcance é regerado com os campos novos; em *só esta* no meio da
faixa, o que vem depois recebe as linhas movidas, sem mudar valor nem número. Pedaço novo não
herda a marca de recorrente, e o rateio do pedaço do alcance segue o escopo novo. No mês
continua uma linha só, porque os pedaços não se sobrepõem. A busca e a lixeira mostram os
pedaços, cada um com *"parcelas 4 a 12 de 12"*. Ver [`decisoes.md`](decisoes.md).

### Cancelar uma parcela

A parcela sai dos totais, da fatura e da projeção. O lançamento continua existindo com as
demais parcelas. É assim que se registra uma quitação antecipada: cancelar as parcelas
futuras. **[a confirmar]**

### Alterar o número de parcelas

Só em *esta e as seguintes* ou em *todas*. Em *esta e as seguintes*, **o total novo vale para o
pedaço novo** e precisa ser pelo menos o número da parcela clicada; **o pedaço de antes guarda o
total antigo**, e as parcelas dele não são lidas nem escritas. Em *todas*, o total novo vale para
a compra inteira, e a barreira de trava confere as parcelas que a operação apaga e grava.

**Só o pedaço que chega à última parcela da compra muda o total.** Um pedaço que para antes — o
de antes de uma divisão, ou o que ficou depois de excluir as seguintes — tem as parcelas
seguintes em outro lançamento, vivo ou na lixeira. Nele o campo Parcelas fica fixo, com a razão
escrita abaixo (*"O total fica em 12: as parcelas depois da 2 estão em outro lançamento."*), e o
servidor recusa outro total com *"Nesta parte da compra, o total tem que continuar em 12
parcelas."* Sem a regra, `[1 .. 2]` de 12 com o total baixado para 2 passava a parecer o último
pedaço, e subir o total de novo regerava as parcelas 3 a 12, que já eram do vizinho: a mesma
parcela duas vezes no mês, e a fatura somando as duas.

### Salvar sem mudar nada

**Não divide.** Quando a edição de parte de um parcelado gravaria os mesmos campos, a mesma
faixa e as mesmas parcelas — número, valor e mês — que já estão lá, nada é escrito e a versão
não muda. Dividir não tem volta, e abrir uma parcela do meio só para conferir e clicar Salvar
deixava três lançamentos. Como nada é escrito, a trava não recusa. Em *todas* a edição continua
regravando no lugar, como sempre, porque ali não nasce pedaço.

### Excluir o lançamento

A caixa de exclusão tem os mesmos três alcances de editar, com o texto do que sai: *"Excluir
"tênis" remove as parcelas 4 a 12, de dezembro de 2026 a agosto de 2027. Essa ação não pode ser
desfeita por aqui."* — ou, com uma parcela só, *"Excluir a parcela 4 de "tênis", de dezembro de
2026."*, com o mesmo fim. *Esta e as seguintes* é a quitação do restante, *só esta* tira uma
parcela, *todas* é o comportamento antigo.

**O pedaço excluído vai para a lixeira como um lançamento**, com as linhas movidas e os campos
do original, e a lixeira o restaura como qualquer outro. **Se alguma parcela que a exclusão
alcança estiver numa fatura travada, ela é recusada** — é preciso destravar a fatura primeiro.
*Todas* fica desabilitado quando há parcela travada; as que ficam fora do alcance não barram.
Sem isso, um mês fechado e conferido mudaria de valor sozinho.

---

## 3. Rateio

Lançamento de escopo `CONJUNTO` gera uma cota por membro, 50/50 por padrão.

O rateio é **do lançamento**, não da parcela: vale igualmente para todas as parcelas. Um
rateio diferente por parcela não tem caso de uso conhecido e complicaria a conferência.
**[a confirmar]**

### Resto de centavos

Valor ímpar não divide exato. R$ 101,01 em 50/50 dá R$ 50,50 para cada, sem sobra; mas
R$ 100,01 daria R$ 50,005. **A sobra vai para o membro mais antigo por ordem de cadastro**,
sempre o mesmo, de forma determinística — a alternativa, alternar entre as pessoas, tornaria o
resultado dependente do histórico e impossível de conferir na mão. **[a confirmar]**

A soma das cotas é sempre exatamente igual ao valor da parcela.

---

## 4. Totais do mês

Os totais formam uma **matriz de pessoas por contas**. Uma coluna por conta, mais uma coluna
de total; nas linhas, a mesma escada da planilha.

```
TOTAL Nardy      = soma das parcelas de escopo PESSOAL/Nardy
TOTAL Nick       = soma das parcelas de escopo PESSOAL/Nick
TOTAL Conjunto   = soma das parcelas de escopo CONJUNTO
METADE           = cota de cada pessoa no TOTAL Conjunto
TOTAL GERAL X    = TOTAL X + METADE de X
SOMADO           = TOTAL Nardy + TOTAL Nick + TOTAL Conjunto
```

Cada uma dessas linhas é calculada **por conta** e depois somada na coluna de total. Para uma
conta de cartão, o `SOMADO` daquela coluna é a `FATURA` da competência.

Com a fixture [`mes-de-referencia.ts`](../src/domain/fixtures/mes-de-referencia.ts), cujos
números são **inventados** de propósito — o repositório não recebe dado financeiro real:

|  | Cartão | Externa | Total |
|---|---:|---:|---:|
| Nardy | 423,75 | 0,00 | 423,75 |
| Nick | 500,75 | 80,00 | 580,75 |
| Conjunto | 101,01 | 0,00 | 101,01 |
| Metade Nardy | 50,50 | 0,00 | 50,50 |
| Metade Nick | 50,51 | 0,00 | 50,51 |
| Nardy total | 474,25 | 0,00 | 474,25 |
| Nick total | 551,26 | 80,00 | 631,26 |
| Somado | 1.025,51 | 80,00 | 1.105,51 |

O conjunto é ímpar de propósito: R$ 101,01 não divide ao meio, e a sobra de um centavo vai
para quem tem `absorveSobra`. **As duas metades diferem entre si, e isso é correto** — é o
único jeito de os dois totais somarem exatamente o `Somado`. Uma planilha que arredonda as
duas metades para cima cria um centavo que ninguém paga.

A leitura horizontal responde quanto cada pessoa gastou no mês inteiro, dentro e fora da
fatura. A conferência contra a planilha real é na tela, por
[`verificacao-visual.md`](verificacao-visual.md).

**Com reembolso no mês, o `Somado` deixa de fechar com a soma dos totais** — e isso é correto.
A identidade completa é `somado = soma dos totalGeral + soma dos reembolso`; ver a seção 6.

**Nenhum rótulo muda de significado** em relação à planilha: `TOTAL GERAL` continua sendo
pessoal mais metade do conjunto, agora por conta. O número que soma tudo é a célula onde a
linha `TOTAL GERAL` cruza a coluna `Total`.

Parcelas canceladas e lançamentos na lixeira **não entram** em nenhum total.

---

## 5. Fatura e conferência

Uma fatura existe por conta de cartão e competência, e nasce `ABERTA`.

### Conferência

O usuário digita o valor real do extrato do C6. O sistema mostra:

```
diferença = valor real − soma das parcelas
```

Diferença positiva significa que falta lançar algo. Negativa, que sobra lançamento ou que um
valor está maior do que deveria. Zero muda o status para `CONFERIDA`.

A conferência **não altera nenhum lançamento**; ela só aponta. Corrigir é trabalho de quem
está conferindo.

### Trava

Fatura `TRAVADA` é somente-leitura: não aceita novo lançamento na competência, nem edição ou
exclusão de parcela existente, nem correção do valor do extrato. Destravar é uma ação
explícita, registrada na auditoria com quem destravou e quando.

**A trava congela as parcelas do mês travado, e só elas.** Uma operação é recusada se, e somente
se, apagar, gravar ou mudar uma parcela que está numa fatura `TRAVADA`. Parcela que a operação
não alcança não é lida nem escrita, e por isso não pode barrar nada. Olhar o lançamento inteiro
era o defeito de 19/11: com dezembro aberto, lançar e editar respondiam *"Esse mês já está
fechado"* só porque o parcelado também tinha parcela em novembro ou setembro, travados. Linha
que é apenas movida de um pedaço para outro não passa pela barreira, porque não muda valor,
número, competência nem campo exibido.

**A recusa nomeia a parcela, o mês e a conta**, e diz onde destravar. A frase sai de
`descreverTrava`, no domínio, e não é montada na tela:

> A parcela 3 cai em novembro de 2026, e a fatura do C6 desse mês está travada. Destrave-a no
> Resumo de novembro para mudá-la.

Quando várias parcelas batem em meses travados, a frase nomeia a primeira. Abrir a edição de
uma linha cujo mês está travado mostra a frase no topo do painel e desabilita o Salvar, em vez
de deixar digitar e recusar no fim.

**Travar exige o valor do extrato preenchido — e não exige que ele bata.** Decidido; o
`[a confirmar]` que havia aqui propunha não exigir `CONFERIDA`, com o argumento de que exigir
conferência perfeita transformaria a trava em algo que ninguém usa. O argumento vale e foi
respeitado: dá para travar um mês com diferença conhecida e aceita, porque a diferença fica
registrada no próprio valor do extrato. O que não dá é travar um mês que **ninguém olhou** —
travar significa "conferi e fechei".

Os dois gestos pedem confirmação na tela. Travar não é mais perigoso que destravar, mas é
igualmente consequente: deixa o mês inteiro somente-leitura.

**Destravar devolve o status ao que o extrato diz, não a `ABERTA`.** Um mês que batia volta a
`CONFERIDA` ao ser reaberto, porque continua batendo. `ABERTA` significa "ninguém conferiu", e
reabrir não apaga a conferência que houve.

### Os três status, e quem os escreve

| Status | Quem escreve | Quando |
|---|---|---|
| `ABERTA` | o sistema | não há valor de extrato, ou há e não bate com o somado |
| `CONFERIDA` | o sistema | o valor do extrato bate com o somado, exatamente |
| `TRAVADA` | uma pessoa | fechou o mês, com o extrato já registrado |

`CONFERIDA` é automática e **reversível**: corrigir o extrato para um valor que não bate volta
a fatura para `ABERTA`. Sem isso ela ficaria marcada como conferida exibindo uma diferença.

O somado da comparação é sempre calculado no servidor, nunca recebido da tela.

### Contas externas

Não têm fatura nem conferência. **[a confirmar]** A competência de conta externa pode ser
travada junto com o fechamento do mês, para que o passado pare de mudar.

---

## 6. Reembolso de terceiro

Marca o lançamento como algo que alguém de fora vai devolver. Aponta para um **terceiro** do
cadastro e guarda o status.

- **Entra na fatura.** O dinheiro saiu da conta de vocês; ignorar isso quebraria a conferência.
- **Sai dos relatórios de gasto do casal.** Não é gasto de vocês.
- Aparece em "A receber" enquanto estiver pendente.

### O terceiro

Quem vai devolver é um **terceiro**, um cadastro como o da categoria, mas sem cor.

- **O cadastro.** Cada terceiro tem o **nome**, como é exibido (aparado nas pontas, espaços do
  meio reduzidos a um, maiúscula e acento como foram digitados, até 80 caracteres), a **chave** e
  o estado de **arquivado**. A chave é o nome sem acento e sem caixa, e é ela que decide se dois
  nomes são o mesmo terceiro: "Fulana", "fulana" e "  FULÂNA " são um só. Não há cor, porque o
  nome não aparece em gráfico. **Não se exclui um terceiro**: arquivar tira das sugestões do
  painel, e os lançamentos que apontam para ele continuam mostrando o nome.
- **Obrigatório com a marca ligada.** Reembolso sem o nome de quem vai devolver é recusado, no
  painel (*Diga quem vai devolver.*) e no servidor. A exceção é o alcance **só esta**: mudar
  só o valor de uma parcela não exige terceiro, e o pedaço copia o do original, nulo
  inclusive. O mesmo vale para os pedaços que `separar` cria fora do alcance editado.
- **Resolver o nome digitado.** Ao salvar, o servidor procura o nome pela chave, **arquivados
  incluídos**. Achou, usa esse terceiro, e desarquiva se estava arquivado. Não achou, cria o
  terceiro junto com o lançamento, com o nome como digitado. Isso só acontece **depois das
  recusas** da gravação: uma fatura travada que recusa o lançamento não deixa terceiro órfão.
- **Renomear e arquivar** são em Configurações → Terceiros. Renomear muda o nome em todo
  lugar, porque os lançamentos apontam para o terceiro e não guardam o nome. Nome repetido pela
  chave é recusado; corrigir só a grafia do próprio nome é permitido.
- **Desligar a marca** desfaz a ligação com o terceiro, que continua no cadastro.
- **Reembolso antigo sem nome** fica **sem terceiro**: continua válido, abre com o campo vazio e
  cai no grupo *Sem terceiro* do Resumo. Para salvar uma edição dele, o painel pede o nome.

### Onde ele aparece no Resumo

Numa linha própria, **A receber por ‹pessoa›**, dentro da banda *Resultado* — entre os
*Cabe a* e o *Somado*, que é a posição em que ela explica a diferença entre os dois. Fica fora
de `pessoal`, `conjunto`, `metade` e `totalGeral`, e dentro de `somado`.

Isso **muda a identidade contábil** herdada da planilha, onde o `SOMADO` fechava com a soma dos
`TOTAL GERAL` porque reembolso não existia lá:

```
somado = soma dos totalGeral + soma dos reembolso
```

As linhas só aparecem no mês que tem reembolso. Sem reembolso as duas somas coincidem, e duas
linhas vazias permanentes sugeririam uma lacuna que não existe.

Logo abaixo das *A receber por* ficam as linhas **Total de ‹pessoa›**: `Cabe a` mais `A receber
por`, o que a pessoa paga no mês, já que ela desembolsa agora e só depois recebe do terceiro.
Valem a mesma regra, só no mês com reembolso. Com elas a soma por pessoa volta a fechar com o
`Somado`, e a identidade ganha uma segunda forma:

```
somado = soma dos totalComReembolso
```

O cartão da pessoa no Resumo e a faixa do Despesas mostram esse Total como número grande. No
cartão, a conta da linha de baixo ganha *+ R$ X a receber* quando o valor não é zero; sem
reembolso o cartão fica como era. `Cabe a`, `Metade`, `Conjunto` e os gráficos continuam sem
reembolso.

### Parcelado

**Ser reembolso é do lançamento; ter sido devolvido é da parcela.** Um reembolso parcelado é
reembolso em todas as parcelas, de uma vez — a marca está na compra. Mas cada parcela é
devolvida no seu mês: marcar recebida a de outubro não diz nada sobre a de novembro, e
desmarcar uma não desmarca as outras. Ver [`decisoes.md`](decisoes.md).

- **Editar o lançamento preserva o recebido de cada parcela**, pelo número dela, como preserva
  o cancelamento. Corrigir a descrição não faz quem já devolveu voltar a dever
- **Desligar a marca de reembolso apaga o recebido de todas as parcelas**, como apaga o terceiro

Marcar como recebido **não altera valor nenhum, em lugar nenhum**. O lançamento já está fora
do gasto do casal e dentro do `Somado` nos dois estados: ou alguém ainda vai devolver, ou já
devolveu. A marca responde *de quem ainda cobrar*, e nada mais.

**A data do recebimento não é registrada**, ao contrário do que esta seção dizia. Decidido:
dívida aqui é visualização, não contabilidade, e **não persiste para o mês seguinte** — o mês
já é o contexto, e a lista sai de vista quando se vira a página. Guardar a data exigiria uma
coluna nova para informação que ninguém consultaria. Ver [`decisoes.md`](decisoes.md).

### A seção *A receber de terceiros*

Fica no Resumo, logo abaixo da matriz, e lista os reembolsos **daquela competência**: o que
foi, quanto, quem pagou, e um interruptor **Recebido**, **agrupados por terceiro**.

- **Um grupo por terceiro**, em ordem alfabética, com o grupo *Sem terceiro* por último (só se
  houver reembolso antigo sem nome). Cada grupo mostra **quanto está em aberto** e, quando parte
  já foi devolvida, **de quanto**. A segunda linha do item é *pago por ‹quem› no ‹conta›*, sem
  repetir o nome, que já está no grupo.

- **Não aparece em mês sem reembolso.** Sem nada a receber, o `Somado` fecha com a soma dos
  *Cabe a*, e uma seção vazia permanente sugeriria uma lacuna inexistente
- **O item recebido continua na lista**, com a marca ligada e o valor riscado. Sumir perderia o
  registro do mês e tiraria a chance de desfazer um clique errado
- O cabeçalho mostra **quanto ainda está em aberto**, e o total do mês quando os dois diferem
- Um parcelado aparece **uma vez por mês**, com o valor da parcela — o mesmo critério da grade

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
- **Estorno marcado como reembolso** entra na mensagem com o valor negativo e abate do total. Se o
  total em aberto do terceiro der zero ou negativo, o botão continua lá e a mensagem mostra esse
  total: decidido assim, por ser raro, e o número é o mesmo do cabeçalho do grupo.

Marcar passa pelo **lock otimista** como qualquer gravação de lançamento: são duas pessoas no
mesmo mês. Marcar um lançamento que **não é** reembolso é recusado — criaria reembolso pela
porta dos fundos, sem terceiro e sem ninguém ter pedido.

---

## 7. Estornos

Lançamento de valor negativo, para devolução de compra, cashback ou desconto.

- Exige categoria e escopo, como qualquer lançamento.
- Entra na competência calculada a partir da sua data, pela mesma regra dos demais.
- **Não pode ser parcelado.** Estorno parcelado não existe no mundo real; se o estorno vier
  fracionado, são vários estornos. **[a confirmar]**
- Reduz os totais e a fatura, que é justamente o que faz a conferência fechar num mês que
  teve devolução.

---

## 8. Despesas recorrentes

Cadastradas uma vez em **Recorrentes**, na barra lateral, viram lançamento a cada competência —
**quando alguém pede**. Exemplos: assinatura de nuvem, seguro anual parcelado pela seguradora,
mensalidade.

Na tela **Recorrentes**, a lista é separada em seções por pessoa e uma do Conjunto, na ordem das
seções do Despesas. O cabeçalho de cada seção mostra quantas recorrentes **ativas** a pessoa tem e
o total delas por mês — inclusive a que só começa num mês adiante, porque o número é o fixo
cadastrado, e não o de um mês. A desativada continua na seção do dono, no fim e apagada, fora da
contagem e do total. As seções não minimizam.

### Nada nasce sozinho

Ao abrir o Despesas num mês que tem recorrentes ainda não lançadas, aparece uma faixa com a
lista e o total, e o botão **Lançar todas**. Sem o clique, nada é gravado.

A regra original propunha gerar "na primeira vez que alguém abre o mês", e foi trocada — **decidido**.
Para o framework, renderizar a página não é o mesmo que alguém abri-la: ele renderiza de novo
após cada gravação e pode renderizar adiantado a página de um link que ninguém clicou. Gerar
na renderização seria lançar despesa sem ninguém pedir, que é exatamente o lançamento fantasma
que a regra queria evitar. Ver [`decisoes.md`](decisoes.md).

### O que a faixa oferece

Uma recorrente é oferecida numa competência quando está **ativa**, já **começou** (a
competência de início é igual ou anterior), a **conta está ativa**, a fatura dessa conta **não
está travada** naquele mês, e ela **ainda não gerou lançamento** para aquela competência.

- **Não oferece duas vezes.** Cada lançamento gerado guarda a recorrente e a competência de
  origem, e o par é único no banco. Clique duplo, duas pessoas ao mesmo tempo ou voltar no mês
  depois não duplicam.
- **Excluir o lançamento gerado é pular o mês.** Como nada é apagado de verdade, o par de
  origem sobrevive na lixeira e o mês conta como tratado. Restaurar traz o lançamento de volta.
- **Fatura travada não recebe oferta.** Oferecer o clique para o servidor recusar seria pior que
  não oferecer.

### O lançamento gerado

É **normal e editável**, à vista, com parcela única — recorrente **não parcela**, e por isso fica
fora da projeção de "já comprometido", que só conta parcela de compra feita. **Decidido.**

A data segue o dia da cobrança pela regra do cartão: cobrança no dia 15, num cartão que fecha
dia 4, pertence à fatura do mês seguinte — então a recorrente de dezembro é datada de 15 de
novembro, como no extrato. Conta externa usa o dia no próprio mês.

**A data sempre reproduz a competência pela regra de fechamento**, e isso é verificado antes de
gravar: editar um lançamento recalcula o mês a partir da data, e uma data inconsistente o
mudaria de mês na primeira edição. No único canto em que o calendário não fecha — dia 31,
fechamento 30, competência de março, onde a cobrança cairia num fevereiro de 28 dias e entraria
na fatura de fevereiro — a data vira o dia 1 do mês da competência.

### Alterar e encerrar

- Mudar o valor vale para as **próximas** competências; os lançamentos já gerados são cópias
  independentes e não mudam.
- **Encerrar é desativar.** Não há data de fim: "termina em março" se resolve desativando em
  março, e um campo de data de fim seria formulário a mais para algo que quase nunca se sabe de
  antemão. **Decidido.**

---

## 9. Projeção e alerta

Soma das parcelas em aberto por competência futura. Só entram parcelas de lançamentos já
existentes: a projeção mostra **compromisso assumido**, não previsão de gasto.

Recorrentes não entram, pela regra acima. **[a confirmar]**

Um mês futuro cuja soma passe de **R$ 2.000** recebe alerta visual. Com as parcelas atuais
nenhum mês chega lá — setembro é o pico, com R$ 1.100,00 — então o alerta nasce silencioso,
por desenho.

---

## 10. Lixeira e auditoria

### Lixeira

Excluir preenche `deletadoEm`. O registro some das telas e dos totais, mas continua no banco.
Restaurar limpa o campo e devolve o lançamento com todas as suas parcelas.

Retenção indefinida: nada é apagado por prazo. Limpeza definitiva, se um dia for necessária,
é operação manual. **[a confirmar]**

### Auditoria

Registra criação, edição, exclusão, restauração, trava, destrava e conferência, com quem fez,
quando, e o diff em JSON. Não registra leitura.

---

## 11. Edição simultânea

Todo lançamento tem uma `versao`, incrementada a cada gravação. A gravação usa
`WHERE id = ? AND versao = ?`.

Quando não afeta nenhuma linha, alguém alterou o registro no meio do caminho. A tela então
mostra o valor atual, o valor que estava sendo gravado, e quem alterou — e deixa escolher.
**Nunca sobrescreve em silêncio.**

O caso é real e frequente: duas pessoas conferindo a mesma fatura no mesmo domingo.

---

## 12. Importação da planilha

Script de uso único, não é tela.

Lê o CSV exportado da aba do mês e cria os lançamentos com as parcelas restantes já
posicionadas nas competências corretas. Uma linha `6/12` vira um lançamento com as parcelas 7
a 12 geradas para frente, e as parcelas 1 a 6 marcadas como passadas.

A conferência do resultado é o total: se a soma importada não bater com o `FATURA` da
planilha, a importação falhou e deve ser refeita, não corrigida na mão.

## 9. Lixeira

Excluir um lançamento grava `deletadoEm` e **não apaga nada** — invariante 6. As parcelas
continuam no banco, apenas deixam de ser lidas: `PARCELA_VISIVEL` filtra por
`lancamento: { deletadoEm: null }`.

A tela `/lixeira` lista o que foi excluído, **mais recente primeiro, sem filtro de mês**. É a
única tela do sistema que não é de uma competência, porque o que se procura nela é o que
acabou de ser excluído.

Cada item mostra o lançamento inteiro — nunca parcela por parcela — com **a faixa de meses em
que as parcelas caem**. Numa lista que atravessa competências, é o que responde "onde isto
reaparece se eu restaurar".

### Restaurar

Limpa o `deletadoEm` e devolve o lançamento **com as parcelas que ele já tinha**: mesmos
valores, mesmas competências. Não regera nada, porque nada foi apagado.

- Passa pelo **lock otimista**, como qualquer gravação de lançamento
- **É recusado se alguma parcela cair em fatura travada.** Excluir já recusa em mês fechado,
  mas a fatura pode ter sido travada depois da exclusão — e restaurar ali dentro mudaria um
  total que alguém já deu por bom

### A lixeira não esvazia

Não há apagar definitivo, nem expiração automática. **Decisão explícita**, fiel ao invariante 6:
ver [`decisoes.md`](decisoes.md). A lista cresce na velocidade em que duas pessoas excluem
lançamento, que é quase nenhuma.

---

## 13. Busca

A busca fica numa barra do Despesas e procura em **todos os meses e todas as contas** — o filtro
de conta ligado não a restringe. Termo vazio, ou só de espaços, não busca.

Um lançamento corresponde por **texto ou por valor**:

- **Texto:** todas as palavras do termo, em qualquer ordem, aparecem na descrição ou no nome do
  terceiro (o nome do cadastro), sem diferença de acento nem de caixa. Categoria, conta e pessoa não entram.
- **Valor:** se o termo tem forma de valor (`89,90`, `R$ 89,90`, `89`, `1.025,51`), o valor
  exato, **sem sinal**, de uma parcela não cancelada ou do total — a soma de todas as parcelas,
  canceladas inclusive. `89.90`, com ponto, é ambíguo e vale só como texto. Texto com número no
  meio (`uber 89`) não vira valor.

Lançamento na lixeira não aparece. Um resultado por lançamento, do mais recente para o mais
antigo, no máximo 50; havendo mais, a tela diz quantos.

O clique leva ao Despesas com a linha destacada, na competência:

1. que o Despesas estava mostrando, se o lançamento tiver parcela ativa nela;
2. senão, na primeira competência com parcela ativa.

Sem parcela ativa, o resultado aparece sem link. O link vai sem filtro de conta.

---

## 14. Marca de conferido

Cada linha da grade tem uma caixinha, para ir riscando o que já foi lançado enquanto se confere
o extrato. **A caixinha só aparece no modo conferência** (abaixo). É **só visual**:

- A linha marcada fica apagada, com a descrição e o valor riscados. As ações dela continuam
  funcionando.
- **Não muda número nenhum.** Subtotal da seção, Resumo e conferência da fatura ignoram a marca.
- **Não é o pago.** A marca de pago da conta Externa (seção 17) fica no banco e vale para os dois;
  o conferido é de quem está conferindo, e as duas marcas são independentes.
- **Fica guardada no navegador**, e não no banco: sobrevive a recarregar a página e a salvar
  outro lançamento no meio da conferência, mas cada navegador tem as suas marcas.
- **A marca é do lançamento e do número da parcela**, e não do id da parcela, porque editar a
  linha no lugar regera as parcelas com ids novos. Uma edição que divide a compra cria
  lançamento novo para o pedaço editado, e a marca daquele pedaço se perde; desmarcado é o
  estado seguro.
- Desmarcar uma linha é clicar de novo. **Desmarcar uma seção inteira** é o botão
  *Desmarcar (N)* do cabeçalho dela, que aparece quando N linhas da seção estão marcadas.
- O botão desmarca **só as linhas que a seção mostra**: com o filtro no C6, as marcas da Externa
  continuam. Não mexe em outra seção nem em outro mês, e funciona com a seção minimizada.
- **Desmarca na hora**, sem confirmação e sem desfazer. Decisão do usuário.
- Navegador que recusa armazenamento (janela anônima, cota cheia): as marcas valem enquanto a
  página estiver aberta e somem ao recarregar, sem erro.
- **Modo conferência.** A caixinha, o apagado e o riscado da linha conferida e o
  *Desmarcar (N)* só aparecem com o modo ligado, pelo botão *Modo conferência* da barra do
  Despesas. Fora dele a grade não mostra marca nenhuma, mas as marcas continuam guardadas e
  voltam ao ligar o modo.
- Ligado, o botão diz *Sair do modo conferência*. O modo vale para todos os meses e filtros de
  conta, e fica lembrado no navegador até alguém sair dele: recarregar a página ou voltar ao
  Despesas depois não o desliga. Como as marcas, é de cada navegador.

---

## 15. Seções da grade e terceiro na linha

Cada seção do Despesas (Nardy, Nick e Conjunto) tem uma seta ao lado do nome, e clicar em qualquer
ponto do cabeçalho minimiza ou abre — menos no botão Desmarcar (seção 14).

- **Minimizada, o cabeçalho fica**, com a faixa de cor, o nome, a contagem e o subtotal. Somem
  só as linhas.
- **Vale para todos os meses** e continua ao recarregar, até a pessoa abrir de novo. Fica num
  cookie, lido pelo servidor, e cada navegador tem a sua escolha. A grade lê o cookie na hora, e não só o valor que a
  página trouxe, então Voltar e Avançar do navegador mantêm a escolha. Ver [`decisoes.md`](decisoes.md).
- **Quem chega pela busca a uma linha de seção minimizada encontra a seção aberta**, enquanto o
  `?destaque=` estiver na URL. A escolha guardada não muda: trocar de mês solta o destaque e a
  seção volta a ficar minimizada.
- Lançar numa seção minimizada não a abre; a contagem e o subtotal mudam. Filtro por conta e
  busca não interferem.

**Terceiro na linha.** O lançamento de reembolso com terceiro mostra o nome dele, lido do
cadastro, depois da descrição, como `presente 03/10 - Fulana`, com o selo *a receber* ao lado. É só
exibição: a descrição gravada não muda, a linha conferida risca o nome junto, e a descrição longa
continua quebrando em duas linhas, sem reticências. Renomear o terceiro em Configurações muda a linha. Sem terceiro, a linha fica como era.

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

---

## 17. Pago em conta Externa

Cada parcela de lançamento de conta **Externa** pode ser marcada como **paga**. A marca fica no
banco, e a Nardy e o Nick veem a mesma — ao contrário do conferido (seção 14), que fica no
navegador de quem clicou.

- **É da parcela de cada mês**, como o recebido: num boleto parcelado, pagar outubro não marca
  novembro. Numa compra dividida, a marca é da parcela, e todas as partes dela mostram a mesma.
- **Só existe em conta Externa.** No cartão quem se paga é a fatura, e não cada compra: a linha
  de cartão não tem selo nem a troca.
- **Todo lançamento nasce *a pagar*** — pelo formulário, pelas Recorrentes, parcelado ou não.
- **O selo ao lado da descrição só mostra o estado**: *pago* em verde, *a pagar* só com
  contorno. A troca é pelo menu ⋯ da linha, *Marcar como pago* ou *Marcar como a pagar*.
- **Não muda número nenhum.** A despesa conta igual nos dois estados, e não há total do que falta
  pagar.
- **Editar o lançamento preserva o pago de cada parcela**, pelo número dela. Trocar a conta para
  cartão apaga a marca; de cartão para Externa, a parcela nasce *a pagar*. Excluir e restaurar
  mantêm a marca.
- Marcar passa pelo **lock otimista**, como toda gravação de lançamento.
- **O passado nasceu pago:** a migration que criou a marca deu como pagas as parcelas Externas de
  competência anterior a dezembro de 2026.
