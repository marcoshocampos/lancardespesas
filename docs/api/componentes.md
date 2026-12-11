# Componentes

A camada de tela, em `src/components/`. Componente não faz I/O próprio: lê o que a página lhe
passa e grava por server action. As primitivas do shadcn, em `ui/`, ficam fora deste arquivo.
O mapa das pastas está em [`arquitetura.md`](../arquitetura.md#camada-3--srccomponents).

## despesas/chips-conta.tsx

Os chips de filtro por conta, no topo da grade. Recebe `competencia`, `contas` e
`contaSelecionada`. "Todos" limpa o filtro, e cada chip de conta leva `conta` para a query
string, preservando a competência. São links comuns: filtrar é navegar, sem estado aqui.

A página passa a lista do mês (`contasDoMes`), e não só as ativas: filtrar por uma conta
aposentada é a única forma de olhar o que ela ainda tem naquele mês.

## despesas/grade-lancamentos.tsx

Componente de cliente. A grade do mês, uma linha por **parcela** (nunca por lançamento, ver
[a grade mostra parcela](../decisoes.md#a-grade-mostra-parcela-nunca-lançamento)), dividida em
seções: uma por membro, na ordem de criação que a página já usa, e a do Conjunto por último.
`agrupar` ([`dominio.md`](dominio.md#agrupamentots)) devolve um grupo por chave dessa mesma
lista, na mesma ordem, e é isso que mantém `secoes[i]` e `grupos[i]` descrevendo a mesma seção.
Faltar um grupo é erro interno e lança.

Recebe as linhas do mês e as listas de apoio do painel. As duas listas de contas não se
misturam:

- `contasDoMes`: as ativas mais as que têm parcela no mês. Descreve o que o mês contém, e
  alimenta os chips e o nome da conta no estado vazio. Uma conta desativada com histórico no
  mês está aí, e tem que estar.
- `contasAtivas`: só as ativas, o que se pode fazer agora. Alimenta o select de conta do painel
  e mais nada, porque conta aposentada nunca pode ser oferecida para lançamento novo. Não junte
  as duas listas.

`categorias` traz **todas**, arquivadas incluídas, e `terceiros` também (o painel sugere só os
ativos e avisa quando o nome digitado é de um arquivado). `travadas` são as faturas travadas
perto da tela, e `hoje` é a data de São Paulo vinda do servidor, a *Data da compra* inicial.

O que a grade faz que a tela não mostra:

- **Dois estados vazios.** Mês sem lançamento algum e filtro de conta que não bateu com nada
  têm causas diferentes, e a saída de um é lançar, a do outro é limpar o filtro. O estado do
  filtro usa o nome da conta pela lista do mês, para uma conta desativada não virar "desta
  conta".
- **Painel.** `estado` (`ModoPainel | null`) decide se o painel está aberto e em que modo.
  O botão do topo abre o modo criar; o flutuante abre o mesmo modo com `focoAoFechar` apontando
  para si, para o painel devolver o foco a ele e não rolar a página até o botão do topo.
- **Seções minimizadas num cookie, lido por `useSyncExternalStore`.** O cliente lê o cookie na
  hora, e o servidor entrega o valor que a página leu (`minimizadasIniciais`) como snapshot,
  para a hidratação bater. Não nasça estado da prop: no Voltar e no Avançar o roteador do Next
  reaproveita os dados da página sem consultar o servidor, e a prop chega com o cookie de antes
  dos cliques, o que perderia a escolha no clique seguinte (armadilha 27 de
  [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam)). O cookie é gravado por
  `gravarSecoesMinimizadas`: um ano de validade, `SameSite=Lax`, sem `Secure` (em `localhost` o
  navegador descartaria o cookie, e ele não é segredo), e vazio apaga. Quem grava avisa os
  assinantes, porque mudar `document.cookie` não dispara evento algum.
- **Destaque vindo da busca.** Com `?destaque=<lancamentoId>`, a seção da linha destacada fica
  aberta enquanto o destaque estiver na URL, sem mexer no que está guardado. Trocar de mês solta
  o destaque, e a seção volta ao guardado. Clicar na seta dessa seção dispensa o destaque
  (`destaqueDispensado`) e minimiza de verdade.
- **Marca de conferido.** Lida por `useConferidos` ([abaixo](#despesasconferidosts)) e repassada
  às seções. É só visual.

Conversa com `secao-pessoa.tsx`, `painel-lancamento.tsx`, `chips-conta.tsx` e
`botao-flutuante-novo.tsx`. Os cabeçalhos da tabela estão em `CABECALHOS`, e `colSpan` das
seções vem do tamanho dessa lista.

## despesas/secao-pessoa.tsx

Componente de cliente. Uma seção da grade: o cabeçalho com a faixa de cor, o nome, a contagem e
o subtotal, seguido das linhas do grupo. Um grupo vazio ainda recebe a seção, zerada e não
omitida: quem decide mostrar o estado vazio em vez das seções é `GradeLancamentos`, olhando
todos os grupos de uma vez.

Props em `Props`: `titulo`, `cores` (uma cor pinta a faixa inteira; duas a bipartem, o caso do
Conjunto), `grupo` (`Grupo<ItemDeGrupo>`, a chave da seção mais a parcela original),
`colSpan`, `competencia`, `travadas`, `categorias`, `destaque`, `conferidos`,
`onAlternarConferido`, `minimizada`, `onAlternarMinimizada` e `onEditar`. Tipos:
`ItemDeGrupo`.

- **O cabeçalho inteiro é o botão**, e não só a seta, que é pequena. `aria-expanded` diz ao
  leitor de tela se as linhas estão à vista. Minimizada, o cabeçalho fica e as linhas somem.
- **Editar e excluir só aparecem sob o cursor**, por `opacity-0` e não por `hidden`: `hidden`
  tiraria os botões do fluxo de foco. O `focus-within` no próprio wrapper cobre o Tab chegando
  a qualquer um dos dois, sem depender do mouse. A mensagem de erro da exclusão mora dentro do
  `DialogoExclusao`, então não depende do foco ou do mouse continuarem na linha.
- **Descrição.** A linha mostra `descricaoDaLinha` ([abaixo](#despesasdescricao-da-linhats)),
  e a data repetida da linha anterior, na mesma seção, esmaece. Vazio na coluna *Parc.* quando
  a compra é à vista.
- **Linha destacada.** Quem chega da busca (`?destaque=`) precisa achar a linha sem procurar:
  ao abrir, ela rola até o centro da janela (`block: 'center'`), e o realce fica enquanto o
  destaque estiver na URL. Trocar de mês pelas setas o solta, porque a faixa monta os links só
  com competência e conta. A barra de acento fica na primeira célula e não numa borda do `tr`,
  porque borda e sombra em linha de tabela não desenham igual em todo navegador.
- **Conferida.** Marca visual guardada no navegador: apaga a linha e risca a descrição e o
  valor. A chave é `chaveDoConferido(lancamentoId, numero)`.
- O botão de editar leva o id de `idBotaoEditar(parcelaId)`, e o painel o usa como alvo do
  foco ao fechar.

## despesas/painel-lancamento.tsx

Componente de cliente. O painel lateral que cria **e** edita lançamento, abrindo pela direita
sobre a grade, que continua visível. Funde os dois formulários que existiam, um para criar e
outro para editar. O desenho está em
[a Fatura começa no mês da tela](../decisoes.md#a-fatura-começa-no-mês-da-tela-e-não-pela-data)
e
[dividir o lançamento](../decisoes.md#dividir-o-lançamento-e-não-guardar-atributo-por-parcela).
O comportamento está em [o campo Fatura](../regras-de-negocio.md#o-campo-fatura) e em
[editar parte de um parcelado](../regras-de-negocio.md#editar-parte-de-um-parcelado).

Exporta `PainelLancamento`, `ModoPainel`, `ID_BOTAO_NOVO_LANCAMENTO` e `idBotaoEditar`.

### `PainelLancamento(props)`

Props: `estado`, `contasAtivas`, `contasDoMes`, `categorias`, `terceiros`, `membros`,
`competencia`, `travadas`, `hoje` e `onFechar`.

`estado === null` fecha o painel. **Um componente, dois modos**, nunca dois componentes:

```
ModoPainel = { modo: 'criar'; focoAoFechar?: string }
           | { modo: 'editar'; linha: LinhaGrade }
```

`focoAoFechar` existe porque criar tem **dois** gatilhos: o botão do topo e o flutuante que
acompanha a rolagem. Sem ele, abrir pelo flutuante e fechar devolvia o foco ao botão do topo,
que está fora de vista, e o navegador rolava a página até lá: o mesmo salto que o flutuante
existe para evitar.

O `Sheet` fica sempre presente, para a animação de fechar tocar por inteiro. Só o `Formulario`
(interno) monta e desmonta com a troca de `estado`, e isso é feito pelo `estado &&` do pai,
**nunca por `key`**. Cada abertura, de criar ou de editar uma linha, monta uma instância nova,
com `useState` reiniciado e `defaultValue` recalculado a partir do `estado` atual. Sem isso,
reabrir o painel para outra linha mostraria o dado da linha anterior, porque campo não
controlado só lê o `defaultValue` no mount.

**Fechar com gravação em voo é recusado.** Esc, clique fora e o X do `SheetContent` pedem
fechar por `onOpenChange` (o X, um `Dialog.Close` do radix, chama `onOpenChange(false)` direto,
sem passar por handler nenhum de baixo), e é só ali que dá para barrá-los. Ignorar o pedido
enquanto `pendente` evita desmontar o formulário com uma gravação em voo: se o servidor recusar
depois (`CONFLITO` ou `FATURA_TRAVADA`), a mensagem precisa de alguém montado para mostrá-la. O
dado não se perderia (o lock otimista continua correto); o aviso é que se perderia. O mesmo vale
para Esc e clique fora, tratados no `SheetContent`.

**O foco volta a quem abriu.** `focoAoFecharRef` guarda o alvo do foco ao **abrir**, e não ao
fechar: `onFechar` zera `estado` antes de a animação de fechar terminar, então ler `estado` em
`onCloseAutoFocus` só acharia o modo criar, já de volta a `null`, e nunca a linha editada. O
alvo é o botão do topo (criar), o `focoAoFechar` do estado (criar pelo flutuante) ou o lápis da
linha (editar). Se essa linha não existir mais no DOM (saiu da grade depois de salvar),
`getElementById` devolve `null` e o foco cai no botão fixo do topo: nunca fica sem foco.

### `ModoPainel`

O tipo acima. É o `estado` que `GradeLancamentos` guarda.

### `ID_BOTAO_NOVO_LANCAMENTO`

Id do botão *Novo lançamento* do topo da grade. Constante compartilhada para as duas pontas,
`grade-lancamentos.tsx` (que põe o id no botão) e o painel (que o usa como alvo de foco), nunca
saírem de sincronia. `botao-flutuante-novo.tsx` o usa para observar se o botão do topo está à
vista.

### `idBotaoEditar(parcelaId): string`

Id previsível do botão de editar de cada linha, um por parcela. `secao-pessoa.tsx` marca o
botão com ele, e o painel o usa para achar o alvo do foco quando fecha no modo editar.

### O formulário

Todos os campos são **não controlados** (`defaultValue` e leitura do `FormData` no envio), com
as exceções que seguem. Rastrear data, conta, número de parcelas e parcela inicial em estado
serve só para recalcular o aviso da data e os limites; os campos continuam não controlados, e
por isso um re-render vindo do `revalidatePath` da action não apaga o que a pessoa digitou.

**Envio: `onSubmit` com `preventDefault`, e não `action={enviar}`.** Com `action`, o React 19
reseta os campos não controlados assim que a transição do envio termina. Medido numa reprodução
com este mesmo arranjo (`action={fn}`, função síncrona delegando a um `useTransition`
interno): o campo voltou ao valor gravado em t=806ms, no mesmo instante em que a mensagem de
recusa apareceu, e o caso de controle com `onSubmit` e `preventDefault` preservou o digitado até
o fim da amostragem (t=2001ms). Ou seja, com `action` a pessoa perde o que digitou exatamente em
`CONFLITO` e `FATURA_TRAVADA`, as recusas em que a tela manda tentar de novo, e perde tudo no
modo criar. Não "simplifique" de volta para `action={}`. É a armadilha 10 de
[`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam), com a mesma forma de
`lista-categorias.tsx`. A validação do navegador não muda: `required`, `min` e `max` barram o
envio antes de o handler existir. Em recusa, o formulário nunca reseta: só a mensagem muda.

**O `FormData` sai do formulário na hora, sincronamente.** `evento.currentTarget` é nulo depois
que o handler retorna, e o que vale é o que estava digitado no momento do envio. Nada depois
disso lê o formulário de novo: `enviarEdicao` recebe os campos já montados.

**Campo desabilitado não vai no `FormData`.** Com o total de parcelas fixo, quem diz o total é
a própria linha, e não o `?? 1` de reserva. Em "só esta", a descrição, a data, a conta e os
demais campos saem de `camposDaLinha(linha, fatura)`, que copia a linha. O servidor copia tudo
do original de qualquer jeito; isso existe porque o esquema da action exige o formato inteiro.
O `origemValor` do lançamento viaja escondido, igual ao já gravado: o formulário não oferece
trocá-lo.

**Erros.** `FATURA_TRAVADA` mostra `descreverTrava`
([`dominio.md`](dominio.md#travats)); `TOTAL_INVALIDO` mostra `descreverLimitesDeParcelas`
([`dominio.md`](dominio.md#divisaots)) e só chega com tela velha, porque o campo já limita o
total e a faixa do lançamento mudou por outra edição; o resto é `CONFLITO`, que mostra a
mensagem e, em `extrairAtual(resultado.atual)`, o descritivo e o valor gravados. `atual` chega
como `unknown` porque é o registro cru do banco na hora do conflito, então só se exibe o que
tem o formato esperado, sem `as`; se não tiver, a mensagem aparece sem o detalhe. O servidor
recusa também um terceiro vazio num reembolso, mas com um erro que em produção chega sem
mensagem, e por isso o cliente confere antes e leva o foco ao campo. Ver as actions em
[`servidor.md`](servidor.md#actionslancamentots).

**Alcance.** Só existe editando uma linha de parcelado com mais de uma parcela na faixa
(`temAlcance`). O padrão é o primeiro alcance livre, do menos ao mais abrangente. Valor digitado
como **total da compra** (`origemValor === 'TOTAL'`) só se edita inteiro: os outros alcances
ficam bloqueados com o motivo escrito. Nenhum alcance livre (`semAlcance`), ou o mês da própria
linha travado (`travaDaLinha`), desabilita o *Salvar*. Em "só esta" só o valor muda
(`soValor`), e os outros campos ficam desabilitados.

**Parcelas.** O alcance escolhido define a faixa que o salvamento reescreve, e
`limitesDeParcelas` ([`dominio.md`](dominio.md#divisaots)) diz os totais que ela aceita: um
pedaço que para antes da última parcela da compra não muda o total, porque as seguintes estão
em outro lançamento. O campo Parcelas leva um `key` que o remonta ao bloquear: desabilitado, ele
tem que mostrar o total que vai ser gravado, e não o que foi digitado num alcance anterior.
*Começa na parcela* só aparece ao criar um parcelado.

**Fatura e o aviso da data.** O campo *Fatura* é um `Select` sem `name`, porque ela mora no
estado e é o estado que vai para a action. Começa no mês da tela, e na edição o mês da tela é o
da linha. Os meses oferecidos vêm de `mesesAoRedor(competencia, RAIO_DA_FATURA)`, com os da conta
escolhida que estão travados desabilitados e marcados *· travada*. O aviso embaixo
(`avisoDaData`) não impede nada: diz que, pela data, a parcela cairia em outra fatura, e por
quê (o dia do fechamento do cartão, ou o mês do pagamento da conta externa). A Fatura é quem
decide o mês, e a data é informação. A conta de cartão cai nessa regra por
`divergenciaDaData` ([`dominio.md`](dominio.md#travats)).

**Contas, categorias e membros oferecidos.** No modo criar só se oferece conta **ativa** e
categoria **não arquivada**, o próprio significado de `ativa` e de arquivar. No modo editar, a
lista é a dos ativos **mais** a conta e a categoria do próprio lançamento, ainda que aposentadas
(`contasOferecidas` e `categoriasOferecidas`). Não é cosmético: o `Select` do radix manda o
valor no `FormData` por um `<select>` escondido, que recebe o `defaultValue` com o id e monta as
`<option>` a partir dos `SelectItem` renderizados, e um `<select>` nativo cujo `defaultValue`
não casa com nenhuma opção cai na **primeira**, sem o `required` reclamar. Sem essas linhas,
corrigir a descrição de uma compra numa conta aposentada, ou numa categoria arquivada, a gravaria
na primeira da lista, em silêncio; o único sinal seria o gatilho aparecer vazio. É a armadilha 11
de [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam). A conta do lançamento editado
sempre está em `contasDoMes`, porque a linha só aparece na grade por ter parcela naquela
competência.

Contas têm duas listas e categorias só uma porque `contasDoMes` tem outro consumidor, o
`calcularResumo`, as colunas e os chips, enquanto a página já manda as categorias inteiras e
`arquivada` vem no próprio registro.

Os **membros** (`escopo`) chegam só com os ativos. O caso é o mesmo, mas hoje **inalcançável**:
`editando.linha.membroId` poderia apontar para alguém fora da lista, o que trocaria o escopo do
lançamento antigo para a primeira pessoa, em silêncio. Não acontece porque desativar pessoa não
existe (`editarMembro` grava só `nome` e `cor`, e `Membro.ativo` é apenas rótulo na lista de
Configurações; ver
[desativar pessoa não será construído](../decisoes.md#desativar-pessoa-não-será-construído)). O
aviso acima de `escopoPadrao` fica porque foi a falta dele que deixou passar o caso da conta
enquanto ainda era teórico.

**A categoria é controlada, e só ela.** Ligar a marca de terceiros preenche a categoria com
*Terceiros*, e campo não controlado não aceita ser preenchido de fora. O custo do campo
controlado (voltar ao valor do estado num re-render) não se aplica, porque ali o estado é a
verdade. Preenche, não trava: o remédio comprado para a tia pode ficar em Medicação e continuar
sendo reembolso. Ver
[o seletor de categoria é controlado](../decisoes.md#o-seletor-de-categoria-é-controlado-e-só-ele).

**Terceiro.** O reembolso fecha o formulário num bloco à parte porque é a exceção, e um campo
sempre visível no meio dos outros sugeriria o contrário. A marca *Alguém vai devolver* mora em
estado, e não no `FormData`, porque o `Switch` do shadcn é um `button[role=switch]` e não um
campo de formulário. Ligar remonta o campo com o valor gravado, e o aviso parte dele, e não do
que estava digitado antes de desligar. Ligar também preenche a categoria *Terceiros* se ela
existir; desligar não a desfaz, porque quem ligou, viu virar *Terceiros* e desligou provavelmente
quis mesmo essa categoria.

O campo de nome do terceiro continua **não controlado**
([decisão](../decisoes.md#o-campo-de-terceiro-continua-não-controlado)): `terceiroDigitado`
acompanha o `onInput` só para o aviso de nome novo ou arquivado (`AVISO_DO_TERCEIRO`, via
`situacaoDoNome` em [`dominio.md`](dominio.md#terceirots)), e nunca volta para o campo. O `key`
dele (o `lancamentoId`, ou `'novo'`) só existe para o campo reler o valor gravado ao trocar de
lançamento sem desmontar o painel. As sugestões são do próprio navegador, por um `<datalist>`
em ordem alfabética de gente (`localeCompare` em `pt-BR`) e não a do banco, porque a collation do
Postgres pode mandar minúscula e acento para o fim. Em "só esta" o campo fica desabilitado e o
terceiro vem do original, então não há o que avisar nem o que exigir. O nome só viaja junto com
a marca ligada: desligar e salvar tem que desfazer a ligação no banco, e não deixá-la pendurada
num lançamento comum.

## despesas/controle-alcance.tsx

Componente de cliente. O alcance de uma edição ou exclusão de parcelado: só a parcela clicada,
ela e as seguintes, ou todas. Recebe `nome` (o `name` dos radios, único na página para dois
controles não se misturarem), `valor`, `opcoes` (`OpcaoDeAlcance[]`), `onMudar` e `desabilitado`.
Tipos: `OpcaoDeAlcance`, em que `bloqueio` é o motivo de a opção estar desabilitada, ou `null`
se ela pode ser escolhida.

São radios nativos com cara de controle segmentado: setas do teclado, foco e leitor de tela
vêm do navegador, sem dependência nova. Opção barrada pela trava fica desabilitada com o motivo
escrito embaixo, porque escondê-la deixaria a pessoa sem saber por que ela sumiu. Serve ao
painel e ao `DialogoExclusao`. Os alcances vêm de [`dominio.md`](dominio.md#divisaots).

## despesas/alcance-da-linha.ts

Funções puras, sem estado, que dizem quais alcances uma linha admite e por quê, a partir das
faturas travadas da janela carregada.

### `faixaDaLinha(linha): Faixa`

A faixa de parcelas do lançamento (`parcelaInicial` a `parcelaFinal`).

### `temAlcance(linha): boolean`

Verdadeiro quando a linha tem mais de uma parcela para escolher. Senão o controle de alcance
não aparece.

### `travaDoAlcance(linha, competencia, travadas, alcance): Trava | null`

A trava que o alcance encontraria, vista da tela. **Só enxerga as faturas da janela
carregada**: quem decide de verdade é a barreira do servidor (ver `acharTrava` em
[`dominio.md`](dominio.md#travats) e as actions em
[`servidor.md`](servidor.md#actionslancamentots)).
Devolve a trava com o número de parcelas e o nome da conta, que `descreverTrava` precisa.

### `opcoesDeAlcance(linha, competencia, travadas): OpcaoDeAlcance[]`

Uma opção por alcance, com `bloqueio` igual à frase da trava, ou `null` se estiver livre.

### `alcanceInicial(opcoes): Alcance | null`

O primeiro alcance livre, do menos ao mais abrangente. `null` quando nem "só esta" está livre,
isto é, o mês da própria linha está travado.

## despesas/conferidos.ts

A marca de conferido da grade: só visual, guardada neste navegador. Nada aqui vai ao banco nem
muda número nenhum. Ver
[a marca de conferido fica no navegador](../decisoes.md#a-marca-de-conferido-fica-no-navegador-e-não-no-banco),
[a regra](../regras-de-negocio.md#14-marca-de-conferido) e a
[spec das melhorias da tela](../specs/2026-12-06-melhorias-da-tela-design.md), seção 2.4.

### `chaveDoConferido(lancamentoId, numero): string`

A marca é do lançamento e do número da parcela, e não do id da parcela: editar no lugar regera
as parcelas com ids novos, e a marca tem que sobreviver.

### `chaveDoArmazenamento(competencia): string`

Uma lista por mês, no `localStorage`.

### `lerConferidos(texto): ReadonlySet<string>`

Lê a lista gravada. Ausência, JSON quebrado ou qualquer coisa que não seja lista vira lista
vazia.

### `alternarConferido(conferidos, chave): ReadonlySet<string>`

Marca o que não estava marcado e desmarca o que estava, sem mudar a lista recebida.

### `serializarConferidos(conferidos): string`

Em ordem, para o mesmo conjunto gravar sempre o mesmo texto.

### `useConferidos(competencia): { conferidos, alternar }`

As marcas de conferido do mês. Usa `useSyncExternalStore`, e não `useState` com `useEffect`: o
servidor não conhece o `localStorage`, então `getServerSnapshot` devolve `null` (nenhuma marca),
o React hidrata com isso e troca pelas marcas de verdade logo depois. Ler o `localStorage` na
renderização faria o HTML divergir do servidor, e `setState` dentro de efeito é recusado pelo
lint. É a armadilha 26 de [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam).

Se o navegador recusa o armazenamento (janela anônima, cota cheia), as marcas ficam numa
memória do módulo e duram enquanto a página estiver aberta. O evento `storage` só dispara nas
**outras** abas, e cobre marcar numa aba e olhar noutra; na própria aba quem avisa os ouvintes é
a função de gravar.

## despesas/secoes-minimizadas.ts

As seções do Despesas que a pessoa minimizou, guardadas num cookie. Ver
[as seções minimizadas ficam num cookie](../decisoes.md#as-seções-minimizadas-ficam-num-cookie-e-não-no-localstorage)
e [a regra](../regras-de-negocio.md#15-seções-da-grade-e-terceiro-na-linha).

Cookie, e não `localStorage` como a marca de conferido: o servidor lê o cookie, e a página já
chega com a seção fechada. Com `localStorage` a seção apareceria aberta e fecharia meio segundo
depois, a cada carregamento (armadilha 27 de
[`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam)).

O arquivo **não** tem `'use client'`: a página, que é componente de servidor, lê o mesmo nome
de cookie que a grade grava, o mesmo arranjo de `tema-compartilhado.ts`.

Tipos: nenhum. Constantes: `COOKIE_SECOES_MINIMIZADAS` (o nome do cookie) e `CHAVE_CONJUNTO`
(`'CONJUNTO'`, literal, que não colide com um `membroId`, sempre um `cuid()`; também é o destino
de lançamento `PESSOAL` sem membro, que não deveria existir). O separador dos valores é o ponto,
e não a vírgula, porque a vírgula não é caractere válido em valor de cookie (RFC 6265), e as
chaves são `cuid` ou `CONJUNTO`, só letras e números.

### `lerSecoesMinimizadas(valor): string[]`

Lê o valor do cookie. Pedaço malformado e repetido é descartado; ausência e lixo viram nenhuma
seção minimizada. Não confere se a chave é de um membro que existe: uma chave sem seção nunca
casa com nada.

### `definirMinimizada(atuais, chave, minimizada): Set<string>`

Um conjunto novo, com a seção minimizada ou aberta. Não altera o recebido.

### `serializarSecoesMinimizadas(chaves): string`

Em ordem, para o mesmo conjunto dar sempre o mesmo valor.

### `valorDoCookie(cookies): string`

O valor cru do cookie das seções dentro de um `document.cookie` inteiro. Vazio quando ausente,
o mesmo que o leitor trata como nenhuma seção.

## despesas/descricao-da-linha.ts

### `descricaoDaLinha(linha): string`

A descrição que a grade mostra: a gravada, mais o nome do terceiro quando o lançamento é de
terceiro e tem um, como em "presente 03/10 - Fulana". É só exibição: a descrição gravada não
muda, e o painel de edição continua mostrando descrição e terceiro nos seus campos. O nome vem
do cadastro de terceiros, então renomear em Configurações muda a linha.

## despesas/dialogo-exclusao.tsx

Componente de cliente. A confirmação de exclusão, desenhada, no lugar do balão cinza do sistema
operacional. Recebe `linha`, `competencia` e `travadas`. O gatilho é o próprio botão de lixeira
da linha, e o `AlertDialog` cuida de abrir sobre a grade, prender o foco e nunca fechar por
clique fora (isso vem de dentro do `AlertDialogContent` do radix, que sempre previne o
fechamento por interação externa, então não precisa de reforço aqui).

- **O alcance.** A grade mostra a **parcela** (`3/12`), mas excluir age sobre o alcance
  escolhido: uma parcela, ela e as seguintes, ou todas. A mensagem de confirmação soletra
  quais parcelas somem e em qual faixa de meses (`mensagemExclusao`): a `competencia` da grade é
  a da parcela clicada, e `avancarCompetencia` acha as pontas sem nova consulta. O padrão é o
  primeiro alcance livre, e `TODAS` para o lançamento de uma parcela só. Se o mês da própria
  linha está travado (`travaDaLinha`), nenhum alcance sai daqui e o botão de excluir fica
  desabilitado. Ver [excluir o lançamento](../regras-de-negocio.md#excluir-o-lançamento).
- **Reabrir recalcula o alcance.** O diálogo fica montado com a linha, e as faturas travadas
  podem ter mudado desde a última abertura.
- **Fechar com gravação em voo é recusado**, pelo mesmo padrão do painel: Esc e o *Cancelar*
  pedem fechar por `onOpenChange` direto, sem passar pelos handlers de baixo, e só dá para
  barrá-los ali. Ignorar o pedido enquanto `pendente` evita perder a mensagem de recusa
  (`FATURA_TRAVADA` ou `CONFLITO`) se o servidor recusar a exclusão: fechar cedo demais faz a
  pessoa achar que excluiu quando não excluiu.
- **O clique em *Excluir* usa `preventDefault`.** `AlertDialogAction` fecha sozinho ao ser
  clicado (por baixo é um `Dialog.Close`), e o `preventDefault` cancela esse fechamento
  automático, para o diálogo só sumir quando nós decidirmos (sucesso) e continuar aberto
  mostrando o erro quando o servidor recusa.
- **Cor.** `negativo` é reservado para mensagem de erro em todo o resto do sistema, e o botão de
  confirmar exclusão é a única exceção: é o momento em que a ação destrutiva de fato acontece.

Conversa com `acaoExcluirLancamento` ([`servidor.md`](servidor.md#actionslancamentots)),
`ControleAlcance`, `alcance-da-linha.ts` e o `toast` de sucesso.

## despesas/botao-flutuante-novo.tsx

Componente de cliente. O `+` que acompanha a rolagem, para lançar sem voltar ao topo da lista.
Recebe `onClick`, que `GradeLancamentos` liga ao modo criar com `focoAoFechar` apontando para
`ID_BOTAO_FLUTUANTE`. Tipos: nenhum. Constantes: `ID_BOTAO_FLUTUANTE`, o id próprio para o
painel devolver o foco a ele e não ao botão do topo.

Só existe no DOM quando o botão do topo (`ID_BOTAO_NOVO_LANCAMENTO`) está fora de vista. Não é
enfeite de animação: enquanto os dois aparecem juntos, quem navega por teclado ou leitor de tela
encontra **dois** controles com o mesmo rótulo e a mesma ação, e precisa descobrir sozinho que
são o mesmo botão. Fora de vista, só há um.

Por isso `IntersectionObserver` sobre o botão do topo, e não medir `scrollY`: o que importa não
é o quanto se rolou, é se o outro botão ainda está alcançável. Mês curto, janela alta ou zoom
grande mudam o limiar, e a pergunta continua a mesma. O `threshold: 1` exige que o botão saia
**inteiro** de vista, e não só encoste na borda. O `fixed` ancora o botão na janela e não na
grade, e o `z-30` o deixa abaixo do overlay do painel, que é um diálogo modal, para ele não
flutuar por cima do formulário que abriu.

## despesas/faixa-recorrentes.tsx

Componente de cliente. O que é fixo no mês e ainda não foi lançado, com um clique para lançar.
Recebe `pendentes` (`RecorrentePendente[]`) e `competencia`. Some quando não há pendência, que é
o estado da maior parte do mês. O desenho está em
[recorrente vira lançamento por clique](../decisoes.md#recorrente-vira-lançamento-por-clique-não-por-abrir-o-mês)
e em [nada nasce sozinho](../regras-de-negocio.md#nada-nasce-sozinho).

**Nada nasce sozinho.** A regra original previa gerar "na primeira vez que alguém abre o mês",
e isso foi trocado por este clique de propósito: para o framework, renderizar a página não é o
mesmo que alguém abri-la, porque ele renderiza de novo após cada gravação e pode renderizar
adiantado. Gerar na renderização seria lançar despesa sem ninguém pedir.

O clique manda **só a competência** para `acaoLancarRecorrentes`
([`servidor.md`](servidor.md#actionsrecorrentets)). Quais recorrentes entram é decidido no
servidor, pela mesma triagem que montou esta lista, então a lista mostrada e o que é gravado
não têm como divergir por causa da tela.

As pendentes que voltam em `puladas` não são erro: a fatura fechou no meio do caminho, ou a
outra pessoa clicou junto, e o que ficou de fora ou já está lançado ou não pode ser. A mensagem
diz isso em tom de aviso.

## despesas/barra-busca.tsx

Recebe `competencia` (o mês aberto, que vai junto na busca para o clique e o *Limpar* voltarem a
ele), `conta` (o filtro de conta ligado, se houver; não restringe a busca, só volta no *Limpar*)
e `termo` (o termo buscado, já sem espaços nas pontas, vazio fora de uma busca).

A barra de busca do Despesas. Buscar é navegar: um formulário GET para a própria página, com
`q`, e a página decide o resto. Sem estado aqui. O desenho está em
[a busca](../decisoes.md#a-busca-em-memória-no-despesas-e-sem-categoria-no-texto) e a regra em
[busca](../regras-de-negocio.md#13-busca).

O campo **não** recebe foco ao abrir: o Despesas é aberto o tempo todo, e roubar o foco a cada
visita atrapalharia quem só quer lançar. O `key={termo}` do `Input`: numa navegação sem recarga
o React reaproveita este input, e campo não controlado ignora um `defaultValue` novo. Sem a
`key`, clicar num resultado deixaria o termo antigo escrito na barra.

## despesas/resultados-busca.tsx

Recebe `resultado` (`ResultadoDaBusca`, de [`servidor.md`](servidor.md#repositoriosbuscats)) e
`termo`. Os resultados da busca, no lugar da grade do mês. Um item por **lançamento**, como a
Lixeira: um parcelado é uma linha, com a faixa de meses, e não doze.

O cabeçalho diz "em todos os meses" porque a faixa de totais logo acima é do mês aberto, e sem
o aviso ela pareceria descrever estes resultados. Quando o total passa do que cabe, mostra os
mais recentes e pede um termo mais específico. Sem resultado, diz onde a busca olha (descrição,
nome do terceiro ou valor exato, em todos os meses) e que o que está na lixeira fica de fora.

Cada item é um link para o mês de destino do lançamento, com `destaque=<lancamentoId>` e
**sem `conta`**, de propósito: um filtro de conta ligado antes esconderia a linha. Um
lançamento com todas as parcelas canceladas não tem mês de destino, e aparece sem link. A data
da compra vem sem fuso, e por isso `dataCurta` fatia o texto e não usa `Date`
([datas são `String`](../decisoes.md#datas-são-string-não-datetime)).
