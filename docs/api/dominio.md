# Domínio

As regras de cálculo, em `src/domain/`. Funções puras: argumentos entram, valor sai, sem
Prisma, `fetch`, `Date.now()` ou `new Date()`. Cada arquivo tem um `.test.ts` irmão. A regra de
dependência das camadas está em [`arquitetura.md`](../arquitetura.md#a-ideia-central).

## money.ts

Dinheiro como inteiro em centavos, o leitor do texto que a pessoa digita ou cola, e o
formatador. Nenhuma outra camada converte valor por conta própria. O porquê de nunca usar
`float` está nos [invariantes do `CLAUDE.md`](../../CLAUDE.md#invariantes).

Tipos: `Centavos`.

### `MAXIMO_DE_DIGITOS = 9`

O teto de dígitos do campo de valor: R$ 9.999.999,99. Tanto a digitação quanto a colagem
respeitam.

### `reaisParaCentavos(texto): Centavos`

Lê texto no formato brasileiro (`"1.025,51"`, `"R$ 65"`, `"-100,00"`) e devolve centavos.
Descarta tudo que não é dígito, vírgula, ponto ou hífen, de modo que `R$` e espaços não
atrapalham. O sinal de menos que o extrato cola como U+2212 ou travessão U+2013 conta como `-`.

- **Regra:** a vírgula, quando existe, é sempre o decimal, e os pontos da parte inteira são
  milhar. Sem vírgula, qualquer ponto é recusado. Com decimal, aceita um ou dois dígitos
  (`"65,5"` é 65,50).
- **Por quê:** um ponto de decimal digitado por hábito ou colado de extrato (`129.54`) não pode
  virar, em silêncio, um valor cem vezes maior. Ver a armadilha 5 em
  [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam). Sem a troca do U+2212 e do
  U+2013 por `-`, o descarte os apagaria e o valor sairia positivo, sem erro.
- **Lança:** `Valor invalido: <texto>` para texto vazio, só `-`, mais de uma vírgula, parte
  inteira que não seja só dígitos ou decimal com mais de dois dígitos; `Valor ambiguo: use
  virgula para os centavos, como 100,00` para ponto sem vírgula.

### `formatarBRL(valor): string`

Centavos como moeda: `102551` vira `"R$ 1.025,51"`, e `-5000` vira `"-R$ 50,00"`. O sinal vai
antes do `R$`.

### `formatarValorDoCampo(valor): string`

O texto que o campo de valor mostra, sem o `R$ `: `102551` vira `"1.025,51"` e `-5000` vira
`"-50,00"`.

### `normalizarDigitacao(texto, permitirNegativo): string`

Reescreve o texto do campo de valor como num app de banco: os dígitos entram pela direita,
preenchendo os centavos, e `"5000"` vira `"50,00"`.

- **Regra:** o valor sai dos **dígitos do texto inteiro**, não da tecla apertada. Digitar no
  fim, apagar, editar no meio e o teclado do celular caem todos na mesma regra. Vírgula, ponto e
  qualquer outro caractere são ignorados; zeros à esquerda não contam; o que passa de
  `MAXIMO_DE_DIGITOS` fica de fora. O sinal é a paridade dos `-`: um inverte, dois desfazem, e
  só vale com `permitirNegativo`. Sem nenhum dígito o campo fica vazio, ou só com `-` quando o
  negativo é permitido e a paridade dos `-` é ímpar, esperando os dígitos de um estorno. O vazio deixa o
  `required` do formulário barrar o envio.
- **Por quê:**
  [decisões](../decisoes.md#o-campo-de-valor-lê-os-dígitos-e-a-colagem-passa-pelo-leitor).

### `lerColagem(texto, permitirNegativo): string | null`

O texto colado no campo de valor, já no formato do campo, ou `null` para recusar a colagem e
deixar o campo como estava.

- **Regra:** a colagem **não** segue a regra dos dígitos, e passa por `reaisParaCentavos`, onde
  `"R$ 65"` dá 65,00 e não 0,65. Herda a recusa do ambíguo (`"1.234"`). Recusa também o
  negativo quando `permitirNegativo` é falso e o que passa do limite de `MAXIMO_DE_DIGITOS`.
- **Por quê:** o mesmo link de `normalizarDigitacao`. O limite é comparado como número, e não
  pelo comprimento do texto, porque `String()` escreve de 1e21 em diante em notação
  exponencial: um número enorme passaria por pequeno.

## data.ts

Data sem hora e sem fuso, como texto `AAAA-MM-DD`. Nenhum `Date` do JavaScript entra no domínio:
[decisões](../decisoes.md#nenhum-date-dentro-de-srcdomain) e
[por que as datas são texto](../decisoes.md#datas-são-string-não-datetime).

Tipos: `DataISO`.

### `ultimoDiaDoMes(ano, mes): number`

O último dia do mês, de 28 a 31, com o bissexto do calendário gregoriano. Para `mes` fora de 1
a 12 devolve 31 em vez de lançar.

### `diaClampeado(ano, mes, dia): number`

O dia pedido, limitado ao último dia que existe naquele mês: fechamento dia 31 em fevereiro
vale 28 (ou 29).

### `partesDaData(data): { ano, mes, dia }`

Separa `AAAA-MM-DD` em três números.

- **Lança:** `Data invalida: <data>` quando o formato não é `AAAA-MM-DD` ou a data não existe no
  calendário (31 de fevereiro, mês 13).

## competencia.ts

Em que fatura, ou em que mês, cada lançamento cai. A competência é o mês do vencimento da fatura
para cartão e o mês do pagamento para conta externa; as regras estão em
[regras de negócio](../regras-de-negocio.md#1-competência).

Tipos: `Competencia`, texto `AAAA-MM`.

### `competenciaDeCartao(dataCompra, diaFechamento): Competencia`

A competência de uma compra no cartão. A compra feita **até** o dia do fechamento entra na
fatura que fecha naquele mês; depois dele, na seguinte.

- **Regra:** quando o mês não tem o dia configurado, vale o último dia do mês, e fechamento 31
  em fevereiro dá 28.
- **Lança:** `Dia de fechamento invalido: <n>` para o que não é inteiro de 1 a 31, e
  `Data invalida` para data que não existe.

### `competenciaDeDataISO(data): Competencia`

A competência do mês calendário da data, sem regra de fechamento.

### `competenciaDeContaExterna(dataPagamento): Competencia`

A competência de uma conta externa: o mês do próprio pagamento. É `competenciaDeDataISO` com
o nome da regra.

### `avancarCompetencia(c, meses): Competencia`

Avança, ou recua com valor negativo, uma quantidade de meses, atravessando o ano.

- **Lança:** `Competencia invalida: <c>` para texto fora de `AAAA-MM` ou mês fora de 1 a 12.

### `competenciaBaseDaFatura(fatura, numero): Competencia`

A competência da parcela 1, sabendo em que Fatura cai a parcela `numero`.

- **Regra:** é a conversão entre o que a tela mostra (a Fatura da parcela que a pessoa está
  vendo) e o que o repositório grava (a base da compra). A base pode cair num mês travado ou no
  passado sem consequência: é coordenada, não parcela. Ver o campo Fatura em
  [regras de negócio](../regras-de-negocio.md#o-campo-fatura).
- **Lança:** `Numero de parcela invalido: <n>` para o que não é inteiro a partir de 1.

### `mesesAoRedor(centro, raio): Competencia[]`

Os meses de `raio` antes a `raio` depois de `centro`, em ordem, `centro` inclusive: o seletor de
Fatura. `RAIO_DA_FATURA`, de `trava.ts`, é o raio do seletor.

### `formatarCompetencia(c): string`

A competência em texto legível: `"2026-08"` vira `"agosto de 2026"`, com o nome do mês em
português, minúsculo e acentuado (`março`).

- **Por quê aqui:** formatação de domínio para exibição mora perto da regra que ela formata, e
  não dentro de um componente.
- **Lança:** `Competencia invalida` como `avancarCompetencia`.

### `compararCompetencias(a, b): number`

Negativo se `a` vem antes de `b`, zero se iguais, positivo se depois. Serve de comparador de
`sort`.

- **Lança:** `Competencia invalida` para qualquer um dos dois que não seja `AAAA-MM`.

## parcelamento.ts

As parcelas de um lançamento, e a faixa de parcelas que ele grava. Quem gera parcela é só aqui.
Regras em [regras de negócio](../regras-de-negocio.md#2-parcelamento).

Tipos: `OrigemValor`, `EntradaParcelamento`, `ParcelaGerada`. `OrigemValor` diz se o valor
digitado é `POR_PARCELA` ou o `TOTAL` da compra.

### `Faixa = { inicial, final }`

Um trecho contíguo das parcelas de uma compra, pelos números, `inicial` e `final` inclusive. Um
lançamento grava **exatamente** a faixa dele: dividir um parcelado (editar só uma parcela, ou
dela em diante) parte a faixa em pedaços, cada um um lançamento. Ver
[a decisão de dividir](../decisoes.md#dividir-o-lançamento-e-não-guardar-atributo-por-parcela).

### `gerarParcelas(entrada, faixa?): ParcelaGerada[]`

Gera as parcelas de um lançamento: número, valor e competência de cada uma, a competência
avançando um mês por parcela a partir de `competenciaBase`.

- **Regra:** com origem `POR_PARCELA`, todas valem o valor digitado. Com `TOTAL`, a divisão é em
  centavos, com `trunc`, e a diferença de arredondamento vai na **última** parcela, de modo que
  a soma seja sempre exatamente o total. Com `faixa`, devolve só as parcelas dela, as mesmas,
  centavo por centavo, que a compra inteira teria naqueles números: é o que garante que dividir
  um parcelado sem mudar o valor não mexe em nenhuma parcela.
- **Por quê:** chamar sem `faixa` para um lançamento que é só um pedaço grava parcelas do
  vizinho. Ver a armadilha 25 em [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam).
- **Lança:** `Numero de parcelas invalido` para o que não é inteiro a partir de 1;
  `Estorno nao pode ser parcelado` para valor negativo com mais de uma parcela;
  `Faixa invalida: <inicial> a <final> de <total>` para faixa não inteira, de `final` menor que
  `inicial`, de `inicial` abaixo de 1 ou que passa do total.

## divisao.ts

Como um lançamento se parte em pedaços quando a edição ou a exclusão alcança só parte dele, quem
fica com o id original, e que total de parcelas cada alcance aceita. Nasceu em
[trava por parcela](../specs/2026-11-19-trava-por-parcela-design.md). Regras em
[editar parte de um parcelado](../regras-de-negocio.md#editar-parte-de-um-parcelado).

Tipos: `ALCANCES`, `LimitesDeParcelas`. `ALCANCES` lista os alcances do menos ao mais
abrangente, e é a ordem do controle e a do padrão. `LimitesDeParcelas` é `{ minimo, maximo }`,
os totais que uma edição pode gravar, inclusive nas duas pontas.

### `Alcance = 'SO_ESTA' | 'ESTA_E_SEGUINTES' | 'TODAS'`

Quanto de um parcelado uma edição ou exclusão alcança, a partir da parcela clicada. É ele que
decide quais parcelas a operação reescreve, e **só essas** passam pela barreira de fatura
travada.

### `PlanoDeDivisao`

O que fazer com um lançamento para alcançar só parte dele.

- `{ tipo: 'NO_LUGAR', alcance }`: o alcance é a faixa inteira, e o lançamento é editado como
  sempre foi.
- `{ tipo: 'DIVIDIR', original, alcance, depois }`: o lançamento original fica com `original`,
  com os campos e as linhas de hoje, sem tocar nelas; `alcance` vira um lançamento novo; e
  `depois`, quando existe, vira um terceiro, com os campos de hoje, para onde as linhas são
  **movidas** sem mudar.

### `MAXIMO_DE_PARCELAS = 72`

O maior parcelamento que o sistema aceita. É o `max` do campo Parcelas e o do esquema da action.

### `faixaDoLancamento(l): Faixa`

A faixa que um lançamento grava, lida das colunas dele: `parcelaInicial` e `parcelaFinal`, com
`parcelaFinal` nulo valendo `numeroParcelas`.

### `colunasDaFaixa(faixa, numeroParcelas): { parcelaInicial, parcelaFinal }`

As colunas que gravam uma faixa, o inverso de `faixaDoLancamento`.

- **Regra:** "até a última parcela" se grava **sempre** como `parcelaFinal` nulo, a forma que os
  lançamentos de antes da divisão já têm. Assim um lançamento inteiro continua idêntico ao de
  sempre.

### `alcanceDaFaixa(faixa, numero, alcance): Faixa`

As parcelas que o alcance escolhido, a partir da parcela `numero`, reescreve: `TODAS` é a faixa
toda, `ESTA_E_SEGUINTES` vai de `numero` ao fim da faixa, `SO_ESTA` é só `numero`.

- **Lança:** `Parcela <n> fora da faixa <inicial> a <final>` quando `numero` não é inteiro da
  faixa.

### `planejarDivisao(faixa, numero, alcance): PlanoDeDivisao`

Decide o plano a partir do alcance.

- **Regra:** o pedaço de **antes** do alcance, quando existe, é o que o original mantém; o de
  **depois** vira o terceiro lançamento. Sem pedaço de antes, o original fica com o de depois e
  não sobra terceiro. Alcance que cobre a faixa inteira é `NO_LUGAR`.
- **Por quê:** o pedaço de antes é onde mora o mês travado no caso comum, e assim o original
  nunca muda de id nem de linha. No segundo caso, sem pedaço de antes, o original também não
  move linha nenhuma.
- **Lança:** o mesmo de `alcanceDaFaixa`.

### `limitesDeParcelas(alcance, totalAntigo): LimitesDeParcelas`

Os totais que `faixaEscrita` aceita para este alcance: o `min` e o `max` do campo Parcelas, e o
que a recusa do servidor devolve.

- **Regra:** **só o alcance que chega à última parcela da compra muda o total**, de
  `alcance.inicial` a `MAXIMO_DE_PARCELAS`. Qualquer outro tem mínimo e máximo iguais ao total
  de antes.
- **Por quê:** os pedaços de uma compra não se sobrepõem, e quem garante isso é esta regra.
  Um pedaço que para antes tem as parcelas seguintes em outro lançamento, vivo ou na lixeira, e
  nenhum índice pega a sobreposição. Ver
  [a decisão](../decisoes.md#só-o-pedaço-que-chega-à-última-parcela-muda-o-total) e a armadilha
  25 em [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam).

### `faixaEscrita(alcance, totalAntigo, totalNovo): Faixa | null`

A faixa que o pedaço reescrito ocupa depois da edição, com o total novo.

- **Regra:** se o alcance ia até a última parcela, a faixa acompanha o total novo, e é assim
  que "esta e as seguintes" renegocia o resto. Se parava antes, nada muda: a ponta fica onde
  estava, e o total também.
- **Recusa:** `null` quando `totalNovo` não é inteiro ou está fora de `limitesDeParcelas`.

### `descreverLimitesDeParcelas(limites): string`

A frase da recusa de um total fora dos limites. Com os dois limites iguais, `Nesta parte da
compra, o total tem que continuar em <n> parcelas.`; senão, `O total de parcelas tem que ficar
entre <mínimo> e <máximo>.`

- **Por quê:** com os limites iguais a frase não diz o motivo. O caso comum é o pedaço que
  para antes da última, mas uma compra de `MAXIMO_DE_PARCELAS` editada na última parcela dá o
  mesmo par.

### `parcelasDaFaixa(faixa, referencia): ParcelaAlvo[]`

As parcelas de uma faixa e o mês de cada uma, a partir de uma parcela conhecida (`referencia`,
com número e competência): a competência de cada parcela é a da referência deslocada pela
diferença de números. É o que alimenta `acharTrava`.

### `rotuloDaFaixa(faixa, numeroParcelas): string | null`

Como a busca e a lixeira descrevem um lançamento que não tem a compra inteira: `"parcela 3 de
12"` ou `"parcelas 3 a 5 de 12"`. `null` quando a faixa é a compra toda: aí o "12x" de sempre
basta.

## trava.ts

Qual parcela bate numa fatura travada, e a frase que diz isso. Fatura travada é somente-leitura
e congela as parcelas daquele mês, só elas:
[regras de negócio](../regras-de-negocio.md#trava) e
[trava por parcela](../specs/2026-11-19-trava-por-parcela-design.md). Também mora aqui o aviso
do campo Fatura quando a data diverge dela.

Tipos: `FaturaTravada`, `ParcelaAlvo`, `Trava`. `FaturaTravada` é `{ contaId, competencia }`;
`ParcelaAlvo`, `{ numero, competencia }`, a parcela pelo que a barreira precisa saber dela;
`Trava`, o que a recusa diz: o número da parcela, o total de parcelas, a competência e o nome
da conta.

### `RAIO_DA_FATURA = 12`

Quantos meses o seletor de Fatura mostra para cada lado do mês da tela, via `mesesAoRedor`.

### `competenciasTravadasDaConta(travadas, contaId): Set<Competencia>`

As competências travadas de uma conta, a partir da lista de todas as faturas travadas.

### `acharTrava(parcelas, travadas): ParcelaAlvo | null`

A primeira parcela, pelo número, que cai num mês travado. `null` quando nenhuma cai.

- **Regra:** a trava congela **parcela**, não lançamento: quem chama passa só as parcelas que a
  operação apaga ou grava.
- **Por quê:** barrar por parcela que a operação não alcança era o defeito que impedia editar
  dezembro de um parcelado que passava por novembro travado. Sobre barrar também o destino de uma
  parcela movida, ver a armadilha 3 em [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam).

### `descreverTrava(trava): string`

A frase da recusa: `A parcela 3 cai em outubro de 2026, e a fatura do C6 desse mês está
travada. Destrave-a no Resumo de outubro para mudá-la.` Para lançamento de uma parcela só,
`Esse lançamento` e `mudá-lo`.

- **Por quê:** a mensagem antiga, "Esse mês já está fechado", fazia pensar no mês aberto na tela,
  e quem a obedecia ia procurar o Destravar na fatura errada. Por isso nomeia a parcela, o mês e
  a conta.

### `divergenciaDaData(dataCompra, conta, fatura, numero): Competencia | null`

Em que Fatura a parcela `numero` cairia pela data, quando isso difere da Fatura escolhida.

- **Regra:** `null` quando concordam, e quando a data ainda não é uma data completa `AAAA-MM-DD`
  ou não existe (31 de fevereiro): o aviso não é lugar para lançar. Conta de cartão com dia de
  fechamento usa `competenciaDeCartao`; qualquer outra, `competenciaDeContaExterna`.
- **Por quê:** compara as competências **base**, e não as Faturas. A parcela 9 de uma compra de
  abril, aberta em dezembro, concorda com a data, ainda que dezembro não seja abril. Ver o campo Fatura em
  [regras de negócio](../regras-de-negocio.md#o-campo-fatura).

## rateio.ts

A divisão de um lançamento de escopo `CONJUNTO` entre os membros: 50/50 por padrão, e a soma das
cotas é sempre exatamente o valor rateado. O rateio é do valor da parcela:
[regras de negócio](../regras-de-negocio.md#3-rateio) e
[decisões](../decisoes.md#o-rateio-é-calculado-sobre-o-valor-da-parcela).

Tipos: `PesoRateio`, `Cota`. `PesoRateio` é `{ membroId, percentual }`; `Cota`,
`{ membroId, valorCentavos }`.

### `pesosMeioAMeio(membroIds): PesoRateio[]`

Divisão igual entre os membros informados, na ordem em que vierem: cada um com
`100 / membroIds.length` por cento.

- **Por quê:** a lista vazia é recusada porque, sem a recusa, o `map` devolveria `[]` em silêncio
  e um lançamento de conjunto seria gravado com **zero** rateios. `calcularResumo` passaria a
  lançar `Parcela de conjunto sem rateio` e o mês inteiro deixaria de abrir, longe da gravação
  que causou. É alcançável no dia em que existir ação de desativar pessoa. Ver a armadilha 12
  em [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam).
- **Lança:** `Rateio exige ao menos um membro` para lista vazia.

### `ratear(valorCentavos, pesos): Cota[]`

Divide um valor entre membros conforme os percentuais, uma cota por peso, na mesma ordem.

- **Regra:** cada cota é o valor vezes o percentual, truncado em centavos; o resto vai para o
  **primeiro** peso da lista, sempre, e nunca alterna. Valor negativo (estorno) é rateado sobre o
  valor absoluto e o sinal volta no fim, então o resto continua indo para o primeiro.
- **Por quê:** a função não decide **quem** é o primeiro, só respeita a ordem que recebeu. Quem
  monta a lista decide, na leitura (`src/server/repositorios/resumo.ts`), pelo campo
  `Membro.absorveSobra`. O resultado não depende do histórico e pode ser conferido na mão:
  [decisões](../decisoes.md#a-sobra-de-centavos-vai-sempre-para-o-mesmo-membro). Uma planilha que
  arredonda as duas metades para cima cria um centavo que ninguém paga (armadilha 15 em
  [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam)).
- **Lança:** `Rateio exige ao menos um membro` para lista vazia; `Percentuais devem somar 100,
  somaram <n>` quando a soma foge de 100 por mais de 1e-9.

## recorrencia.ts

A data do lançamento que uma recorrente gera, e a triagem do que ainda falta lançar numa
competência. Recorrente vira lançamento por clique, não por abrir o mês:
[regras de negócio](../regras-de-negocio.md#8-despesas-recorrentes) e
[decisões](../decisoes.md#recorrente-vira-lançamento-por-clique-não-por-abrir-o-mês).

Tipos: `ContaDaRecorrente`, `RecorrenteParaTriagem`. `ContaDaRecorrente` é o que da conta decide
a data (`tipo` e `diaFechamento`); `RecorrenteParaTriagem`, o mínimo que a triagem precisa saber
de uma recorrente (`id`, `ativa`, `competenciaInicio`, `contaId`).

### `dataDaRecorrente(competencia, diaDoMes, conta): DataISO`

A data de compra do lançamento que uma recorrente gera para uma competência.

- **Regra:** em conta externa a data é o `diaDoMes` dentro da própria competência, limitado ao
  último dia do mês. Em cartão é a regra do cartão lida ao contrário: `competenciaDeCartao`
  responde "esta compra cai em que fatura?", e aqui a fatura é dada e a pergunta é "em que dia a
  cobrança aconteceu para cair nela?". Cobrança no dia 15, num cartão que fecha dia 4, pertence à
  fatura do mês **seguinte**, então a recorrente de dezembro é datada de 15 de novembro, igual ao
  extrato. Dia até o fechamento fica no mês da competência; dia depois do fechamento, no mês
  anterior.
- **Por quê:** o resultado é conferido pela própria `competenciaDeCartao` antes de sair, e isso
  não é zelo. Editar um lançamento recalcula a competência a partir da data, e uma data que não
  reproduz a competência faria o lançamento mudar de mês sozinho na primeira edição. A conta
  ingênua falha no dia 31 com fechamento 30 e competência de março: a cobrança cairia em
  fevereiro, que não tem dia 31; o dia vira 28, o fechamento de fevereiro também vira 28, e
  28 <= 28 põe a compra na fatura de fevereiro. Nesse caso vale o dia 1 da competência, que cai
  nela com qualquer fechamento. A recorrente gera uma por competência, sempre. Ver
  [a decisão](../decisoes.md#a-data-é-conferida-contra-a-regra-de-competência).
- **Lança:** `Dia da recorrente invalido: <n>` para o que não é inteiro de 1 a 31;
  `Conta de cartao sem dia de fechamento` para cartão com `diaFechamento` nulo; `Competencia
  invalida` para competência fora de `AAAA-MM`.

### `recorrentesPendentes(recorrentes, competencia, jaGeradas, contasTravadas): T[]`

Quais recorrentes ainda faltam lançar numa competência, na ordem em que vieram. `T` estende
`RecorrenteParaTriagem`, e o que sai é do tipo que entrou.

- **Regra:** ficam de fora a que está desativada; a que só começa depois da competência; a que
  já gerou lançamento para ela, **mesmo que o lançamento esteja na lixeira**; e a de conta com
  fatura travada nesta competência. `jaGeradas` são os ids das recorrentes que já geraram, e
  `contasTravadas`, os ids das contas travadas, ambos montados por quem chama.
- **Por quê:** excluir o lançamento gerado é o jeito de pular um mês, e o sistema tem que
  lembrar que aquele mês já foi tratado. E oferecer o clique para o servidor recusar seria pior
  que não oferecer.

## busca.ts

A busca do Despesas, pura. O repositório carrega os lançamentos e filtra com estas funções, em
memória: o Postgres não ignora acento sem a extensão `unaccent`, e a regra inteira morando aqui
é o que a torna testável em milissegundos. Ver
[a decisão](../decisoes.md#a-busca-em-memória-no-despesas-e-sem-categoria-no-texto),
[regras de negócio](../regras-de-negocio.md#13-busca) e
[o design da busca](../specs/2026-11-17-busca-design.md).

### `Busca`, `CandidatoDaBusca`

Tipos: `Busca`, `CandidatoDaBusca`. `Busca` é o termo já interpretado: `palavras`, as palavras
normalizadas, todas obrigatórias, e `centavos`, o termo lido como dinheiro quando tem forma de
valor, ou `null`. `CandidatoDaBusca` é o mínimo de um lançamento que a busca olha: a descrição,
o `terceiroNome` quando é reembolso com terceiro, e **todas** as parcelas, canceladas inclusive,
porque o total da compra é a soma de todas.

### `normalizarTexto(texto): string`

Sem acento e em minúscula: `"Farmácia"` e `"farmacia"` viram a mesma coisa. Também é o que
`chaveDoTerceiro` usa.

- **Por quê:** o NFD separa a letra do acento, e a faixa U+0300 a U+036F é a dos acentos
  combinantes, que cobre o português inteiro, cedilha inclusive. É a faixa, e não `\p{M}`,
  porque o `target` do tsconfig é ES2017 e o escape de propriedade Unicode só existe a partir do
  ES2018. A caixa é `toLocaleLowerCase('pt-BR')`.

### `interpretarBusca(termo): Busca | null`

Lê o termo digitado. `null` para termo vazio ou só de espaços: "não busque".

- **Regra:** as palavras são o termo normalizado, separado por espaço. `centavos` só é preenchido
  se o termo inteiro **tem forma de valor**: `R$` opcional, sinal opcional, dígitos, ponto e
  vírgula. `"89,90"`, `"R$ 89,90"`, `"89"` e `"1.025,51"` têm; `"89.90"` tem a forma, mas o
  leitor o recusa por ambíguo, então vale só como texto.
- **Por quê:** a guarda de forma existe porque `reaisParaCentavos` descarta tudo o que não é
  dígito antes de ler, o que é certo no campo de valor do painel e errado aqui: `"uber 89"`
  viraria R$ 89,00, e a busca acharia toda compra de 89 reais.

### `correspondeABusca(busca, candidato): boolean`

Casa por texto **ou** por valor: os dois critérios se somam, nunca se excluem.

- **Regra:** por texto, todas as palavras aparecem, em qualquer ordem, na descrição ou no nome do
  terceiro. Por valor, o valor exato **sem sinal**: de uma parcela não cancelada, ou do total
  (soma de todas as parcelas, canceladas inclusive).
- **Por quê:** o extrato e a memória raramente carregam o sinal, e `"50,00"` tem que achar o
  estorno de -50,00. A parcela cancelada não casa pelo próprio valor, porque não aparece em mês
  nenhum, mas entra no total, que é o valor da compra (invariante 4 do `CLAUDE.md`).

### `competenciaDeDestino(competenciasAtivas, origem): Competencia | null`

Para qual mês o clique no resultado leva: a competência de onde a pessoa veio, se o lançamento
tem parcela ativa nela; senão, a primeira, onde a compra entrou. `null` quando não há parcela
ativa, porque não existe mês em que a linha esteja visível.

- **Por quê:** quem busca `"89,90"` olhando novembro quer a parcela de novembro.

## terceiro.ts

Quem vai devolver um reembolso. É cadastro próprio, como a categoria, e o lançamento de
reembolso aponta para um. Nasceu em
[terceiros como cadastro](../specs/2026-12-09-terceiros-como-cadastro-design.md); antes era o
texto livre `devedorNome`, e somar por texto juntava errado.

Tipos: `SituacaoDoNome`.

### `MAXIMO_DO_NOME_DO_TERCEIRO = 80`

O teto do nome. É o mesmo do campo de texto livre de antes, para os nomes que já existiam
caberem.

### `nomeDoTerceiro(nome): string`

O nome como é gravado e exibido: pontas aparadas e espaços do meio reduzidos a um. Maiúscula e
acento ficam como a pessoa digitou.

### `chaveDoTerceiro(nome): string`

A chave que decide se dois nomes são o mesmo terceiro: sem acento, em minúsculas e sem espaço
sobrando. `"Fulana"`, `"fulana"` e `"  FULÂNA "` dão a mesma chave, que é coluna única no
banco. Nome vazio dá `''`.

- **Regra:** é a única cópia da regra. A função SQL `chave_terceiro`, que a repetia para a
  migration dos terceiros, saiu na segunda migration do bloco 3 (ver
  [decisões](../decisoes.md#a-regra-da-chave-existe-duas-vezes-no-domínio-e-em-sql)).

### `situacaoDoNome(nome, terceiros): SituacaoDoNome`

O que vai acontecer com o nome digitado no painel quando o lançamento for salvo: `VAZIO`, nada
a resolver; `CADASTRADO`, um terceiro que já existe; `ARQUIVADO`, um arquivado que volta para a
lista; `NOVO`, um terceiro que será criado. Compara pela chave, como a gravação.

## a-receber.ts

O agrupamento da seção *A receber de terceiros* do Resumo: o total de cada terceiro para cobrar
no mês. É puro porque é dinheiro somado. Ver
[regras de negócio](../regras-de-negocio.md#a-seção-a-receber-de-terceiros) e o
[design dos terceiros](../specs/2026-12-09-terceiros-como-cadastro-design.md).

### `LinhaParaAgrupar`, `GrupoDoTerceiro`

Tipos: `LinhaParaAgrupar`, `GrupoDoTerceiro`. `LinhaParaAgrupar` é o mínimo de uma linha do A
receber: `terceiroId` e `terceiroNome` (ambos `null` para o reembolso antigo, de antes de o
terceiro ser obrigatório), `valorCentavos`, que é o valor **da parcela**, o que cai neste mês, e
`recebido`, se já devolveram esta parcela. `GrupoDoTerceiro<L>` é o grupo: o terceiro (`null` no
grupo *Sem terceiro*), as `linhas` na ordem em que chegaram, `totalCentavos` e `abertoCentavos`,
a soma das ainda não devolvidas.

### `agruparPorTerceiro(linhas): GrupoDoTerceiro<L>[]`

Um grupo por terceiro. `L` estende `LinhaParaAgrupar`, e as linhas voltam inteiras, do tipo que
entraram.

- **Regra:** em ordem alfabética do nome, sem diferença de acento nem de caixa; o grupo sem
  terceiro, se houver, por último. Dentro do grupo, as linhas seguem a ordem de chegada, que é a
  do repositório: data da compra e depois parcela. O nome do grupo sem terceiro é sempre `null`.
- **Por quê:** agrupa pelo **id**, e não pelo nome. Dois terceiros nunca têm a mesma chave, mas o
  id é o que a linha carrega de certo.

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

## partes.ts

A compra dividida: uma compra cujo valor se divide em partes, cada uma com o seu destino. A parte
é da compra; o que aparece num mês é a **fatia** dela na parcela daquele mês, calculada na
leitura, como a cota do rateio. Ver o
[design da compra dividida](../specs/2026-12-13-compra-dividida-design.md) e as
[regras de negócio](../regras-de-negocio.md#16-compra-dividida).

### `DestinoDaParte`, `ParteDigitada`, `ParteDaCompra`, `QuemAdiantou`

Tipos. `DestinoDaParte` é `MEMBRO`, `CONJUNTO` ou `TERCEIRO`. `ParteDigitada` é a parte como o
painel manda: o membro pelo id, o terceiro pelo **nome** digitado (o id só existe depois da
gravação resolver o nome). `ParteDaCompra` é o mínimo de uma parte gravada para fatiar e
desdobrar: destino, `membroId` (só em `MEMBRO`) e o valor. `QuemAdiantou` é o escopo e o membro
do lançamento, que numa compra dividida dizem quem adiantou o dinheiro das partes de terceiros.

### `ItemDaParcela`, `CompraDoResumo`

Tipos. `ItemDaParcela<P>` é uma parte numa parcela: a parte inteira (do tipo que entrou), a
fatia, e o escopo, o membro e a marca de reembolso com que ela entra no Resumo e na grade.
`CompraDoResumo` é o que `itensDoResumo` precisa do lançamento: conta, escopo, membro, a marca de
reembolso, os pesos do rateio e as partes (vazio na compra sem divisão).

### `MAXIMO_DE_PARTES`

20: o teto de partes numa compra, no esquema da action e no botão *+ Parte*. Só impede entrada
absurda.

### `fatiasDaParcela(valorParcela, valores): Centavos[]`

A fatia de cada parte numa parcela.

- **Regra:** a parcela na proporção de cada valor sobre **a soma dos valores**, truncada nos
  centavos; a sobra vai para a **primeira** parte; a soma das fatias é sempre exatamente a
  parcela. Parcela negativa dá fatias negativas.
- **Por quê:** proporção sobre a soma das partes, e não sobre o valor da compra, para que cada
  parcela continue somando certo mesmo se as duas coisas divergirem (o código do bloco 2, numa
  volta pela Vercel, muda o valor de uma compra dividida sem saber das partes). A sobra na
  primeira parte é a mesma escolha do rateio: determinística, nunca alterna. A conta é em
  `BigInt` porque parcela vezes parte passa de 2^53 em valor grande.
- **Lança:** `Partes sem valor para fatiar a parcela`, para lista vazia ou soma ≤ 0. A validação
  impede isso antes de qualquer gravação, então é defeito.

### `escalarPartes(partes, valorCentavos): ParteDigitada[]`

As mesmas partes levadas a outro valor, na mesma proporção (`fatiasDaParcela`).

- **Regra:** o destino e o nome ficam; só o valor muda.
- **Por quê:** editar *só esta* muda o valor de uma parcela e cria um lançamento para ela; as
  partes dele precisam somar o valor novo para a próxima edição não recusar. As fatias exibidas
  são as mesmas que a proporção daria sem escalar.

### `descreverSoma(soma, valor): string`

O totalizador do painel: "R$ 200,00 de R$ 300,00 — faltam R$ 100,00", "… — passou R$ 20,00",
ou só "R$ 300,00 de R$ 300,00" quando fecha.

### `problemaDasPartes(partes, valorCentavos, adiantou): string | null`

O que impede salvar, sem olhar a soma.

- **Regra:** nesta ordem: menos de duas partes; compra de valor ≤ 0 (*Estorno não se divide*);
  parte de valor ≤ 0; parte de terceiro sem nome; destino repetido (membro pelo id, Conjunto,
  terceiro pela [chave](#chavedoterceironome-string)); parte de terceiro sem quem adiantou
  (`PESSOAL` sem membro). Devolve a frase de tela, com acento.
- **Por quê:** separada de `validarPartes` porque o painel mostra a soma no totalizador a cada
  tecla, e repetir ali "as partes não fecham" seria dizer a mesma coisa duas vezes.

### `validarPartes(partes, valorCentavos, adiantou): string | null`

`problemaDasPartes` e, se nada impede, a soma: "As partes não fecham com o valor da compra:
‹descreverSoma›." `null` é válido.

- **Regra:** a soma fecha com o valor **digitado**, na mesma unidade: o total quando se digitou o
  total, a parcela quando se digitou a parcela.
- **Por quê:** o painel e a gravação chamam a mesma função, e o servidor recusa com a mesma frase
  que o painel mostrou.

### `desdobrarParcela(valorParcela, partes, adiantou): ItemDaParcela<P>[]`

Uma parcela de compra dividida em itens, um por parte, na ordem das partes.

- **Regra:** `MEMBRO` vira `PESSOAL` daquele membro; `CONJUNTO` vira `CONJUNTO`; `TERCEIRO` vira
  reembolso com o escopo e o membro de quem adiantou. O valor é a fatia.
- **Lança:** `Parte de membro sem membro`, para uma parte `MEMBRO` com `membroId` nulo: a
  gravação nunca a cria.

### `itensDoResumo(compra, valorParcela): ParcelaResumo[]`

Os itens que [`calcularResumo`](#calcularresumoparcelas-membroids-contaids-resumomes) consome
para uma parcela.

- **Regra:** a compra sem divisão é um item, como sempre foi (`PESSOAL` com o membro, se houver;
  `CONJUNTO` com as cotas de `ratear` sobre a parcela). A dividida é um item por parte, pelo
  `desdobrarParcela`, e o Conjunto de cada parte é rateado sobre a **fatia**.
- **Por quê:** `calcularResumo` já soma item a item e não muda; muda só o que entra nele. O
  *Somado* continua sendo a soma das parcelas inteiras, porque a soma das fatias é a parcela.

### `valorDoCasal(valorParcela, partes): Centavos`

A soma das fatias que não são de terceiro: o que os gráficos contam de uma parcela dividida.
Zero quando todas as partes são de terceiros.

### `nomesDosTerceiros(nomes): string | null`

Os nomes juntos como se fala: "Fulana", "Fulana e Beltrana", "Fulana, Beltrana e Ciclana";
`null` sem nome. A busca casa e mostra *a receber de* com eles.

## agrupamento.ts

Agrupa itens por chave e soma, para a tela não precisar contar.

Tipos: `ItemAgrupavel`, `Grupo`. `ItemAgrupavel` é `{ chave, valorCentavos }`; `Grupo<T>`,
`{ chave, itens, subtotalCentavos, quantidade }`.

### `agrupar(itens, ordemDasChaves): Grupo<T>[]`

Agrupa os itens por chave, somando o subtotal e contando a quantidade de cada grupo. `T` estende
`ItemAgrupavel`.

- **Regra:** a saída segue `ordemDasChaves`, e não a ordem de chegada dos itens: é o parâmetro que
  decide em que coluna cada grupo aparece. Chave sem nenhum item **ainda entra**, com subtotal
  zero e lista vazia, porque a tela espera uma coluna por chave, e não só as que tiveram
  lançamento no mês.
- **Por quê:** lança em vez de descartar ou duplicar em silêncio. Chave repetida na ordem
  devolveria o mesmo grupo duas vezes e contaria o subtotal em dobro, e a soma dos subtotais
  deixaria de fechar com o total dos itens sem ninguém perceber: bug já pago nesta base. Não
  envolva em `try/catch`; ver a
  [Camada 1](../arquitetura.md#camada-1--srcdomain).
- **Lança:** `Chave repetida em ordemDasChaves: <chave>` e `Chave desconhecida em agrupamento:
  <chave>` para item cuja chave não está na ordem. (`Falha interna: acumulador ausente` é
  inalcançável depois da primeira checagem.)

## conferencia.ts

O valor somado pelo sistema contra o valor real do extrato. Regras em
[regras de negócio](../regras-de-negocio.md#conferência).

Tipos: `SituacaoConferencia`, `Conferencia`. `SituacaoConferencia` é `SEM_EXTRATO`, `BATE`,
`FALTA_LANCAR` ou `SOBRA_LANCAMENTO`; `Conferencia`, `{ somado, real, diferenca, situacao }`.

### `conferir(somado, real): Conferencia`

Compara o que o sistema somou com o valor real do extrato.

- **Regra:** `real` nulo é `SEM_EXTRATO`, com `diferenca` nula. Senão, `diferenca = real - somado`:
  zero é `BATE`; positiva é `FALTA_LANCAR` (o extrato tem mais do que foi lançado); negativa é
  `SOBRA_LANCAMENTO`.

## totais.ts

A matriz de pessoas por contas de um mês, reproduzindo a escada da planilha. É a conferência que
o roteiro de [verificação visual](../verificacao-visual.md) faz na tela. Regras em
[regras de negócio](../regras-de-negocio.md#4-totais-do-mês).

Tipos: `ParcelaResumo`, `LinhaMatriz`. `ParcelaResumo` é a parcela como o cálculo a vê: `contaId`,
`escopo`, `membroId` (nas pessoais), `valorCentavos`, `cotas` (nas de conjunto) e `ehReembolso`,
quando alguém de fora vai devolver. `LinhaMatriz` é `Record<string, Centavos>`: o `contaId` de
cada coluna para o valor, mais `COLUNA_TOTAL`.

### `COLUNA_TOTAL = 'TOTAL'`

A chave da coluna que soma todas as contas.

### `ResumoMes`

O que `calcularResumo` devolve. Todas as linhas são abertas por conta, com a coluna `COLUNA_TOTAL`.

- `contas`: os ids das contas, na ordem recebida.
- `pessoal[membroId]`: o que a pessoa gastou só dela, sem reembolso.
- `conjunto`: o gasto de conjunto, sem reembolso.
- `metade[membroId]`: a cota de cada pessoa no conjunto.
- `totalGeral[membroId]`: `pessoal + metade`.
- `reembolso[membroId]`: o que alguém de fora deve devolver, por pessoa. Fica **fora** de
  `pessoal`, `conjunto`, `metade` e `totalGeral`, e **dentro** de `somado`.
- `totalComReembolso[membroId]`: `totalGeral + reembolso`, o que cada pessoa paga no mês, por
  conta e no total. É o número do cartão do Resumo e da faixa do Despesas.
- `somado`: a fatura. Para uma conta de cartão, é a coluna do `SOMADO` da planilha.

As identidades: `somado = soma dos totalGeral + soma dos reembolso`, e por isso
`somado = soma dos totalComReembolso`, coluna por coluna. A planilha não tinha a linha A
RECEBER, e por isso nela o `SOMADO` fechava com a soma dos `TOTAL GERAL`; aqui não fecha quando
há reembolso, e não deveria. Ver
[o reembolso fica na fatura](../decisoes.md#o-reembolso-sai-do-gasto-e-fica-na-fatura-numa-linha-própria)
e [o total de cada pessoa](../decisoes.md#o-cartão-de-cada-pessoa-mostra-o-que-ela-paga-no-mês-com-o-a-receber).

### `calcularResumo(parcelas, membroIds, contaIds): ResumoMes`

Calcula a matriz do mês a partir das parcelas já filtradas pelo chamador.

- **Regra:** o reembolso desvia para a linha própria **antes** de qualquer acúmulo de gasto. O
  pessoal vai para `reembolso` do membro; o de conjunto não entra em `conjunto` nem em `metade`,
  porque essas duas linhas respondem "quanto o casal gastou junto" e isto não é gasto, e a cota
  de cada um vira o que ele tem a receber. A fatura é a fatura: `somado` acumula toda parcela,
  reembolso ou não, porque o dinheiro saiu da conta.
- **Por quê lança:** é proposital. Entrada incoerente é dado corrompido, e alguém precisa saber;
  não envolva em `try/catch` para "a tela não quebrar". As validações de membro e de rateio
  valem também para o reembolso: um reembolso mal formado tem que gritar igual. Quem transforma
  o lance em mensagem é `src/app/(app)/error.tsx`. Ver a
  [Camada 1](../arquitetura.md#camada-1--srcdomain) e a armadilha 12, um caso em que a função
  lançava com dado válido no banco.
- **Lança:** `Conta desconhecida no resumo: <id>`; `Parcela pessoal sem membro`;
  `Membro desconhecido no resumo: <id>`; `Parcela de conjunto sem rateio`;
  `Rateio nao fecha com o valor da parcela`; `Membro desconhecido no rateio: <id>`.

## graficos.ts

As três agregações dos gráficos, puras. Os três gráficos e por que não os quatro da spec:
[decisões](../decisoes.md#os-gráficos-três-e-por-que-não-os-quatro-da-spec). A projeção está em
[regras de negócio](../regras-de-negocio.md#9-projeção-e-alerta).

Tipos: `ParcelaDeGrafico`, `FatiaDeCategoria`, `MesDaEvolucao`, `MesProjetado`, `Projecao`.
`ParcelaDeGrafico` é a parcela reduzida ao que os gráficos precisam: competência, `numero`,
valor, nome e cor da categoria. `numero` é o que separa "compra feita neste mês" de "parcela de
compra anterior". `FatiaDeCategoria` é `{ nome, cor, valorCentavos }`. `MesDaEvolucao` é a
competência, `novasCentavos` (parcelas de número 1, compras começadas naquele mês),
`anterioresCentavos` (número maior que 1, compromisso de compra anterior) e `totalCentavos`.
`MesProjetado` é `{ competencia, valorCentavos }`. `Projecao` é `meses`, `totalCentavos` (tudo
que já está comprometido daqui pra frente) e `ultimaCompetencia`, a última com parcela ou
`null` se não houver nenhuma.

### `rankingDeCategorias(parcelas): FatiaDeCategoria[]`

O ranking de categorias de **uma** competência, da maior para a menor.

- **Regra:** soma por nome de categoria. Categoria sem gasto no mês, ou que zerou por estorno,
  não aparece. Empate desempata por nome (`localeCompare` em `pt-BR`). Quem chama passa só as
  parcelas da competência.
- **Por quê:** barra de valor zero ocupa linha e não diz nada; e a ordem não pode dançar entre
  dois renders com os mesmos dados, porque isso faz a pessoa duvidar do que está vendo.

### `evolucaoMensal(parcelas): MesDaEvolucao[]`

A evolução mês a mês, separada em **compras novas** e **parcelas de compras anteriores**, em
ordem cronológica.

- **Regra:** meses sem nenhuma parcela **não entram**: a série é esparsa de propósito, e quem
  desenha decide se preenche o buraco.
- **Por quê:** a separação é o que impede o gráfico de mentir. Um mês em que ninguém lançou nada
  ainda tem valor, porque parcelas de compra antiga caem nele, e uma linha única o desenharia
  como "gasto daquele mês". Empilhadas as duas séries, um mês só de compromisso antigo mostra
  a faixa de novas vazia; e uma queda nos meses à frente se lê como parcelado terminando, e não
  como "gastando menos". Inventar zero afirmaria um mês de gasto zero, que é diferente de não
  haver registro. Ver
  [a evolução empilhada](../decisoes.md#a-evolução-mensal-é-empilhada-para-não-mentir).

### `projecao(parcelas, aPartirDe): Projecao`

O que já está comprometido **depois** de `aPartirDe`, mês a mês e no total.

- **Regra:** exclui a própria competência de referência. Não há estimativa nenhuma: cada real é
  uma parcela já gravada.
- **Por quê:** a pergunta é a que a planilha nunca soube responder, porque uma aba por mês não
  enxerga a parcela que ainda vai cair. A competência de referência é o presente, e já aparece
  inteira no Resumo e na evolução; incluí-la mistura o que falta pagar com o que já foi.

## fixtures/mes-de-referencia.ts

Um mês **inventado** para os testes de total. Os números não são do casal, de propósito: o
repositório é público e não recebe dado financeiro, nem como fixture. A conferência contra a
planilha de verdade é feita na tela, pelo roteiro de [verificação visual](../verificacao-visual.md);
e os totais desta fixture são a prova de paridade do cálculo, descritos em
[regras de negócio](../regras-de-negocio.md#4-totais-do-mês).

Os valores são redondos para poderem ser somados na mão. O conjunto, R$ 101,01, é **ímpar** de
propósito: é o único jeito de a sobra de centavos aparecer no teste. A fixture o divide com a
sobra indo para Nick, o mesmo destino de `Membro.absorveSobra` no banco, e com `trunc` em vez
de `floor`, para a sobra continuar com ele também quando o valor é negativo.

### `NARDY`, `NICK`, `C6`, `EXTERNA`

Constantes: `NARDY`, `NICK`, `C6`, `EXTERNA`. Os ids fictícios dos dois membros e das duas
contas, uma de cartão e uma externa.

### `PARCELAS_DO_MES`

As oito parcelas do mês, como `ParcelaResumo[]`: três pessoais de Nardy no cartão (soma 423,75),
três pessoais de Nick no cartão (500,75), o conjunto de 101,01 no cartão (Nardy 50,50 e Nick
50,51) e uma pessoal de Nick fora do cartão (80,00). O `Somado` do cartão dá 1.025,51.
