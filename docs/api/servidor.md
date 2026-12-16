# Servidor

A ponte entre o domínio e o Postgres, em `src/server/`, mais o modelo de dados de
`prisma/schema.prisma`. Aqui há I/O e não há regra de cálculo: quem calcula é
[`dominio.md`](dominio.md), e as entradas abaixo apontam para lá em vez de repetir a regra. As
gravações de lançamento rodam em `prisma.$transaction`, e a camada inteira está desenhada em
[`arquitetura.md`](../arquitetura.md#camada-2--srcserver).

As gravações devolvem resultado tratável, `{ ok: false, motivo }`, em vez de lançar, e **quem
chama tem que tratar**: recusa engolida como sucesso faz a pessoa achar que salvou. O que lança
é o que a tela não deixa chegar (defeito) ou falha de infraestrutura (banco fora do ar).

## schema.prisma

O modelo de dados. Datas são `String` (`AAAA-MM-DD` e `AAAA-MM`), pelo motivo de
[datas são `String`](../decisoes.md#datas-são-string-não-datetime), e todo dinheiro é inteiro em
centavos. Migrations em `prisma/migrations/`; o Prisma é o 6, fixado
([decisão](../decisoes.md#prisma-6-em-vez-do-7)).

### `Membro`

Cada uma das duas pessoas. `email` é único e é o vínculo com a sessão do Google
([`membroDaSessao`](#membro-da-sessaots)). `cor` é a cor da pessoa nas telas. `ativo` filtra
quem entra no rateio ([`gravarRateio`](#repositorioslancamentots)).

`absorveSobra`: exatamente um membro tem `true`, e é quem fica com o centavo de sobra do rateio
quando o valor é ímpar. O invariante é mantido por
[`definirQuemAbsorveSobra`](#definirquemabsorvesobramembroid-promiseresultadoconfiguracaomembro), e a
razão está em
[a sobra de centavos vai sempre para o mesmo membro](../decisoes.md#a-sobra-de-centavos-vai-sempre-para-o-mesmo-membro).

### `Conta`

De onde saiu o dinheiro. `tipo` é `TipoConta`. `diaFechamento` e `diaVencimento` só existem em
conta `CARTAO` (conta `EXTERNA` não tem fatura, e as duas colunas ficam nulas). `ordem` decide a
posição da coluna no Resumo, e conta nova entra no fim. `ativa` falso tira a conta das opções de
lançamento novo e das recorrentes, e não esconde o histórico.

### `Categoria`

`nome` é único. `cor` é a da categoria nos gráficos e na grade. `arquivada` tira das opções de
lançamento novo sem tocar nos antigos. `icone` existe e não é usado em lugar nenhum.

### `Terceiro`

Quem vai devolver um reembolso. Cadastro próprio, como a categoria, e sem cor; não se exclui,
arquiva-se: `arquivado` tira das sugestões do painel e deixa os lançamentos como estão. Desenho
em [terceiros como cadastro](../specs/2026-12-09-terceiros-como-cadastro-design.md).

`nome` é como se exibe: aparado, com os espaços do meio reduzidos a um. `chave` é o nome sem
acento, sem caixa e sem espaço sobrando, é `@unique`, e é o que decide se dois nomes são o mesmo
terceiro. Calculada por [`chaveDoTerceiro`](dominio.md#terceirots).

### `Lancamento`

A compra ou despesa registrada, uma vez. É a parcela, e não ele, que aparece na grade.

- `valorCentavos` e `origemValor`: o valor digitado, e se ele é por parcela ou o total da
  compra. Com `TOTAL`, a parcela é uma fração dele.
- `dataCompra`: `AAAA-MM-DD`, sem fuso.
- `numeroParcelas`: o total da compra (o 12 de "4/12").
- `parcelaInicial` e `parcelaFinal`: a faixa da compra que **este** lançamento grava, inclusive
  nas duas pontas; `parcelaFinal` nulo é até `numeroParcelas`. Editar ou excluir parte de um
  parcelado divide a faixa em pedaços, cada um um lançamento. Ver
  [trava por parcela](../specs/2026-11-19-trava-por-parcela-design.md) e
  [dividir o lançamento](../decisoes.md#dividir-o-lançamento-e-não-guardar-atributo-por-parcela).
- `escopo` e `membroId`: `PESSOAL` tem dono, `CONJUNTO` não tem e é rateado.
- `meioPagamento`: opcional, e a tela não o grava hoje; só é copiado ao dividir.
- `statusReembolso`: nulo marca "não é reembolso"; se não nulo, é um reembolso, e o valor
  gravado é sempre `PENDENTE`. Se já devolveram é por **parcela** (`Parcela.reembolsoRecebido`):
  um parcelado se devolve mês a mês. `RECEBIDO` é legado e ficou no enum de propósito: não grave
  nem leia. Ver
  [ser reembolso é do lançamento](../decisoes.md#ser-reembolso-é-do-lançamento-ter-sido-devolvido-é-da-parcela).
- `terceiroId`: quem vai devolver, e só sobrevive junto com `statusReembolso`: desligar a marca
  apaga o terceiro, porque deixar a ligação gravada produziria um lançamento comum apontando
  para quem devia, que reapareceria do nada se alguém religasse a marca.
- Na compra **dividida** (com `partes`), `statusReembolso` e `terceiroId` ficam nulos: quem é
  reembolso são as partes de terceiros. `escopo` e `membroId` dizem **quem adiantou** o dinheiro
  delas; numa divisão só do casal, a gravação grava `CONJUNTO`.
- `versao`: o lock otimista; toda gravação faz `WHERE versao = ?` e soma 1.
- `deletadoEm`: nada é apagado de verdade; a lixeira é `deletadoEm` preenchido.
- `recorrenteId` e `competenciaRecorrente`: de qual recorrente e de qual competência este
  lançamento nasceu; os dois são nulos em lançamento digitado à mão. O par é **único** e é a
  trava que impede a mesma recorrente de gerar dois lançamentos no mesmo mês, seja por clique
  duplo, por duas pessoas ao mesmo tempo ou por voltar ao mês depois. Como nada é apagado de
  verdade, o par sobrevive à exclusão, e é assim que excluir o lançamento gerado vira "pular
  este mês". O Postgres trata `NULL` como distinto em índice único, então o lançamento comum
  não é afetado. Ver [a trava contra duplicata é o índice](../decisoes.md#a-trava-contra-duplicata-é-o-índice-não-a-triagem).

### `Recorrente`

Despesa que se repete todo mês: assinatura, seguro, mensalidade. Não gera nada sozinha: a faixa
do Despesas oferece, e alguém clica
([decisão](../decisoes.md#recorrente-vira-lançamento-por-clique-não-por-abrir-o-mês)).
`diaDoMes` é o dia da cobrança, e `competenciaInicio` (`AAAA-MM`) é a primeira competência em
que ela vale. Sem `dataFim`: encerrar é desativar (`ativa`). Sem parcelamento: é uma cobrança
por mês, e por isso fica fora da projeção de "já comprometido".

### `Parcela`

A fração de um lançamento que cai numa competência (`AAAA-MM`). `numero` é a chave estável da
parcela dentro do lançamento, e o par `(lancamentoId, numero)` é único; o `id` muda a cada
edição, porque as parcelas são recriadas. Apagar o lançamento apaga as parcelas (`Cascade`).

`cancelada` é a quitação antecipada: a parcela não soma e não ressuscita ao editar.
`reembolsoRecebido` só tem sentido em lançamento de reembolso: o terceiro já devolveu **esta**
parcela, e isso não muda valor nenhum
([regras de negócio](../regras-de-negocio.md#6-reembolso-de-terceiro)).

`pago` só tem sentido em conta Externa: a parcela daquele mês já foi paga. Nasce `false`, inclusive
pela recorrente, e não muda valor nenhum. Em cartão fica `false` e não é lido: quem se paga é a
fatura. A migration que a criou marcou como pagas as parcelas Externas anteriores a `2026-12`
([design](../specs/2026-12-16-pago-em-conta-externa-design.md)).

### `Rateio`

A cota de cada membro num lançamento `CONJUNTO`: só o `percentual` é gravado (50/50 por padrão).
O valor de cada cota é calculado por [`ratear`](dominio.md#ratearvalorcentavos-pesos-cota) na
leitura, sobre o valor **da parcela**
([decisão](../decisoes.md#o-rateio-é-calculado-sobre-o-valor-da-parcela)). `percentual` é o
único `Float` do schema e não é dinheiro. O par `(lancamentoId, membroId)` é único.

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

### `Fatura`

A linha que guarda o que a conferência e a trava precisam por conta e competência; o par
`(contaId, competencia)` é único. `valorRealCentavos` é o valor do extrato, nulo até alguém
conferir. `dataFechamento` e `dataVencimento` são `AAAA-MM-DD`. `status` é `StatusFatura`.
`travadaEm` e `travadaPorMembroId` só existem enquanto está `TRAVADA`. A soma das parcelas não
mora aqui: é calculada na hora.

### `Auditoria`

Quem fez o que. `tabela` e `registroId` dizem o registro, `acao` diz o gesto (hoje `TRAVAR` e
`DESTRAVAR`, de `Fatura`), `membroId` é nulo quando a sessão não resolveu um membro, e `diff` é
o antes e o depois em JSON. Ver
[a tabela `Auditoria`](../decisoes.md#a-tabela-auditoria-começou-a-ser-usada-por-travar-e-destravar).

### `TipoConta`

`CARTAO` tem fechamento, vencimento e fatura. `EXTERNA` é pix, débito, boleto e dinheiro, sem
fatura.

### `MeioPagamento`

`PIX`, `DEBITO`, `BOLETO`, `DINHEIRO`. Só existe em `Lancamento.meioPagamento`, hoje sem uso na
tela.

### `EscopoLancamento`

`PESSOAL` (de Nardy ou de Nick) ou `CONJUNTO` (rateado).

### `OrigemValor`

`POR_PARCELA`: o valor digitado é o de cada parcela. `TOTAL`: é o da compra, e o parcelamento o
reparte ([`gerarParcelas`](dominio.md#gerarparcelasentrada-faixa-parcelagerada)).

### `StatusFatura`

`ABERTA`, `CONFERIDA` e `TRAVADA`. Quem escreve cada um está em
[os três status](../regras-de-negocio.md#os-três-status-e-quem-os-escreve): `ABERTA` e
`CONFERIDA` são automáticos, pelo extrato contra o somado, e `TRAVADA` é gesto humano.

### `StatusReembolso`

`PENDENTE` e `RECEBIDO`. `RECEBIDO` é legado: não grave nem leia. Devolvido é por parcela
(`Parcela.reembolsoRecebido`).

## auth.ts

Auth.js v5 com o provider Google, sessão em JWT e sem tabela de auth no banco; a página de
entrada é `/entrar`. O callback `signIn` delega a [`loginPermitido`](#auth-regrasts) com a
allowlist de `EMAILS_AUTORIZADOS`, e o `authorized` libera quem tem usuário na sessão, que é o
que o middleware consulta.

### `handlers`, `auth()`, `signIn`, `signOut`

As quatro saídas do `NextAuth(...)`. `handlers` serve a rota da API de autenticação, `auth()`
lê a sessão no servidor (e é o que cada action chama), e `signIn` e `signOut` abrem e fecham a
sessão. Por que `authorized` importa para o middleware: ver a armadilha 4 em
[`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam).

## auth-regras.ts

A regra de acesso, **fora** do Auth.js de propósito, para ser testável sem browser. Duas funções
puras.

### `emailAutorizado(email, lista): boolean`

Confere um e-mail contra a allowlist, que é uma lista separada por vírgulas.

- **Regra:** ignora caixa e espaços nos dois lados. E-mail ausente recusa, e **lista vazia
  recusa todo mundo**.

### `loginPermitido(perfil, lista): boolean`

Decide se um login com Google pode prosseguir.

- **Regra:** exige `email_verified === true` antes de conferir a allowlist. Perfil ausente
  recusa.
- **Por quê:** a ausência do dado recusa, nunca libera, na mesma lógica da lista vazia. Ver
  [e-mail verificado antes da allowlist](../decisoes.md#e-mail-verificado-antes-da-allowlist).

## db.ts

### `prisma: PrismaClient`

O cliente Prisma singleton, guardado em `globalThis` fora de produção. Evita esgotar conexão
no hot reload, que recriaria o cliente a cada recarga do módulo.

## membro-da-sessao.ts

A tradução entre a identidade do provedor e a do sistema. Fica em `src/server/` e não em
`repositorios/` porque não é dado de domínio.

### `membroDaSessao(): Promise<string | null>`

O id do `Membro` de quem está logado, ou `null`.

- **Regra:** o vínculo é o e-mail: a sessão traz o do Google, e `Membro.email` é único. O
  e-mail é comparado aparado e em minúsculas. O seed já gravou os dois e-mails da allowlist,
  então na prática sempre resolve.
- **Por quê:** devolve `null` em vez de lançar, porque a action que precisa disso (travar
  fatura) não deve falhar por não saber de quem foi o gesto: o nome fica ausente na auditoria,
  e a trava continua valendo.

## repositorios/terceiro.ts

Resolve o nome digitado num terceiro do cadastro. Os dois helpers recebem o cliente da
transação do lançamento, para o terceiro nascer junto com ele, ou não nascer. Regra do nome e da
chave em [`terceiro.ts`](dominio.md#terceirots).

Tipos: `TerceiroGravado`, que é `{ id, nome }`.

### `resolverTerceiro(db, nome): Promise<TerceiroGravado>`

O terceiro de um nome digitado: o que já existe com a mesma chave, ou um novo, com o nome
aparado.

- **Regra:** se o existente estava arquivado, é **desarquivado**, porque alguém acabou de usá-lo.
  O nome do existente não é reescrito.
- **Por quê:** um `upsert` pela chave, e não "procura, e cria se não achou". Com duas pessoas
  salvando o mesmo nome novo ao mesmo tempo, a segunda criação violaria a chave única, e dentro
  de uma transação do Postgres a violação aborta a transação inteira, sem como capturar e reler,
  como `configuracao.ts` faz fora de transação. O Prisma executa o `upsert` como
  `INSERT ... ON CONFLICT`, atômico no banco. Ver
  [o terceiro se resolve por `upsert`](../decisoes.md#o-terceiro-se-resolve-por-upsert-e-não-por-procura-e-criação)
  e a armadilha 29 em [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam).
- **Lança:** `Terceiro sem nome` quando a chave do nome sai vazia.

### `acharTerceiro(db, nome): Promise<TerceiroGravado | null>`

O terceiro que já existe com a chave do nome, **sem criar nem desarquivar nada**.

- **Regra:** `null` quando o nome é novo ou vazio. A edição usa para saber se salvar mudaria
  alguma coisa antes de decidir escrever.

## repositorios/lancamento.ts

As cinco gravações de lançamento, todas em `prisma.$transaction`, todas com lock otimista no
original. Desenho em
[trava por parcela](../specs/2026-11-19-trava-por-parcela-design.md) e, para as regras,
[parcelamento](../regras-de-negocio.md#2-parcelamento),
[editar parte de um parcelado](../regras-de-negocio.md#editar-parte-de-um-parcelado) e
[edição simultânea](../regras-de-negocio.md#11-edição-simultânea).

Três coisas valem para as gravações:

- **O cliente da transação.** Todo helper do módulo recebe um `ClienteBanco` em vez de fechar
  sobre o `prisma` global, e é o que permite a mesma função servir dentro e fora da transação.
  Quem acrescentar gravação ali tem que passar o `tx` adiante: o `prisma` global dentro da
  transação escreve por fora dela, e o rollback não alcança o que foi escrito assim. Uma falha
  no meio da edição, entre `gravarParcelas` e `gravarRateio`, deixava um lançamento sem
  parcela nenhuma: ele sumia da grade e continuava no banco.
- **A barreira olha parcelas, não lançamentos.** `travaEntre` recebe só as parcelas que a
  operação apaga, grava ou muda, e devolve a primeira que cai em fatura `TRAVADA` da conta (com
  o nome dela) ou `null`, via [`acharTrava`](dominio.md#travats). A fatura trava parcela, e não
  lançamento: quando a barreira olhava o lançamento inteiro, travar novembro impedia editar
  dezembro de todo parcelado que passasse por novembro, e a recusa dizia "esse mês" sem dizer
  qual. A recusa carrega só os quatro campos de `Trava`: a parcela achada pode ser uma linha
  inteira do Prisma, e o resultado viaja até a tela. A conferência fica **dentro** da transação: fora, a outra pessoa trava a fatura entre a
  conferência e a escrita. A frase da recusa sai de [`descreverTrava`](dominio.md#descrevertravatrava-string).
- **Dividir não passa pela barreira.** `separar` cria o lançamento do pedaço com os mesmos campos
  e **move** as linhas da faixa, trocando só o `lancamentoId`: id, número, valor e competência
  ficam, então nada do que a fatura mostra muda. Com `deletadoEm` preenchido é a exclusão de um
  pedaço, que nasce na lixeira. Copia também as partes, com a mesma ordem. Leva junto o recebido de cada parte
  nas parcelas que move. A marca de recorrente não é copiada, porque o par é único no
  banco e copiá-la derrubaria a transação. Ver
  [linha movida não passa pela barreira](../decisoes.md#linha-movida-não-passa-pela-barreira).

Tipos: `RecusaTravada`, `RecusaTotal`, `ResultadoEdicao`, `ResultadoCriacao`. `RecusaTravada` é
`{ ok: false, motivo: 'FATURA_TRAVADA', travada }`, com a parcela, o mês e a conta que recusaram
(`Trava`, de [`trava.ts`](dominio.md#travats)). `RecusaTotal` é
`{ ok: false, motivo: 'TOTAL_INVALIDO', minimo, maximo }`, só de editar. `ResultadoCriacao` é
`{ ok: true, id } | RecusaTravada`, e `ResultadoEdicao` é `ResultadoGravacao | RecusaTotal`.

### `EntradaLancamento`

O que a tela manda para criar e editar.

- `descricao`, `valorCentavos`, `origemValor`, `dataCompra`, `numeroParcelas`, `escopo`,
  `contaId`, `categoriaId`: os campos do lançamento, como no [schema](#lancamento).
- `membroId`: só vale em `PESSOAL`; em `CONJUNTO` é descartado.
- `competenciaManual`: a competência base (a da parcela 1), quando a pessoa escolheu a Fatura
  em vez de deixá-la sair da data. Sem ela, a competência sai da data e da conta.
- `parcelaInicial`: a primeira parcela que o lançamento grava; padrão 1. É para lançar a compra
  antiga que só agora apareceu: com 3 de 6, grava as parcelas 3 a 6, e a 1 e a 2 não existem.
  Só `criarLancamento` lê; na edição, a faixa vem do próprio lançamento.
- `ehReembolso`: alguém de fora vai devolver. Fica na fatura e sai do gasto do casal.
- `terceiroNome`: quem vai devolver, como a pessoa digitou. Obrigatório com `ehReembolso`; a
  gravação o resolve num terceiro do cadastro, criando-o se o nome é novo
  ([`resolverTerceiro`](#resolverterceirodb-nome-promiseterceirogravado)). Sem `ehReembolso`, é
  ignorado.
- `partes`: a divisão da compra, como o painel manda
  ([`ParteDigitada`](dominio.md#destinodaparte-partedigitada-partedacompra-quemadiantou)). Com
  partes, `ehReembolso` e `terceiroNome` são ignorados, e `escopo` e `membroId` dizem quem
  adiantou; sem parte de terceiro, a gravação grava `CONJUNTO`. Recorrente não manda partes.
- `recorrenteId` e `competenciaRecorrente`: a recorrente e a competência de onde o lançamento
  nasceu. Só `lancarRecorrentes` preenche, e o esquema da action não tem estes campos, então a
  tela não consegue forjar a marca. Vão no **mesmo** `create`, nunca num update depois: entre os
  dois passos o lançamento existiria sem marca, a recorrente continuaria pendente, e um segundo
  clique a geraria de novo. Só entram juntos: marca pela metade não identifica nada, e o índice
  único é sobre o par.

### `ResultadoGravacao`

`{ ok: true } | RecusaTravada | { ok: false, motivo: 'CONFLITO', atual? }`. No conflito, `atual`
é o registro como está agora (ou `null`, se não existe), para a tela mostrar. `CONFLITO` é a
versão que não bate, o lançamento que não existe ou que está na lixeira (fora o restaurar, que
quer justamente o da lixeira).

### `criarLancamento(entrada): Promise<ResultadoCriacao>`

Cria o lançamento, as parcelas, as partes (numa compra dividida) e o rateio, que sai em `CONJUNTO` e também quando alguma parte é Conjunto.

- **Regra:** grava exatamente as parcelas da faixa `parcelaInicial` a `numeroParcelas`; as de
  antes não existem e por isso não passam pela barreira. A competência base vem de
  `competenciaManual`, ou, sem ela, da data e da conta: cartão pelo dia de fechamento
  ([`competenciaDeCartao`](dominio.md#competenciats)), externa pelo mês do pagamento. O rateio é
  50/50 entre os membros ativos, na ordem de `criadoEm`. `membroId` só vale em `PESSOAL`. Com
  `ehReembolso`, o status é `PENDENTE` e o terceiro é resolvido **depois** das recusas, para uma
  fatura travada não deixar terceiro órfão no cadastro. Com `partes`, valida primeiro, por
  [`validarPartes`](dominio.md#validarpartespartes-valorcentavos-adiantou-string--null), e
  resolve o terceiro de cada parte pela chave, com *upsert*, só depois da barreira, como o
  terceiro do reembolso. Grava as partes na ordem recebida e o rateio 50/50 quando quem adiantou,
  ou alguma parte, é Conjunto.
- **Por quê:** a criação não lê nem apaga parcela nenhuma, porque um lançamento que acabou de
  nascer não tem filho; cada ida ao Neon custa uns 45 ms, e foi isso que cortou a criação de 10
  consultas para 6. Ver
  [criar lançamento não apaga filho que não existe](../decisoes.md#criar-lançamento-não-apaga-filho-que-não-existe).
- **Recusa:** `FATURA_TRAVADA`, se alguma parcela a gravar cai em fatura travada da conta.
- **Lança:** `Conta de cartao sem dia de fechamento: <nome>`, para cartão sem fechamento (sem
  `competenciaManual`);
  `Reembolso sem terceiro: diga quem vai devolver.`, para reembolso sem nome; a frase de
  `validarPartes`, e `Recorrente nao gera compra dividida.`; o painel confere antes, então do
  servidor é a defesa; e o erro do Prisma para conta inexistente.

### `editarLancamento(id, versao, entrada, alcance = 'TODAS', numero?): Promise<ResultadoEdicao>`

Edita um lançamento inteiro, ou só parte de um parcelado.

- **Regra:** `alcance` e `numero` dizem o que a pessoa escolheu, a partir da parcela clicada
  (`numero` omitido é a primeira da faixa); [`planejarDivisao`](dominio.md#planejardivisaofaixa-numero-alcance-planodedivisao)
  decide o que fazer. `NO_LUGAR` reescreve o lançamento: os campos, a faixa, as parcelas e o
  rateio. `DIVIDIR` **parte** o lançamento: o original fica com as parcelas de antes (e a
  versão sobe), as de depois viram um lançamento separado, e o alcance vira um lançamento novo
  com a entrada nova e as parcelas regeradas. É isso que deixa editar dezembro com novembro
  travado. As marcas de cada parcela (`cancelada`, `reembolsoRecebido` e `pago`) são preservadas pelo
  número, e `reembolsoRecebido` some ao desligar o reembolso, como some o terceiro (dividir um
  reembolso o leva para a parte, como descrito adiante). As partes são
  da compra e seguem os três alcances: *todas* troca as partes; *esta e as seguintes* dá ao
  pedaço novo as partes novas e deixa as antigas no anterior; *só esta* não lê as partes
  digitadas: usa as do original, escaladas ao valor novo por
  [`escalarPartes`](dominio.md#escalarpartespartes-valorcentavos-partedigitada), sem resolver
  nome. Salvar sem mudança compara também as partes, com o terceiro procurado sem criar. **O recebido acompanha o terceiro e o número da parcela.**
  Continua o recebido de quem continua na compra, e sai o de quem saiu. Dividir um reembolso leva
  o recebido de cada parcela para a parte do mesmo terceiro, e desfazer a divisão o traz de volta
  para a parcela. O reembolso que segue inteiro guarda o recebido mesmo trocando o terceiro, como
  antes das partes.
- **"Só esta":** a tela só pode mudar o valor. Todo o resto vem do original, a Fatura inclusive
  (recalculada da própria linha), e o terceiro é o do original, nulo inclusive; assim a tela não
  forja outra mudança mandando campos a mais, e exigir o nome travaria o valor de um reembolso
  antigo.
- **Regra, do pago:** só segue quando a conta **nova** é Externa. Trocar para cartão apaga o pago
  das parcelas regeradas; de cartão para Externa, elas nascem *a pagar*. O pedaço que `separar`
  leva sem editar mantém a marca, porque leva as próprias parcelas.
- **Salvar sem mudar:** quando dividiria e a divisão não mudaria nada (os campos que
  `camposGravaveis` escreveria, a faixa e as linhas, número a número, em valor e mês, são os de
  hoje), devolve `{ ok: true }` sem escrever e sem gastar a versão, antes da barreira. Dividir
  não tem volta, e sem isso abrir uma parcela do meio e salvar deixava três lançamentos. Em
  `NO_LUGAR` continua regravando, como sempre: ali não há pedaço que nasça. O terceiro é só
  *previsto* ([`acharTerceiro`](#acharterceirodb-nome-promiseterceirogravado--null), sem criar
  nada): nome novo conta como mudança. Ver
  [salvar sem mudar nada não divide](../decisoes.md#salvar-sem-mudar-nada-não-divide).
- **A barreira** olha as linhas que saem (as do alcance, onde estão hoje, com a conta de hoje) e
  as que entram (para onde a edição as leva, com a conta nova). Linha movida para o pedaço de
  depois não muda nada que a fatura mostre e não passa por ela.
- **Por quê:** só o alcance que chega à última parcela da compra muda o total
  ([`limitesDeParcelas`](dominio.md#limitesdeparcelasalcance-totalantigo-limitesdeparcelas)), o
  que impede os pedaços de se sobreporem (armadilha 25 em
  [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam)). O total fora dos limites
  volta como recusa, e não como exceção, porque uma tela velha pode mandá-lo e o `throw` virava
  um 500 sem dizer o que estava errado; a conferência vem antes de qualquer escrita, então não
  há o que desfazer. O lock otimista vale nos dois caminhos, porque a leitura do começo pode ter
  envelhecido. Um conflito de versão no `updateMany` ainda pode deixar um terceiro novo no
  cadastro: é a corrida rara entre a leitura e a escrita, e a nova tentativa o reutiliza.
- **Recusa:** `CONFLITO` (não existe, está na lixeira, a versão não bate, ou outra pessoa
  gravou entre a leitura e a escrita); `TOTAL_INVALIDO`, com `minimo` e `maximo`;
  `FATURA_TRAVADA`, para parcela que sai ou que entra.
- **Lança:** `Lancamento com valor total so se edita inteiro`, ao dividir um lançamento
  `TOTAL` (a tela não oferece, e aqui é a defesa: com valor `TOTAL` o campo mostra o total da
  compra, e "o valor desta parcela" não tem leitura honesta); `Lancamento <id> nao tem parcela
  <n>`, em "só esta" com número inexistente; `Reembolso sem terceiro: diga quem vai devolver.`;
  e os erros de conta da criação.

### `excluirLancamento(id, versao, alcance = 'TODAS', numero?): Promise<ResultadoGravacao>`

Manda para a lixeira um lançamento inteiro, ou só parte de um parcelado.

- **Regra:** `NO_LUGAR` preenche `deletadoEm` e sobe a versão. `DIVIDIR` encolhe o original, move
  as parcelas de depois para um lançamento vivo e as do alcance para um lançamento que **nasce
  excluído**; a lixeira o restaura como qualquer outro. A barreira olha só as linhas que saem
  dos meses. Excluir e restaurar levam a compra inteira, com as partes e o recebido de cada
  parte.
- **Recusa:** `CONFLITO` e `FATURA_TRAVADA`.

### `marcarReembolso(id, versao, numero, recebido, parteId?): Promise<ResultadoMarca>`

`ResultadoMarca` é `{ ok: true, versao }`, a recusa de conflito ou de fatura, ou `{ ok: false, motivo: 'NAO_E_REEMBOLSO' }`.

Liga ou desliga a marca de "já devolveram" numa parcela de reembolso.

- **Regra:** por parcela, e não por lançamento. Um parcelado se devolve mês a mês: quando a marca
  era do lançamento, receber outubro marcava novembro junto. `numero` é a chave estável da
  parcela, porque o `id` muda a cada edição. **Não altera valor nenhum:** o lançamento já está
  fora do gasto do casal e dentro do Somado nos dois estados; a marca só responde de quem ainda
  cobrar. Por isso não passa pela barreira de fatura travada.
- **Retorno:** no sucesso, `versao` é a versão nova do lançamento (a recebida mais 1). As partes de
  uma compra dividem a versão; quem marca a próxima parte precisa mandar esta, e não a da leitura.
- **Regra, com `parteId`:** marca a parte de terceiro de uma compra dividida, numa tabela
  própria (`ParteRecebida`): Fulana devolver não marca Beltrana. O lock é o mesmo, o do
  lançamento. Parte de outro destino é `NAO_E_REEMBOLSO`; parte que não existe mais (a outra
  pessoa editou as partes, que ganham id novo) é `CONFLITO`.
- **Por quê:** o lock otimista continua sendo o do **lançamento**, como em toda gravação dele:
  duas pessoas marcando ao mesmo tempo não podem se sobrescrever em silêncio. Lock e marca vão
  na mesma transação, e separados uma parcela inexistente gastaria a versão sem marcar nada.
  Ver [ter sido devolvido é da parcela](../decisoes.md#ser-reembolso-é-do-lançamento-ter-sido-devolvido-é-da-parcela).
- **Recusa:** `NAO_E_REEMBOLSO`, para lançamento comum (marcar como recebido o que ninguém deve
  seria criar reembolso pela porta dos fundos, sem devedor e sem a pessoa ter pedido);
  `CONFLITO`, com `atual`.
- **Lança:** `Lancamento <id> nao tem parcela <n>`. A tela só oferece parcela que existe, então é
  defeito, não conflito, e o `throw` desfaz o incremento da versão junto.

### `marcarPago(id, versao, numero, pago): Promise<ResultadoPago>`

`ResultadoPago` é `{ ok: true, versao }`, a recusa de conflito, ou `{ ok: false, motivo: 'NAO_E_EXTERNA' }`.

Liga ou desliga a marca de pago numa parcela de lançamento de conta Externa.

- **Regra:** por parcela, como o recebido: num boleto parcelado, pagar outubro não marca novembro.
  Numa compra dividida a marca é da parcela, e vale para todas as partes dela. **Não altera valor
  nenhum**, e não consulta trava: a trava é da fatura, e conta Externa não tem fatura.
- **Retorno:** no sucesso, `versao` é a versão nova do lançamento (a recebida mais 1).
- **Por quê:** o lock é o do lançamento, como em toda gravação dele, e lock e marca vão na mesma
  transação. O tipo da conta é lido antes do lock sem risco: trocar a conta exige editar, editar
  sobe a versão e o `updateMany` com a versão lida falha, e o tipo de uma conta não se edita.
  Nenhuma parcela de cartão tem `pago` verdadeiro, porque `marcarPago` recusa cartão e a migration
  só marcou Externa, e por isso a edição olha só a conta nova para levar o pago.
  Ver [o pago é da parcela](../decisoes.md#o-pago-é-da-parcela-e-só-em-conta-externa).
- **Recusa:** `NAO_E_EXTERNA`, para lançamento de cartão, sem mudar nada; `CONFLITO`, com `atual`,
  para versão velha ou lançamento na lixeira.
- **Lança:** `Lancamento <id> nao tem parcela <n>`, que é defeito da tela, e o `throw` desfaz o
  incremento da versão junto.

### `restaurarLancamento(id, versao): Promise<ResultadoGravacao>`

Tira um lançamento da lixeira, com as parcelas que ele já tinha.

- **Regra:** par de `excluirLancamento`: aquela grava `deletadoEm`, esta limpa e sobe a versão.
  As parcelas nunca saíram do banco, então restaurar não recalcula valor nem competência, e um
  parcelado volta exatamente onde estava. O alvo é justamente o que está na lixeira.
- **Por quê:** a barreira de fatura travada é verificada **de novo** aqui, e esse é o ponto não
  óbvio. Excluir já recusa quando há parcela em mês fechado, então nada na lixeira foi excluído
  de um mês travado, mas a fatura pode ter sido travada **depois**. Restaurar ali dentro
  devolveria uma parcela para um mês que alguém já conferiu e fechou, mudando um total dado por
  bom. Na transação, pelo mesmo motivo das outras gravações.
- **Recusa:** `FATURA_TRAVADA`, se qualquer parcela dele está em fatura travada; `CONFLITO`.

## repositorios/resumo.ts

As leituras do mês: o que alimenta o Resumo e a grade do Despesas. Todas descartam parcela
`cancelada` e parcela de lançamento na lixeira. Telas em
[`arquitetura.md`](../arquitetura.md#repositórios--leitura-e-gravação).

### `LinhaGrade`

Uma parcela na grade do mês, ou, numa compra dividida, **uma parte de uma parcela**. **A grade
mostra parcela, nunca lançamento** ([decisão](../decisoes.md#a-grade-mostra-parcela-nunca-lançamento)).

- `chaveDaLinha` é única na grade: o `parcelaId` na compra sem divisão, `parcelaId:parteId` na
  dividida, onde várias linhas têm a mesma parcela. É a chave do React, do botão ⋯ da linha e do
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
- `pago` é a marca de pago da parcela, só em conta Externa; `null` em conta de cartão, onde não
  existe. Numa compra dividida, todas as partes da mesma parcela trazem a mesma.

### `ParteDaDivisao`, `DivisaoDaCompra`

Tipos. `ParteDaDivisao` é uma parte gravada como a tela a lê: id, destino, membro, terceiro (id
e nome do cadastro) e o valor **da parte** (o digitado, não a fatia). `DivisaoDaCompra` é o
escopo e o membro do lançamento, que dizem quem adiantou, e as partes na ordem gravada.

### `carregarParcelasDaCompetencia(competencia): Promise<ParcelaResumo[]>`

As parcelas do mês no formato que [`calcularResumo`](dominio.md#totaists) consome.

- **Regra:** `ehReembolso` é `statusReembolso !== null`: ser reembolso tira do gasto do casal,
  devolvida a parcela ou não; receber só encerra a cobrança daquele mês. Em `PESSOAL`, a linha
  leva o `membroId` (a chave só existe se há valor). Em `CONJUNTO`, as `cotas` saem de
  [`ratear`](dominio.md#ratearvalorcentavos-pesos-cota) **sobre o valor da parcela**, e não do
  lançamento: um parcelado de conjunto rateia 101,01 por mês, não o total da compra.
- **Por quê:** o rateio vem ordenado com quem absorve a sobra na frente
  (`absorveSobra desc`), porque `ratear` joga o resto de centavos no primeiro peso; o desempate
  por `criadoEm` só entra se nenhum membro, ou mais de um, tiver `absorveSobra` (por engano ou
  num banco recém-criado), e sem ele a ordem volta a depender do Postgres. O status é por **lançamento**, e não por parcela: um
  reembolso parcelado é reembolso em todas as parcelas dele. Ver
  [o rateio é calculado sobre o valor da parcela](../decisoes.md#o-rateio-é-calculado-sobre-o-valor-da-parcela)
  e [a sobra de centavos](../decisoes.md#a-sobra-de-centavos-vai-sempre-para-o-mesmo-membro).
- **Regra:** cada parcela passa por
  [`itensDoResumo`](dominio.md#itensdoresumocompra-valorparcela-parcelaresumo): a compra dividida
  entra como um item por parte, com a fatia.

### `carregarLinhasDaGrade(competencia, contaId?): Promise<LinhaGrade[]>`

As linhas da grade do mês, da compra mais antiga para a mais nova e, na mesma compra, por
número de parcela.

- **Regra:** com `contaId`, só as dessa conta. `terceiroNome` só vem em reembolso: o código
  velho podia desligar a marca e deixar o id do terceiro gravado.
- **Regra:** a compra dividida dá uma linha por parte em cada parcela, na ordem das partes, pelo
  [`desdobrarParcela`](dominio.md#desdobrarparcelavalorparcela-partes-adiantou-itemdaparcelap).

### `LinhaAReceber`

Um reembolso que cai no mês, para a seção *A receber de terceiros*.

- `valorCentavos` é o valor **da parcela**, e não o do lançamento: é o que cai neste mês.
- `dataCompra` é a data da compra (`AAAA-MM-DD`), a do lançamento, igual em todas as parcelas: é
  o que a mensagem de cobrança mostra em cada item.
- `membroNome` é quem pagou, `null` em conjunto. `terceiroId` e `terceiroNome` são o terceiro que
  vai devolver, `null` em reembolso antigo sem terceiro.
- `recebido` é se já devolveram **esta** parcela; num parcelado, cada mês tem o seu.
- `parteId` é a parte de terceiro desta linha, numa compra dividida (`null` sem divisão); é com
  ele que a marca de recebido vai para a parte certa. Nela, `valorCentavos` é a **fatia** da
  parte, e `parcelaValorCentavos`, a parcela inteira, que a segunda linha mostra como *parte de
  R$ X*.
- Na parte de terceiro, `escopo` e `membroNome` são os de **quem adiantou**.

### `carregarReembolsosDaCompetencia(competencia): Promise<LinhaAReceber[]>`

Os reembolsos de terceiro que caem nesta competência.

- **Regra:** traz a parcela devolvida e a em aberto. A devolvida continua na lista, com a marca
  ligada. `recebido` não muda número nenhum: o valor está fora do gasto do casal e dentro do
  Somado nos dois estados.
- **Por quê:** consulta própria, e não `carregarLinhasDaGrade` filtrada depois, porque aquela
  traz o mês inteiro (dezenas de linhas com categoria, conta e membro) para a tela ficar com duas
  ou três; o `where` no banco custa uma ida só. A devolvida não some para não perder o registro
  do mês nem a chance de desfazer um clique errado. O `recebido` vem da **parcela**: lido do
  lançamento, receber outubro aparecia como recebido em todos os meses do parcelado. Ver
  [a seção *A receber*](../decisoes.md#a-seção-a-receber-não-guarda-data-e-não-atravessa-meses).
- **Regra:** traz também a compra dividida que tem parte de terceiro, uma linha por parte de
  terceiro, com o recebido daquela parte naquela parcela (`ParteRecebida`).

## repositorios/fatura.ts

A conferência do extrato e a trava, por conta e competência. A soma das parcelas é a mesma do
`Somado` do Resumo, e quem confere e quem grava somam do mesmo lugar, porque o status é decidido
no servidor, nunca pelo que a tela manda. O `Somado` inclui reembolso: ele é a fatura, e o
dinheiro saiu da conta. Regras em
[fatura e conferência](../regras-de-negocio.md#5-fatura-e-conferência).

Tipos: `ResultadoRegistroValorReal`, que é `{ ok: true } | { ok: false, motivo:
'FATURA_TRAVADA' }`, e `ResultadoTrava`, que é `{ ok: true }` ou `{ ok: false, motivo }` com
`motivo` em `'FATURA_TRAVADA' | 'SEM_EXTRATO' | 'NAO_EXISTE' | 'NAO_ESTAVA_TRAVADA'`.

### `registrarValorReal(contaId, competencia, valorCentavos): Promise<ResultadoRegistroValorReal>`

Grava o valor do extrato da fatura, criando a linha se não existe.

- **Regra:** o status acompanha o valor, na mesma transação: `CONFERIDA` se o extrato bate com o
  somado ([`conferir`](dominio.md#conferirsomado-real-conferencia)), `ABERTA` se não. Ao criar,
  `dataFechamento` e `dataVencimento` são o dia da conta clampeado ao mês
  ([`diaClampeado`](dominio.md#datats)): dia 31 numa competência de fevereiro vira 28 ou 29, e
  nunca a data que não existe `2026-02-31`, que o Postgres aceitaria (o campo é `String`) e
  só estouraria quando alguém a lesse como data.
- **Por quê:** corrigir o extrato para um número que não bate tem que **desfazer** o `CONFERIDA`,
  senão a fatura fica marcada como conferida exibindo uma diferença. A fatura travada é
  conferida antes, e não pelo `upsert`, que não olha o status. Ver
  [`CONFERIDA` é automática](../decisoes.md#conferida-é-automática-e-desfeita-quando-o-valor-muda).
- **Recusa:** `FATURA_TRAVADA`. A conferência é feita antes e fora da transação do `upsert`.
- **Lança:** `Conferencia so existe em conta de cartao`; `Conta de cartao sem fechamento ou
  vencimento: <nome>`; e o erro do Prisma para conta inexistente.

### `travarFatura(contaId, competencia, membroId): Promise<ResultadoTrava>`

Fecha o mês: a fatura passa a somente-leitura, e nenhuma gravação de lançamento alcança mais
aquelas parcelas ([invariante 5](../../CLAUDE.md#invariantes)).

- **Regra:** `status` vira `TRAVADA`, com `travadaEm` agora e `travadaPorMembroId` (se há
  membro), e uma linha de `Auditoria` (`TRAVAR`, com o status de antes e o valor do extrato) vai
  na mesma transação.
- **Por quê:** exige o extrato preenchido. Travar significa "conferi contra o extrato e fechei";
  deixar travar sem conferir permitiria congelar um mês com erro dentro, e destravar viraria
  rotina em vez de exceção. Ver
  [travar fatura exige o extrato preenchido](../decisoes.md#travar-fatura-exige-o-extrato-preenchido).
- **Recusa:** `NAO_EXISTE` (nunca houve conferência), `FATURA_TRAVADA` (já está), `SEM_EXTRATO`.

### `destravarFatura(contaId, competencia, membroId): Promise<ResultadoTrava>`

Reabre o mês.

- **Regra:** destravar é **ação explícita e auditada**: a explicitude é o diálogo de confirmação
  na tela, e a auditoria é a linha `DESTRAVAR` gravada aqui, com `de: 'TRAVADA'` e o `para`.
  `travadaEm` e `travadaPorMembroId` voltam a nulo.
- **Por quê:** o status não volta para `ABERTA` por decreto: volta para o que o extrato diz
  hoje, de modo que um mês que batia continua `CONFERIDA` depois de reaberto.
- **Recusa:** `NAO_EXISTE`, `NAO_ESTAVA_TRAVADA`.

### `carregarFatura(contaId, competencia): Promise<{ valorRealCentavos, status } | null>`

O valor do extrato e o `status` numa consulta só. A faixa de conferência precisa dos dois, o
número para preencher o campo e o status para saber se a fatura travada o desabilita, e duas
funções lado a lado custariam duas leituras da mesma linha.

- **Regra:** `null` quando não existe linha de fatura na competência: ninguém conferiu ainda.
  Quem lê trata essa ausência como fatura `ABERTA`.

### `carregarTravadasAoRedor(competencia, raio = RAIO_DA_FATURA): Promise<FaturaTravada[]>`

As faturas travadas, de todas as contas, a `raio` meses do mês da tela, como pares
`{ contaId, competencia }`.

- **Regra:** a janela é de ±[`RAIO_DA_FATURA`](dominio.md#raio_da_fatura--12) meses. É o que o
  painel precisa para desabilitar os meses travados do seletor de Fatura e o alcance que
  esbarraria numa trava; são poucas linhas por ano.
- **Por quê:** quem decide de verdade continua sendo a barreira do repositório: uma travada fora
  da janela aparece como recusa ao salvar.

## repositorios/recorrente.ts

O cadastro das despesas que se repetem e a geração dos lançamentos. Nada nasce sozinho: a faixa
do Despesas oferece, e alguém clica ([decisão](../decisoes.md#recorrente-vira-lançamento-por-clique-não-por-abrir-o-mês);
regras em [despesas recorrentes](../regras-de-negocio.md#8-despesas-recorrentes)). A triagem do
que está pendente é de [`recorrentesPendentes`](dominio.md#recorrenciats).

Tipos: `DadosDaRecorrente`, os campos que a tela escreve; `RecorrenteComNomes`, a recorrente com o
nome da conta (e o tipo, o fechamento e se está ativa), da categoria e do membro;
`RecorrentePendente`, `{ id, descricao, valorCentavos }`, o que a faixa mostra.

### `carregarRecorrentes(): Promise<RecorrenteComNomes[]>`

Todas, ativas e desativadas, as ativas primeiro e depois por descrição. Configurações é a única
tela de onde se reativa.

### `criarRecorrente(dados): Promise<{ id: string }>`

Cria a recorrente. Como no lançamento, `membroId` só vale em `PESSOAL`: conjunto não tem dono.

### `editarRecorrente(id, dados): Promise<{ ok: true } | { ok: false, motivo: 'NAO_ENCONTRADA' }>`

Edita, e `dados` leva `ativa`.

- **Regra:** vale **dali pra frente**. Os lançamentos que a recorrente já gerou são cópias
  independentes: mudar o valor aqui não reescreve mês nenhum, que é o que a regra de negócio
  pede ("não retroage") e sai de graça do desenho.
- **Por quê:** `ativa` entra aqui e não em função própria: encerrar uma recorrente é desativar, e
  desativar é só mais um campo do mesmo formulário.
- **Recusa:** `NAO_ENCONTRADA`.

### `carregarRecorrentesPendentes(competencia): Promise<RecorrentePendente[]>`

O que a faixa do Despesas mostra: o que falta lançar neste mês.

- **Regra:** a recorrente tem que estar ativa, ter `competenciaInicio` até a competência e estar
  numa conta ativa (conta desativada não recebe lançamento novo, e a recorrente fica quieta até
  a conta voltar). Saem as que já geraram lançamento na competência e as de conta com fatura
  travada nela.
- **Por quê:** o "já gerou" **não filtra `deletadoEm`**, de propósito: lançamento gerado e
  depois excluído continua contando como "este mês já foi tratado". É assim que excluir vira
  pular o mês, e restaurar pela lixeira traz de volta.

### `ResultadoDoLancamentoEmLote`

`{ lancadas, puladas }`, o que `lancarRecorrentes` devolve. `puladas` são as que ficaram de
fora porque a fatura travou ou outra pessoa lançou no mesmo instante.

### `lancarRecorrentes(competencia): Promise<ResultadoDoLancamentoEmLote>`

Gera os lançamentos das recorrentes pendentes de uma competência.

- **Regra:** cada recorrente vira um [`criarLancamento`](#criarlancamentoentrada-promiseresultadocriacao)
  próprio, de uma parcela só, `POR_PARCELA`, com a data de
  [`dataDaRecorrente`](dominio.md#datadarecorrentecompetencia-diadomes-conta-dataiso) e a marca
  `(recorrenteId, competenciaRecorrente)`. Fatura travada entre a triagem e a gravação:
  `criarLancamento` recusa, e a recorrente conta como pulada.
- **Por quê:** **não há uma transação em volta de todas, e isso é deliberado.** Se a quinta
  falhar, as quatro primeiras ficam gravadas e as demais continuam pendentes: a faixa reaparece
  com o que sobrou, e clicar de novo termina o serviço. Tudo-ou-nada só serviria para desfazer
  trabalho bom por causa de um problema alheio a ele. Quem garante que nada duplica é o índice
  único em `(recorrenteId, competenciaRecorrente)`, e não a triagem: a triagem evita oferecer
  o que já foi feito, e o índice segura dois cliques no mesmo instante, quando as duas triagens
  ainda viam a recorrente como pendente. A segunda gravação bate no índice (`P2002`), e isso
  conta como "já lançada", e não como erro. A data sai conferida contra a regra de competência,
  sem `competenciaManual`: ela precisa reproduzir a competência sozinha, ou a primeira edição
  mudaria o lançamento de mês. Ver
  [a trava contra duplicata é o índice](../decisoes.md#a-trava-contra-duplicata-é-o-índice-não-a-triagem)
  e [uma transação por recorrente](../decisoes.md#uma-transação-por-recorrente-e-não-uma-em-volta-de-todas).
- **Lança:** qualquer erro que não seja a violação de unicidade, e então o que sobrou continua
  pendente.

## repositorios/configuracao.ts

As gravações de Configurações: categoria, terceiro, conta e membro. Todas devolvem
`ResultadoConfiguracao`, e um único `try/catch` (`gravar`) traduz os erros do Prisma que são
regra: seis cópias do mesmo bloco seriam seis chances de uma esquecer a tradução e deixar a
exceção do Prisma vazar para a tela.

Dois códigos do Prisma viram recusa, e o resto sobe:

- `P2002`, violação de constraint única: entre os campos que este arquivo grava, só
  `Categoria.nome` e `Terceiro.chave` são `@unique`, e nos dois é colisão de nome
  (`NOME_DUPLICADO`). `Membro.email` também é, mas `editarMembro` não o toca.
- `P2025`, a gravação dependia de um registro que não existe: id errado, ou a outra pessoa
  apagou com a tela aberta (`NAO_ENCONTRADO`).
- Banco fora do ar, timeout, Neon hibernando: **não é recusa de regra, é falha**, e sobe.
  Devolvido como recusa, a tela diria "nome duplicado" para um erro de conexão, e a pessoa
  trocaria o nome até desistir.

A colisão é **capturada, nunca pré-checada**: um `findUnique` antes do `create` tem janela de
corrida entre a consulta e a gravação, e a constraint do banco não tem essa janela. Ver a
armadilha 29 em [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam).

### `ResultadoConfiguracao<T>`

`{ ok: true, registro: T } | { ok: false, motivo: 'NOME_DUPLICADO' | 'NAO_ENCONTRADO' }`. O
`registro` é a linha como ficou no banco.

### `criarCategoria(dados): Promise<ResultadoConfiguracao<Categoria>>`

Cria com `nome` e `cor`. `icone` fica de fora: o campo existe no schema e ainda não é usado.

- **Recusa:** `NOME_DUPLICADO`.

### `editarCategoria(id, dados): Promise<ResultadoConfiguracao<Categoria>>`

Muda `nome` e `cor`.

- **Recusa:** `NOME_DUPLICADO`, `NAO_ENCONTRADO`.

### `arquivarCategoria(id, arquivada): Promise<ResultadoConfiguracao<Categoria>>`

Só vira o booleano; nenhum lançamento é tocado.

- **Regra:** a categoria arquivada some das opções de lançamento novo (o
  `where: { arquivada: false }` das páginas) e continua aparecendo nos lançamentos antigos, que
  é o ponto. Arquivar não reescreve histórico.
- **Recusa:** `NAO_ENCONTRADO`.

### `criarTerceiro(dados): Promise<ResultadoConfiguracao<Terceiro>>`

Grava o nome aparado e a chave que decide quem é a mesma pessoa
([`chaveDoTerceiro`](dominio.md#terceirots)).

- **Recusa:** `NOME_DUPLICADO`, pela constraint única da chave, como a categoria.

### `editarTerceiro(id, dados): Promise<ResultadoConfiguracao<Terceiro>>`

Renomeia, e a chave é recalculada.

- **Regra:** renomear muda o nome em todo lugar, porque os lançamentos apontam para o terceiro.
  Outra grafia do mesmo nome passa, porque a chave é a do próprio registro.
- **Recusa:** `NOME_DUPLICADO`, `NAO_ENCONTRADO`.

### `arquivarTerceiro(id, arquivado): Promise<ResultadoConfiguracao<Terceiro>>`

Tira o terceiro das sugestões do painel; os lançamentos continuam mostrando o nome.

- **Recusa:** `NAO_ENCONTRADO`.

### `editarConta(id, dados): Promise<ResultadoConfiguracao<Conta>>`

Muda `nome`, `cor`, `diaFechamento`, `diaVencimento` e `ativa`.

- **Regra:** grava os dias como vierem. A exigência de dia em conta de cartão é da action
  ([`acaoEditarConta`](#acaoeditarcontaid-dados-promiseresultadoedicaoconta)).
- **Por quê:** `Conta.nome` não é `@unique`, e não é aqui que se inventa a unicidade: duas contas
  com o mesmo nome, uma de cada pessoa, são dado legítimo. Por isso esta função nunca devolve
  `NOME_DUPLICADO`; o motivo existe no tipo porque `Categoria` precisa dele. `tipo` e `ordem`
  ficam de fora de propósito: trocar o tipo de uma conta que já tem fatura conferida não é
  edição, é migração de dado
  ([decisão](../decisoes.md#criar-conta-escolhe-o-tipo-editar-nunca-o-toca)).
- **Recusa:** `NAO_ENCONTRADO`.

### `editarMembro(id, dados): Promise<ResultadoConfiguracao<Membro>>`

Muda `nome` e `cor`.

- **Por quê:** `Membro.nome` também não é `@unique` (mesma leitura de `editarConta`). `email`
  fica de fora porque é a chave da allowlist do login: trocar por aqui tiraria a pessoa do
  próprio sistema. `absorveSobra` tem função própria, porque precisa de transação.
- **Recusa:** `NAO_ENCONTRADO`.

### `definirQuemAbsorveSobra(membroId): Promise<ResultadoConfiguracao<Membro>>`

Marca um membro como o que absorve a sobra e desmarca os outros.

- **Regra:** exatamente um membro tem `absorveSobra: true`. Marcar um desmarca os outros.
- **Por quê:** a transação não é opcional. Sem ela, uma falha entre as duas gravações deixa zero
  ou dois membros absorvendo a sobra, e o rateio volta a depender do desempate por `criadoEm` em
  [`carregarParcelasDaCompetencia`](#carregarparcelasdacompetenciacompetencia-promiseparcelaresumo):
  um centavo trocando de dono sem ninguém ter pedido. Ver
  [a sobra de centavos](../decisoes.md#a-sobra-de-centavos-vai-sempre-para-o-mesmo-membro).
- **Recusa:** `NAO_ENCONTRADO`. Com membro inexistente, o `update` levanta `P2025` e derruba a
  transação inteira, então o `updateMany` também volta atrás: a recusa sai com o banco intacto, e
  sem a transação ninguém absorveria a sobra.

### `criarConta(dados): Promise<ResultadoConfiguracao<Conta>>`

Cria a conta no fim da ordem, sempre ativa.

- **Regra:** `ordem` é `max(ordem) + 1`. Conta `EXTERNA` **nunca guarda dia** de fechamento ou
  vencimento, mesmo que venha no `dados`: o schema aceita, e um dia pendurado numa conta sem
  fatura viraria lixo que alguém leria como regra um dia.
- **Por quê:** `ordem` decide a posição da coluna no Resumo, e conta nova entrando no meio
  empurraria as outras de lugar sem ninguém ter pedido. `tipo` só existe aqui, e nunca em
  `editarConta`: criar é o único momento em que essa escolha acontece pela tela. `ativa` nasce
  `true`: conta criada para não ser usada não faz sentido, e desativar já existe na edição.
- **Recusa:** nenhuma de regra, porque `Conta.nome` não é único; falhas sobem.

## repositorios/lixeira.ts

A lixeira: o que `deletadoEm` esconde. Regras em [lixeira](../regras-de-negocio.md#9-lixeira) e
[a lixeira não esvazia](../decisoes.md#a-lixeira-não-esvazia-e-isso-foi-escolhido).

### `ItemDaLixeira`

Um lançamento excluído.

- `valorCentavos` é o do **lançamento**, e não o da parcela: o que volta é o lançamento inteiro.
- `faixa` são as parcelas que este lançamento tem; um pedaço de parcelado não tem a compra
  inteira.
- `excluidoEm` é o `deletadoEm`.
- `primeiraCompetencia` e `ultimaCompetencia` são a faixa de meses que as parcelas ocupam,
  `null` se o lançamento não tem nenhuma. Respondem "onde isto reaparece se eu restaurar", o que
  numa lista que atravessa meses não é óbvio pelo resto da linha. Contam parcela cancelada: ela
  continua sendo uma competência que o lançamento ocupa, e some junto com ele.
- `membroNome` é quem gastou, `null` em conjunto.

### `carregarLixeira(): Promise<ItemDaLixeira[]>`

Os lançamentos na lixeira, do excluído mais recentemente para o mais antigo.

- **Regra:** a lista é por **lançamento**, e nunca por parcela, ao contrário de toda outra
  leitura do sistema. Excluir apaga o lançamento inteiro, e mostrar doze linhas de um parcelado
  mentiria sobre o que volta ao restaurar. É a única leitura que **não** recebe competência: o
  que se procura aqui é "o que eu acabei de excluir", e não "o que foi excluído em setembro".
- **Por quê:** sem paginação, de propósito. O invariante 6 diz que nada é apagado de verdade, e a
  lista só cresce, mas na velocidade em que duas pessoas excluem lançamento, que é quase
  nenhuma. Quando incomodar, o remédio é um limite aqui, e não apagar o que elas pediram para
  guardar. Ver a armadilha 21 em
  [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam).

## repositorios/busca.ts

A busca em todos os meses, por texto ou por valor. A regra do que casa é de
[`busca.ts`](dominio.md#buscats); o desenho está em
[a busca](../specs/2026-11-17-busca-design.md) e a regra em
[busca](../regras-de-negocio.md#13-busca).

Por que a busca **carrega tudo e filtra em memória**: o Postgres não ignora acento sem a extensão
`unaccent`, e o volume do casal, da ordem de 600 lançamentos por ano, cabe numa leitura só das
colunas que a lista mostra. Quando pesar, o remédio é pré-filtrar no banco antes de normalizar, e
não trocar a regra. Ver
[a busca: em memória](../decisoes.md#a-busca-em-memória-no-despesas-e-sem-categoria-no-texto).

Tipos: `ResultadoDaBusca`, que é `{ itens, total }`: `itens` são até `limite` itens, do mais
recente para o mais antigo, e `total` é quantos corresponderam ao todo, maior que
`itens.length` quando houve corte.

### `LIMITE_DA_BUSCA = 50`

Quantos resultados a tela mostra. Acima disso, ela pede um termo mais específico.

### `ItemDaBusca`

Um lançamento que casou.

- `totalCentavos` é o valor do **lançamento**: a soma das parcelas dele, canceladas inclusive; de
  um pedaço, o do pedaço.
- `faixa` são as parcelas que este lançamento tem.
- `primeiraCompetencia` e `ultimaCompetencia` são a faixa de meses em que ele **aparece**: só
  parcelas não canceladas.
- `competenciaDestino` é para onde o clique leva, `null` quando toda parcela foi cancelada; vem
  de [`competenciaDeDestino`](dominio.md#competenciadedestinocompetenciasativas-origem-competencia--null).
- `terceiroNome` só em reembolso. `membroNome` é quem gastou, `null` em conjunto.

### `buscarLancamentos(termo, competenciaDeOrigem, limite = LIMITE_DA_BUSCA): Promise<ResultadoDaBusca>`

Busca por texto ou por valor em todo lançamento não excluído.

- **Regra:** termo que não vira busca ([`interpretarBusca`](dominio.md#interpretarbuscatermo-busca--null)
  devolve `null`) responde `{ itens: [], total: 0 }` sem consultar o banco. A ordem é por
  `dataCompra` e depois `criadoEm`, da mais nova para a mais antiga. `competenciaDeOrigem` é o
  mês que o Despesas estava mostrando, e decide para qual parcela de um parcelado o clique leva.
- **Regra:** na compra dividida, `terceiroNome` são os nomes dos terceiros das partes juntos por
  [`nomesDosTerceiros`](dominio.md#nomesdosterceirosnomes-string--null), e casa por qualquer um;
  `ehReembolso` é ter parte de terceiro. Continua uma linha por compra.

## repositorios/graficos.ts

A leitura dos três gráficos. Desenho em
[os gráficos](../decisoes.md#os-gráficos-três-e-por-que-não-os-quatro-da-spec).

### `carregarParcelasParaGraficos(): Promise<ParcelaDeGrafico[]>`

Todas as parcelas visíveis, de todas as competências, com a categoria (nome e cor).

- **Regra:** é a única leitura do sistema **sem filtro de competência**, e precisa ser: a
  evolução mensal e a projeção existem justamente para olhar através dos meses, o que a
  planilha com uma aba por mês nunca soube fazer. **Reembolso fica de fora.** Despesa que
  alguém de fora vai devolver não é gasto do casal, a mesma regra do Resumo.
- **Por quê:** sem paginação, de propósito. Duas pessoas num cartão produzem algo como uma
  centena de parcelas por ano; carregar tudo custa uma consulta e alguns kilobytes, e paginar
  aqui exigiria paginar a agregação também, que é onde a complexidade de verdade mora. Se um dia
  incomodar, o caminho é agregar no banco com `groupBy`, não fatiar a leitura. Um ranking com
  *Terceiros* no topo mentiria sobre onde o dinheiro deles foi, e por isso os três gráficos
  falam de "gasto do casal", e não de "o que passou no cartão".
- **Regra:** na compra dividida, o valor é o das partes do casal
  ([`valorDoCasal`](dominio.md#valordocasalvalorparcela-partes-centavos)); a parcela cujas partes
  são todas de terceiros fica fora.

## actions/lancamento.ts

A fronteira do cliente para o lançamento. Toda action **exige sessão** (`Não autenticado`, se
não há usuário), valida a entrada com Zod, chama o repositório e devolve o resultado dele **sem
engolir**; a tela é quem trata a recusa. Entra como `unknown` porque action é porta pública, e a
tela não é a única que pode chamá-la.

Esquema do lançamento: `descricao` (aparada, 1 a 120), `valorCentavos` (inteiro), `origemValor`,
`dataCompra` (`AAAA-MM-DD`), `numeroParcelas` (1 até
[`MAXIMO_DE_PARCELAS`](dominio.md#maximo_de_parcelas--72)), `escopo`, `contaId`, `categoriaId`,
`membroId` e `ehReembolso` opcionais, `terceiroNome` (aparado, até
[`MAXIMO_DO_NOME_DO_TERCEIRO`](dominio.md#maximo_do_nome_do_terceiro--80)) opcional, e a regra de
que `parcelaInicial` não passa de `numeroParcelas`. `fatura` (`AAAA-MM`) é opcional e é a
**Fatura da parcela que a tela descreve**: a clicada na edição, a inicial na criação. Vira
competência base aqui, por
[`competenciaBaseDaFatura`](dominio.md#competenciabasedafaturafatura-numero-competencia), e o
repositório nunca vê a Fatura; sem ela, a competência sai da data, como sempre. O esquema não
tem `recorrenteId` nem `competenciaRecorrente`, e o Zod descarta o que não conhece, então a tela
não consegue forjar a marca.

### `acaoCriarLancamento(dados): Promise<ResultadoCriacao>`

Cria o lançamento por [`criarLancamento`](#criarlancamentoentrada-promiseresultadocriacao).

- **Regra:** a Fatura descreve a parcela `parcelaInicial` (ou 1). Revalida `/despesas`.
- **Devolve à tela:** `{ ok: true, id }` ou `FATURA_TRAVADA`.
- **Lança:** `Não autenticado`, e o erro do Zod para payload fora do formato.

### `acaoEditarLancamento(id, versao, dados, alcance = 'TODAS', numero?): Promise<ResultadoEdicao>`

Edita por [`editarLancamento`](#editarlancamentoid-versao-entrada-alcance--todas-numero-promiseresultadoedicao).

- **Regra:** `alcance` (`SO_ESTA`, `ESTA_E_SEGUINTES` ou `TODAS`) e `numero` (1 até o máximo de
  parcelas) também passam pelo Zod. Sem `numero`, a Fatura descreve a parcela 1; a tela sempre
  manda a parcela clicada. Revalida `/despesas`.
- **Devolve à tela:** o `ResultadoEdicao` do repositório: `ok`, `CONFLITO`, `FATURA_TRAVADA`
  ou `TOTAL_INVALIDO`.

### `acaoExcluirLancamento(id, versao, alcance = 'TODAS', numero?): Promise<ResultadoGravacao>`

Exclui por [`excluirLancamento`](#excluirlancamentoid-versao-alcance--todas-numero-promiseresultadogravacao),
com `alcance` e `numero` validados como na edição. Revalida `/despesas`. Devolve `ok`, `CONFLITO`
ou `FATURA_TRAVADA`.

### `acaoMarcarReembolso(dados): Promise<ResultadoMarca>`

Marca a parcela de um reembolso como devolvida (ou desfaz) por
[`marcarReembolso`](#marcarreembolsoid-versao-numero-recebido-parteid-promiseresultadomarca).

- **Regra:** `dados` é `{ id, versao, numero, recebido, parteId? }`, com `numero` da parcela: o
  recebido é de cada mês, e não do lançamento inteiro. `parteId` marca a parte de terceiro de uma
  compra dividida. Só revalida, e só quando grava, `/resumo` (que mostra
  a lista) e `/despesas` (que mostra o selo de reembolso na linha).
- **Devolve à tela:** `ok` (com a `versao` nova do lançamento), `CONFLITO` ou `NAO_E_REEMBOLSO`.

### `acaoMarcarPago(dados): Promise<ResultadoPago>`

Marca a parcela de um lançamento Externo como paga (ou desfaz) por
[`marcarPago`](#marcarpagoid-versao-numero-pago-promiseresultadopago).

- **Regra:** `dados` é `{ id, versao, numero, pago }`, com `numero` da parcela. Só revalida, e só
  quando grava, `/despesas`, onde o selo aparece.
- **Devolve à tela:** `ok` (com a `versao` nova), `CONFLITO` ou `NAO_E_EXTERNA`.

### `acaoRestaurarLancamento(id, versao): Promise<ResultadoGravacao>`

Restaura por [`restaurarLancamento`](#restaurarlancamentoid-versao-promiseresultadogravacao). Não
passa `id` nem `versao` por Zod, porque são parâmetros tipados.

- **Regra:** quando grava, revalida `/despesas` (a grade volta a mostrar as parcelas), `/resumo`
  (volta a somá-las) e `/lixeira` (perde a linha).
- **Devolve à tela:** `ok`, `CONFLITO` ou `FATURA_TRAVADA`.

## actions/fatura.ts

As actions da conferência e da trava. Cada uma checa a sessão e valida `{ contaId, competencia }`
(`competencia` em `AAAA-MM`), com uma definição só dessa dupla para as duas ações: duas cópias da
regex é como as duas divergem sem ninguém notar. Quando gravam, revalidam `/resumo`; travar e
destravar também revalidam `/despesas`, que passa a recusar (ou deixa de recusar) lançamento
naquelas competências.

### `acaoRegistrarValorReal(dados): Promise<ResultadoRegistroValorReal>`

`dados` é `{ contaId, competencia, valorCentavos }`, com o valor inteiro. Chama
[`registrarValorReal`](#registrarvalorrealcontaid-competencia-valorcentavos-promiseresultadoregistrovalorreal).

- **Devolve à tela:** `ok` ou `FATURA_TRAVADA`.
- **Lança:** `Não autenticado`.

### `acaoTravarFatura(dados): Promise<ResultadoTrava>`

Fecha o mês por [`travarFatura`](#travarfaturacontaid-competencia-membroid-promiseresultadotrava).

- **Regra:** **não recebe o membro da tela**: quem gravou a trava é quem a sessão diz que é
  ([`membroDaSessao`](#membro-da-sessaots)), nunca quem o cliente afirma ser; se a sessão não
  resolve um membro, a trava vale e a auditoria fica sem nome. Ver
  [o membro que travou vem da sessão](../decisoes.md#o-membro-que-travou-vem-da-sessão-não-da-tela).
- **Devolve à tela:** `ok`, `NAO_EXISTE`, `FATURA_TRAVADA` ou `SEM_EXTRATO`.

### `acaoDestravarFatura(dados): Promise<ResultadoTrava>`

Reabre o mês por [`destravarFatura`](#destravarfaturacontaid-competencia-membroid-promiseresultadotrava),
com o membro vindo da sessão, como em travar.

- **Devolve à tela:** `ok`, `NAO_EXISTE` ou `NAO_ESTAVA_TRAVADA`.

## actions/recorrente.ts

As actions do cadastro de recorrentes e do clique da faixa. Todas exigem sessão.

Esquema: `descricao` (aparada, 1 a 120), `valorCentavos` (inteiro **positivo**: recorrente é
cobrança que se repete, estorno recorrente não existe, e valor zero geraria lançamento que não
soma nada), `escopo`, `membroId` opcional, `contaId`, `categoriaId`, `diaDoMes` (1 a 31),
`competenciaInicio` (`AAAA-MM`, mês de 01 a 12), e a regra de que a recorrente pessoal precisa
de uma pessoa.

### `acaoCriarRecorrente(dados): Promise<{ ok: true, id }>`

Cria por [`criarRecorrente`](#criarrecorrentedados-promise-id-string-). Revalida `/recorrentes`
(a lista) e `/despesas` (a faixa de pendentes).

### `acaoEditarRecorrente(id, dados): Promise<{ ok: true } | NAO_ENCONTRADA>`

Edita por [`editarRecorrente`](#editarrecorrenteid-dados-promise-ok-true----ok-false-motivo-nao_encontrada-),
com o esquema acima mais `ativa` (booleano). Revalida os mesmos dois caminhos, só se gravou.

### `acaoLancarRecorrentes(dados): Promise<ResultadoDoLancamentoEmLote>`

O clique da faixa. `dados` é `{ competencia }`.

- **Regra:** recebe **só a competência**. Quais recorrentes lançar é decidido no servidor, pela
  mesma triagem que montou a faixa, e a tela não manda lista de ids: não há como pedir uma
  recorrente desativada, de conta travada ou já lançada. Chama
  [`lancarRecorrentes`](#lancarrecorrentescompetencia-promiseresultadodolancamentoemlote) e, se
  lançou alguma, revalida `/despesas`, `/resumo` e `/graficos`.

## actions/configuracao.ts

As actions de Configurações. Toda action chama `exigirSessao()` (`Não autenticado`) e valida com Zod; payload
fora do formato (`cor` que não é `#RRGGBB`, `ativa` que não é booleano) é o cliente mandando o
que o formulário nunca produz, e **sobe como exceção**. Campo obrigatório em branco é o caso
previsto, e tem dono na tela. Todas, menos `acaoCriarConta`, passam o resultado do repositório por
`comRevalidacao`: identidade sobre o resultado, com a revalidação pendurada, de modo que não
haja neste arquivo lugar onde um resultado seja lido, interpretado e trocado por outra coisa
(recusa engolida como sucesso faz a pessoa achar que salvou). O cache só cai quando gravou, e
cai em `/despesas`, `/resumo` e `/configuracoes`, porque categoria, membro e conta aparecem na
grade, no resumo e nos chips, e nenhuma delas lê configuração de um lugar só.

Campos: `nome` (aparado, 1 a 40), `cor` (`#RRGGBB`), dias (inteiro de 1 a 31, ou `null`), e o
nome do terceiro, com teto próprio de `MAXIMO_DO_NOME_DO_TERCEIRO` (o do campo de texto de
antes, para os nomes de hoje caberem).

Tipos: `CampoDeCartao`, que é `'diaFechamento' | 'diaVencimento'`, e `ResultadoEdicaoConta`, que
é `ResultadoConfiguracao<Conta> | RecusaDiasDeCartao`.

### `RecusaDiasDeCartao`

`{ ok: false, motivo: 'CARTAO_SEM_DIAS', campos, mensagem }`: conta de cartão sem dia de
fechamento ou sem dia de vencimento.

- **Por quê:** é recusa de **regra**, e por isso volta como valor, e não como exceção. A linha é
  a mesma que o repositório traça entre `P2002` (regra: vira recusa) e banco fora do ar
  (falha: sobe). A exceção não chegaria legível: o Next redige a mensagem de erro lançado por
  server action em produção e entrega só um digest ao cliente, e a tela veria "erro" e nada
  mais, quando o conserto depende de a pessoa saber **qual** dia falta. `campos` deixa a tela
  marcar o input certo, e `mensagem` serve o aviso pronto.

### `acaoEditarConta(id, dados): Promise<ResultadoEdicaoConta>`

Edita por [`editarConta`](#editarcontaid-dados-promiseresultadoconfiguracaoconta).

- **Regra:** o `tipo` **vem do banco**, lido pela action, e nunca do payload; conta de cartão
  exige os dois dias, e os campos que faltam voltam em `CARTAO_SEM_DIAS`. Qualquer outro problema
  do Zod sobe como exceção.
- **Por quê:** validar contra um `tipo` enviado pelo cliente seria deixar quem manda os dados
  escolher a regra que os julga, que é o que a validação de fronteira existe para impedir.
  `editarConta` não recebe `tipo` e grava os dias como vierem, e uma conta `CARTAO` que perca o
  dia de fechamento derruba `competenciaBaseDe` (que atende criar **e** editar lançamento) e
  `registrarValorReal`, os dois com `throw` cru, e não com recusa tratável. O estrago aparece
  longe da causa: a pessoa edita a conta em Configurações e a exceção estoura depois, quando
  alguém tenta lançar uma compra. Antes, o estado só era alcançável pelo prisma studio; a tela o
  põe ao alcance de um campo vazio, então a tela paga a conta. A leitura do tipo e a gravação
  não são atômicas: hoje nada no sistema troca o tipo de uma conta, e fechar a janela exigiria
  transação dentro do repositório. Ver
  [criar conta escolhe o `tipo`](../decisoes.md#criar-conta-escolhe-o-tipo-editar-nunca-o-toca).
- **Devolve à tela:** `ok`, `NAO_ENCONTRADO` (conta inexistente) ou `CARTAO_SEM_DIAS`.

### `acaoCriarConta(dados): Promise<ResultadoEdicaoConta>`

Cria por [`criarConta`](#criarcontadados-promiseresultadoconfiguracaoconta). O esquema é o da conta
sem `ativa` e com `tipo` (`CARTAO` ou `EXTERNA`).

- **Regra:** aqui o `tipo` vem do **cliente**, e essa é a exceção deliberada ao que
  `acaoEditarConta` faz. Na criação não existe linha no banco para consultar: a escolha do tipo
  **é** o conteúdo da operação, e não há verdade anterior a proteger; o `z.enum` fecha o conjunto
  de valores, que é a garantia que sobra. A regra do cartão roda depois, contra o tipo já
  validado, pela **mesma função** da edição, para as duas telas nunca divergirem na exigência.
  `ativa` fica de fora: a conta nasce ativa, e desativar é da edição. Só revalida
  `/configuracoes`.
- **Devolve à tela:** `ok` (com a conta) ou `CARTAO_SEM_DIAS`.

### `acaoCriarCategoria(dados): Promise<ResultadoConfiguracao<Categoria>>`

Cria por [`criarCategoria`](#criarcategoriadados-promiseresultadoconfiguracaocategoria), com `{ nome,
cor }`. Devolve `ok` ou `NOME_DUPLICADO`.

### `acaoEditarCategoria(id, dados): Promise<ResultadoConfiguracao<Categoria>>`

Edita por [`editarCategoria`](#editarcategoriaid-dados-promiseresultadoconfiguracaocategoria). Devolve
`ok`, `NOME_DUPLICADO` ou `NAO_ENCONTRADO`.

### `acaoArquivarCategoria(id, arquivada): Promise<ResultadoConfiguracao<Categoria>>`

Arquiva ou desarquiva por [`arquivarCategoria`](#arquivarcategoriaid-arquivada-promiseresultadoconfiguracaocategoria).
Devolve `ok` ou `NAO_ENCONTRADO`.

### `acaoCriarTerceiro(dados): Promise<ResultadoConfiguracao<Terceiro>>`

Cria por [`criarTerceiro`](#criarterceirodados-promiseresultadoconfiguracaoterceiro), com `{ nome }`.
Devolve `ok` ou `NOME_DUPLICADO`.

### `acaoEditarTerceiro(id, dados): Promise<ResultadoConfiguracao<Terceiro>>`

Renomeia por [`editarTerceiro`](#editarterceiroid-dados-promiseresultadoconfiguracaoterceiro). Devolve
`ok`, `NOME_DUPLICADO` ou `NAO_ENCONTRADO`.

### `acaoArquivarTerceiro(id, arquivado): Promise<ResultadoConfiguracao<Terceiro>>`

Arquiva por [`arquivarTerceiro`](#arquivarterceiroid-arquivado-promiseresultadoconfiguracaoterceiro).
Devolve `ok` ou `NAO_ENCONTRADO`.

### `acaoEditarMembro(id, dados): Promise<ResultadoConfiguracao<Membro>>`

Edita nome e cor por [`editarMembro`](#editarmembroid-dados-promiseresultadoconfiguracaomembro).
Devolve `ok` ou `NAO_ENCONTRADO`.

### `acaoDefinirQuemAbsorveSobra(membroId): Promise<ResultadoConfiguracao<Membro>>`

Troca quem absorve a sobra por
[`definirQuemAbsorveSobra`](#definirquemabsorvesobramembroid-promiseresultadoconfiguracaomembro). Devolve `ok`
ou `NAO_ENCONTRADO`.
