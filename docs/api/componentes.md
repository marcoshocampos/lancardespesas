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
- **Modo conferência, no mesmo arranjo.** O botão da barra, entre os chips e o *Novo
  lançamento*, liga e desliga o modo ([`modo-conferencia.ts`](#despesasmodo-conferenciats)).
  O cliente lê o cookie na hora por `useSyncExternalStore`, e a prop `modoConferenciaInicial`,
  que a página leu, é só o snapshot do servidor. `gravarModoConferencia` grava `1` por um ano,
  com `SameSite=Lax` e sem `Secure`, apaga ao sair, e avisa os mesmos assinantes das seções.
  É um botão só que troca o texto (*Modo conferência*, *Sair do modo conferência*), sem
  `aria-pressed`, e fica fora do conteúdo da grade, então aparece também no estado vazio.
- **Destaque vindo da busca.** Com `?destaque=<lancamentoId>`, a seção da linha destacada fica
  aberta enquanto o destaque estiver na URL, sem mexer no que está guardado. Trocar de mês solta
  o destaque, e a seção volta ao guardado. Clicar no cabeçalho dessa seção dispensa o destaque
  (`destaqueDispensado`) e minimiza de verdade.
- **Marca de conferido.** Lida por `useConferidos` ([abaixo](#despesasconferidosts)) e repassada
  às seções, com o `alternar` de cada linha e o `desmarcar` do cabeçalho. É só visual. Só no modo
  conferência: fora dele a grade não mostra caixinha, riscado nem *Desmarcar*, e as marcas
  guardadas não mudam.

Conversa com `secao-pessoa.tsx`, `painel-lancamento.tsx`, `chips-conta.tsx` e
`botao-flutuante-novo.tsx`. Os cabeçalhos da tabela estão em `CABECALHOS`. Fora do
modo conferência sai *Conferido*, e o `colSpan` das seções vem do tamanho da lista que sobra.

## despesas/secao-pessoa.tsx

Componente de cliente. Uma seção da grade: o cabeçalho com a faixa de cor, o nome, a contagem e
o subtotal, seguido das linhas do grupo. Um grupo vazio ainda recebe a seção, zerada e não
omitida: quem decide mostrar o estado vazio em vez das seções é `GradeLancamentos`, olhando
todos os grupos de uma vez.

Props em `Props`: `titulo`, `cores` (uma cor pinta a faixa inteira; duas a bipartem, o caso do
Conjunto), `grupo` (`Grupo<ItemDeGrupo>`, a chave da seção mais a parcela original),
`colSpan`, `competencia`, `travadas`, `categorias`, `destaque`, `modoConferencia`, `conferidos`,
`onAlternarConferido`, `onDesmarcar`, `minimizada`, `onAlternarMinimizada` e `onEditar`. Tipos:
`ItemDeGrupo`.

- **Clicar em qualquer ponto do cabeçalho minimiza**, e não só na seta, que é pequena. O clique
  mora no contêiner; o botão de minimizar, com `aria-expanded`, não tem tratador próprio, e o
  Enter e o Espaço nele sobem até o contêiner. É assim porque o cabeçalho tem um segundo botão,
  o *Desmarcar*, e botão dentro de botão não é HTML válido. Minimizada, o cabeçalho fica e as
  linhas somem.
- **Desmarcar (N).** Aparece quando N linhas da seção estão marcadas, só no modo conferência, e
  passa as chaves delas a `onDesmarcar`. São só as linhas que a seção mostra: com filtro de
  conta, as marcas de outra conta ficam. Funciona com a seção minimizada, interrompe a
  propagação do clique (senão também minimizaria) e não pede confirmação, por decisão do
  usuário. Depois de desmarcar, o foco vai para o botão de minimizar da seção: o Desmarcar some,
  e sem isso o foco cairia no `body`.
- **O ⋯ só aparece sob o cursor**, por `opacity-0` e não por `hidden`: `hidden` tiraria o botão
  do fluxo de foco. O `focus-within` no próprio wrapper cobre o Tab chegando a ele, sem depender
  do mouse, e o menu aberto o mantém visível. A mensagem de erro da exclusão mora dentro do
  `DialogoExclusao`, então não depende do foco ou do mouse continuarem na linha.
- **Descrição.** A linha mostra `descricaoDaLinha` ([abaixo](#despesasdescricao-da-linhats)),
  e a data repetida da linha anterior, na mesma seção, esmaece. Vazio na coluna *Parc.* quando
  a compra é à vista.
- **Linha destacada.** Quem chega da busca (`?destaque=`) precisa achar a linha sem procurar:
  ao abrir, ela rola até o centro da janela (`block: 'center'`), e o realce fica enquanto o
  destaque estiver na URL. Trocar de mês pelas setas o solta, porque a faixa monta os links só
  com competência e conta. A barra de acento fica na primeira célula visível — a da caixinha no
  modo conferência, a da data fora dele — e não numa borda do `tr`, porque borda e sombra em
  linha de tabela não desenham igual em todo navegador.
- **Conferida.** Marca visual guardada no navegador: apaga a linha e risca a descrição e o
  valor. A chave é `chaveDoConferido(lancamentoId, numero, parte)`. **Só no modo conferência**
  (`modoConferencia`): fora dele não há a célula da caixinha, e a linha chega com `conferida`
  falso, sem apagado nem riscado.
- Linha de parte mostra a marca *parte de R$ X*, com a parcela inteira, e abre a compra inteira
  no painel.

**O menu ⋯ de cada linha** (`AcoesLinha`) junta *Editar* e *Excluir*, que eram dois ícones
soltos, e é onde se troca o pago (abaixo). Aparece como eles: ao passar o mouse ou ao chegar pelo
teclado, e fica visível enquanto aberto. O gatilho tem o id `idBotaoEditar(chaveDaLinha)`, para o
painel devolver o foco a ele ao fechar. É `modal={false}`: o menu modal deixa o `body` sem clique
quando o diálogo de exclusão abre por cima. *Editar* e *Excluir* impedem o menu de devolver o foco
ao gatilho ao fechar, porque o painel e o diálogo o levam. O conteúdo do menu leva
`aria-labelledby` com o mesmo id do gatilho, porque o id próprio dele tira o que o radix poria.

**O pago**, só nas linhas de conta Externa (`linha.pago` não nulo). O selo ao lado da descrição
só mostra o estado: *pago* em verde, *a pagar* só com contorno, porque âmbar é o *a receber* e
uma linha Externa de reembolso mostra os dois. A troca é o item *Marcar como pago* ou *Marcar
como a pagar* do menu, que chama `acaoMarcarPago` ([`actions/lancamento.ts`](servidor.md#actionslancamentots)).

- **Otimista, com `useOptimistic`:** o selo muda na hora e, se o servidor recusar, volta sozinho
  ao valor gravado, com o aviso por `toast`. Não é `useState` porque, numa compra dividida, as
  outras partes da mesma parcela só mostram a marca nova lendo `linha.pago` quando a página volta
  revalidada.
- **O item fica desabilitado enquanto a marca grava.** As partes de uma compra dividem a versão:
  trocar a marca numa parte enquanto outra grava dá `CONFLITO`, e o aviso pede para recarregar.
  *Editar* também fica desabilitado, porque o painel guarda a versão ao abrir.

## despesas/painel-lancamento.tsx

Componente de cliente. O painel lateral que cria **e** edita lançamento, abrindo pela direita
sobre a grade, que continua visível. Serve aos dois modos, criar e editar. O desenho está em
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
alvo é o botão do topo (criar), o `focoAoFechar` do estado (criar pelo flutuante) ou o ⋯ da
linha (editar). Se essa linha não existir mais no DOM (saiu da grade depois de salvar),
`getElementById` devolve `null` e o foco cai no botão fixo do topo: nunca fica sem foco.

### `ModoPainel`

O tipo acima. É o `estado` que `GradeLancamentos` guarda.

### `ID_BOTAO_NOVO_LANCAMENTO`

Id do botão *Novo lançamento* do topo da grade. Constante compartilhada para as duas pontas,
`grade-lancamentos.tsx` (que põe o id no botão) e o painel (que o usa como alvo de foco), nunca
saírem de sincronia. `botao-flutuante-novo.tsx` o usa para observar se o botão do topo está à
vista.

### `idBotaoEditar(chaveDaLinha): string`

Id previsível do botão ⋯ (o gatilho do menu de ações) de cada linha da grade: uma parcela de compra dividida tem várias. `secao-pessoa.tsx` marca o
botão com ele, e o painel o usa para achar o alvo do foco quando fecha no modo editar. Pela
`chaveDaLinha`, e não pelo `parcelaId`: as partes de uma compra dividida dividem a mesma parcela.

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
[`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam), que resume a regra, com a
mesma forma de `lista-categorias.tsx`. Este é o registro completo da medição. A validação do navegador não muda: `required`, `min` e `max` barram o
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

**A compra dividida.** O botão *Dividir a compra*, embaixo de *Alguém vai devolver*, troca o *De
quem* e o reembolso pela lista de partes (`PartesDaCompra`): a primeira com o destino de agora e
o valor inteiro, a segunda vazia. Com parte de terceiro aparece *Quem adiantou*, com
`name="escopo"`; sem ela, o painel manda `CONJUNTO`. Remover até sobrar uma parte volta ao
formato sem divisão, com o destino dela (o terceiro volta como reembolso, com quem adiantou no
*De quem*). Editar uma compra dividida abre a lista com as partes gravadas, de qualquer linha
dela. Em *só esta* a lista aparece desabilitada, e o painel confere as partes escaladas ao valor
novo antes de mandar. **A lista é controlada**, e o `<datalist>` dos terceiros vale para o
reembolso e para as partes. Ver
[a lista de partes é controlada](../decisoes.md#a-lista-de-partes-é-controlada).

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

### `chaveDoConferido(lancamentoId, numero, parte?): string`

A marca é do lançamento e do número da parcela, e não do id da parcela: editar no lugar regera
as parcelas com ids novos, e a marca tem que sobreviver.

Numa compra dividida, cada parte tem a sua marca: a chave ganha o **destino** da parte
(`m-‹membro›`, `c`, `t-‹terceiro›`), e não o id dela, porque editar as partes as regrava com
ids novos. A chave da linha sem divisão não muda, e as marcas já guardadas continuam valendo.

### `chaveDoArmazenamento(competencia): string`

Uma lista por mês, no `localStorage`.

### `lerConferidos(texto): ReadonlySet<string>`

Lê a lista gravada. Ausência, JSON quebrado ou qualquer coisa que não seja lista vira lista
vazia.

### `alternarConferido(conferidos, chave): ReadonlySet<string>`

Marca o que não estava marcado e desmarca o que estava, sem mudar a lista recebida.

### `desmarcarConferidos(conferidos, chaves): ReadonlySet<string>`

Tira de uma vez as marcas das chaves dadas, sem mudar a lista recebida. Chave que não estava
marcada é ignorada. É o *Desmarcar (N)* do cabeçalho de cada seção, que passa as chaves das
linhas que a seção mostra.

### `serializarConferidos(conferidos): string`

Em ordem, para o mesmo conjunto gravar sempre o mesmo texto.

### `useConferidos(competencia): { conferidos, alternar, desmarcar }`

As marcas de conferido do mês. Usa `useSyncExternalStore`, e não `useState` com `useEffect`: o
servidor não conhece o `localStorage`, então `getServerSnapshot` devolve `null` (nenhuma marca),
o React hidrata com isso e troca pelas marcas de verdade logo depois. Ler o `localStorage` na
renderização faria o HTML divergir do servidor, e `setState` dentro de efeito é recusado pelo
lint. É a armadilha 26 de [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam).
`alternar` e `desmarcar` leem o que está gravado na hora do clique, e não o `conferidos` do
render: uma marca feita em outra aba nesse meio-tempo não se perde.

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
depois, a cada carregamento (armadilha 22 de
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

### `valorDoCookie(cookies, nome): string`

O valor cru do cookie `nome` dentro de um `document.cookie` inteiro. Vazio quando ausente, o que
os dois leitores tratam como nada guardado. Serve às seções e ao modo conferência
([abaixo](#despesasmodo-conferenciats)). O prefixo é o nome inteiro mais o `=`, então um nome não
casa com outro que o contenha.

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

## despesas/descricao-da-linha.ts

### `descricaoDaLinha(linha): string`

A descrição que a grade mostra: a gravada, mais o nome do terceiro quando o lançamento é de
terceiro e tem um, como em "presente 03/10 - Fulana". É só exibição: a descrição gravada não
muda, e o painel de edição continua mostrando descrição e terceiro nos seus campos. O nome vem
do cadastro de terceiros, então renomear em Configurações muda a linha.

## despesas/partes-do-painel.ts

As linhas da lista de partes do painel, puras e testadas sem tela. Uma `LinhaDaParte` é o que a
pessoa digitou: `destino` é o id de um membro, `CONJUNTO`, `TERCEIRO` ou `''` (ainda não
escolhido), e o valor é o texto do campo.

### `lerLinhas(linhas)`

As linhas como o servidor recebe (`ParteDigitada`), ou a recusa *Escolha para quem é cada
parte.* Valor vazio vira zero, e a validação do domínio recusa com a frase dela.

### `linhasDaDivisao(divisao)`, `partesDaDivisao(divisao)`

A divisão gravada (de `LinhaGrade.divisao`) como linhas do painel, e como partes para conferir
*só esta*. As linhas abertas de uma divisão usam o id da parte como chave.

### `centavosDoTexto(texto)`, `somaDasLinhas(linhas)`, `temTerceiro(linhas)`, `quemAdiantouDe(valor)`

O valor de um campo (nulo se vazio ou ilegível), a soma para o totalizador, se há parte de
terceiro (e portanto *Quem adiantou*), e o valor do seletor como `QuemAdiantou`.

### `AVISO_DO_TERCEIRO`, `DESTINO_CONJUNTO`, `DESTINO_TERCEIRO`

Os avisos *Novo* e *Arquivado* do nome do terceiro, que o reembolso e as partes mostram, e os
dois destinos que não são membro, como o seletor os guarda.

## despesas/partes-da-compra.tsx

### `PartesDaCompra(props)`

A lista de partes: cada linha com o destino, o nome do terceiro (com sugestões e os avisos), o
valor no campo de app de banco e o botão de remover; *+ Parte* até `MAXIMO_DE_PARTES`; embaixo,
o totalizador (`resumo`, de `descreverSoma`) e o que impede salvar (`problema`). Controlada: o
estado é do painel, que decide o que fazer quando sobra uma parte.

- **O nome do terceiro de cada parte não tem `name`**: o painel lê a lista pelo estado, e um
  `name="terceiroNome"` se misturaria com o do reembolso sem divisão no `FormData`.

## despesas/dialogo-exclusao.tsx

Componente de cliente. A confirmação de exclusão, desenhada, no lugar do balão cinza do sistema
operacional. Recebe `linha`, `competencia`, `travadas`, `aberto`, `onMudarAberto` e `idDoFocoAoFechar`. Não tem
gatilho próprio: quem o abre é o item *Excluir* do menu ⋯ da linha, e ao fechar ele devolve o foco
ao ⋯ pelo id. O `AlertDialog` cuida de abrir sobre a grade, prender o foco e nunca fechar por
clique fora (isso vem de dentro do `AlertDialogContent` do radix, que sempre previne o
fechamento por interação externa, então não precisa de reforço aqui).

- Excluir uma parte exclui a compra, com todas as partes, e a mensagem diz isso.
- **O alcance.** A grade mostra a **parcela** (`3/12`), mas excluir age sobre o alcance
  escolhido: uma parcela, ela e as seguintes, ou todas. A mensagem de confirmação soletra
  quais parcelas somem e em qual faixa de meses (`mensagemExclusao`): a `competencia` da grade é
  a da parcela clicada, e `avancarCompetencia` acha as pontas sem nova consulta. O padrão é o
  primeiro alcance livre, e `TODAS` para o lançamento de uma parcela só. Se o mês da própria
  linha está travado (`travaDaLinha`), nenhum alcance sai daqui e o botão de excluir fica
  desabilitado. Ver [excluir o lançamento](../regras-de-negocio.md#excluir-o-lançamento).
- **Reabrir recalcula o alcance.** As faturas travadas podem ter mudado desde a última abertura:
  `AcoesLinha` troca a `key` do diálogo a cada abertura, e o alcance e o erro recomeçam com a
  montagem. Fechar não remonta, para a animação de saída rodar.
- **Fechar com gravação em voo é recusado**, pelo mesmo padrão do painel: Esc e o *Cancelar*
  pedem fechar por `onOpenChange` direto, sem passar pelos handlers de baixo, e só dá para
  barrá-los ali. Ignorar o pedido enquanto `pendente` evita perder a mensagem de recusa
  (`FATURA_TRAVADA` ou `CONFLITO`) se o servidor recusar a exclusão: fechar cedo demais faz a
  pessoa achar que excluiu quando não excluiu.
- **O clique em *Excluir* usa `preventDefault`.** `AlertDialogAction` fecha sozinho ao ser
  clicado (por baixo é um `Dialog.Close`), e o `preventDefault` cancela esse fechamento
  automático, para o diálogo só sumir quando nós decidirmos (sucesso) e continuar aberto
  mostrando o erro quando o servidor recusa.
- **Cor.** `negativo` é reservado para mensagem de erro e para a exclusão: o item *Excluir* do menu
  ⋯ e o botão de confirmar aqui, o momento em que a ação destrutiva de fato acontece.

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

**Nada nasce sozinho:** quem lança é este clique, e nunca a renderização da página. O porquê
está em [nada nasce sozinho](../regras-de-negocio.md#nada-nasce-sozinho).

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

## casco/barra-lateral.tsx

Componente de cliente. A barra lateral fixa do casco: a identidade do sistema no topo, os
destinos no meio e, no rodapé, o botão de tema seguido de `children`, que é a `Identidade` de
quem está logado. Recebe só `children`.

É de cliente por causa de `usePathname()` e `useSearchParams()`: precisa saber a tela atual, para
destacar o destino, e a competência, para levá-la à tela seguinte. O layout do App Router não
recebe `searchParams`, e é por isso que a barra lê sozinha (armadilha 9 de
[`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam)). `Identidade` é de servidor
e chega como `children`, o único jeito de um componente de servidor viver dentro de um de cliente.

- **Destinos, em ordem fixa** (`DESTINOS`): Despesas, Recorrentes, Resumo, Gráficos,
  Configurações, Lixeira. Recorrentes fica logo depois de Despesas, e não junto de Configurações,
  porque é da faixa de pendentes do Despesas que a pessoa vem cadastrar uma. Nenhum destino está
  desabilitado hoje, mas o tipo aceita `rota: null`, que desenha o item apagado, com "em breve":
  destino novo só entra na navegação depois que a página existir.
- **A competência acompanha o link.** Todo destino leva `?competencia=` da URL atual, inclusive
  Recorrentes e Configurações, que não têm filtro de mês e ignoram o parâmetro. É de propósito:
  a barra lê o mês desta mesma query string, e derrubá-la numa tela sem mês faria a volta para
  Despesas cair no mês corrente, e não no que a pessoa olhava.
- **Destino atual** é o caminho igual à rota ou começando por `rota/`, para cobrir sub-rotas.
- **Abaixo de 1180px** a barra tem `w-16` e fica só com ícones: o rótulo vira `sr-only`.
- **`sticky top-0 h-dvh` com `self-start`** mantém a barra na altura da tela, com o tema e o
  sair à vista; sem o `self-start` o flex do layout a estica e o `sticky` não tem onde grudar.
  Ver a armadilha 28 de [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam).
- **O botão de tema fica numa faixa acima da identidade**: um é controle, o outro é informação
  mais o sair, e na mesma linha "trocar tema" ficava ao lado de "encerrar sessão".

Conversa com [`tema.tsx`](#cascotematsx) e com a `Identidade`; o `(app)/layout.tsx` a monta
dentro de um `Suspense`, exigência do `useSearchParams()`.

## casco/faixa-competencia.tsx

Componente de servidor, sem estado. A faixa do topo das telas de mês: o mês em tipo grande, as
setas para o anterior e o seguinte e, quando `totais` vem, o total do mês por membro e por fatura
de cartão, calculado pelo mesmo `calcularResumo` do Resumo.

Props: `competencia`, `rota` (`/despesas`, `/resumo` ou `/graficos`; Lixeira e Configurações não
têm faixa de mês), `conta` (o filtro ligado, preservado nas setas), `totais` (membros e faturas)
e `filtroAtivo` (mostra "Totais do mês inteiro, não do filtro", porque os totais não obedecem
ao filtro de conta).

`searchParams` só existe na página, então é cada página que monta a faixa e repassa competência,
conta e totais; o layout do grupo de rota não os recebe (armadilha 9 de
[`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam)). As setas são `next/link`, e não
`<a>`, porque a faixa vive dentro do casco persistente: um `<a>` recarregaria o documento a cada
troca de mês, remontando a barra e relendo a sessão.

## casco/identidade.tsx

Componente de servidor, sem props. Quem está logado, no rodapé da barra lateral: a inicial, o
nome (ou o e-mail, ou "Conta") e o botão de sair, que é uma server action inline chamando
`signOut` com redirecionamento para `/entrar`. É de servidor porque `auth()` lê a sessão ali, e
chega à `BarraLateral` como `children`.

Abaixo de 1180px o nome vira `sr-only` com o resto da barra, e o botão de sair fica só com o
ícone, o rótulo sempre em `sr-only`. Nessa largura a barra tem 64px, e inicial, espaço e botão
lado a lado pediam 96: o sair vazava para fora da barra, e por isso eles empilham.

## casco/tema-compartilhado.ts

O pouco que o servidor e o cliente precisam saber em comum sobre o tema, num arquivo sem
`'use client'`, porque o `layout.tsx` é de servidor e não pode importar de módulo de cliente.
Duplicar o contrato convidaria as duas pontas a divergir no nome do cookie, o que falharia em
silêncio.

Exporta `COOKIE_TEMA` (`'tema'`, que só existe quando a pessoa forçou um tema),
`ehTemaForcado(valor)` (a guarda de tipo) e o tipo `TemaForcado`, `'claro' | 'escuro'`. O
`sistema` é a ausência do cookie, nunca um valor gravado.

## casco/tema.tsx

Componente de cliente. O botão de tema do rodapé da barra, sem props: um clique avança no ciclo
`sistema`, `claro`, `escuro`. O porquê do cookie, e não do `localStorage`, e o que ele custa está
em [o tema escuro guarda a escolha num cookie](../decisoes.md#o-tema-escuro-guarda-a-escolha-num-cookie-não-no-localstorage).

- **Três estados, não dois.** Com dois, voltar a seguir o sistema sumiria no primeiro clique e
  não haveria como recuperar, e seguir o sistema é o padrão que funciona em qualquer aparelho.
- **O cookie é lido por `useSyncExternalStore`**, e não por um `useState` preenchido num efeito,
  que renderiza duas vezes e dispara o `react-hooks/set-state-in-effect`. Não há divergência de
  hidratação a temer: o servidor lê o mesmo cookie no `layout.tsx` e já renderiza o atributo.
  No servidor, o snapshot é `sistema`.
- **`escolher` grava, aplica e avisa.** Aplica `data-tema` no `<html>` na hora, sem esperar o
  servidor, e é isso que torna a troca instantânea: o cookie serve ao próximo carregamento, não
  a este. `sistema` apaga o cookie e **remove** o atributo, pois é a ausência dele que devolve a
  decisão à media query do CSS. O cookie tem `SameSite=Lax` e um ano de validade, sem `Secure`
  de propósito: em `localhost` o navegador o descartaria, e tema não é segredo. Mudar
  `document.cookie` não dispara evento, então quem grava avisa os assinantes.
- **Por aparelho e por navegador.** Celular e notebook guardam escolhas separadas. A limitação é
  conhecida e aceita; guardar por pessoa exigiria uma tabela de preferências, que não existe.

## configuracoes/campos-nome-e-cor.tsx

Os campos de nome e de cor que as listas de Configurações têm em comum. Exporta `CampoNome`,
`CampoNomeDoTerceiro` e `CampoCor`, todos sobre o `Input`. Id, `defaultValue`, foco e `aria-*`
são de quem chama.

As travas não são estilo. O `nome` das actions é `z.string().trim().min(1).max(40)` e a `cor` é
`/^#[0-9a-fA-F]{6}$/` ([`actions/configuracao.ts`](servidor.md#actionsconfiguracaots)). Um nome só
de espaços passa pelo `required`, vira string vazia no `trim` do servidor e faz o `parse`
**lançar**, e em produção o Next entrega ao cliente só um digest: a tela mostraria "erro" sem
dizer o que houve. O `pattern` fecha essa janela no navegador, o `maxLength` cobre o `.max(40)`
e `type="color"` não produz valor fora de `#rrggbb`.

- **`CampoNome`** fixa `name="nome"`, `required`, `maxLength` 40, o `pattern` "ao menos um
  caractere que não seja espaço" e o `title` que o navegador mostra quando o `pattern` barra
  (sem ele a mensagem nativa não diz qual é o formato).
- **`CampoNomeDoTerceiro`** tem as mesmas travas, com o teto do terceiro
  (`MAXIMO_DO_NOME_DO_TERCEIRO`, 80), o do texto livre de antes, para os nomes que já existiam
  caberem.
- **`CampoCor`** fixa `name="cor"`, `type="color"` e a `className`, a mesma nas três listas.

São componentes, e não constantes exportadas, porque constante se usa pela metade: dava para
importar o teto, esquecer o `pattern`, e a janela reabriria calada na próxima lista. Aqui as
travas vêm juntas ou não vêm. O `Omit` do tipo tira do chamador até a chance de afrouxá-las:
`type` entra na lista porque `pattern` é ignorado em `type="number"`, e o spread do chamador vem
antes das props fixas.

## configuracoes/lista-categorias.tsx

Componente de cliente. A lista de categorias: criar, renomear, trocar a cor, arquivar e
desarquivar. Recebe `categorias`, **todas**, arquivadas incluídas, porque é a única tela que as
mostra e de onde se volta atrás. Arquivar não toca em lançamento: a categoria some das opções
de lançamento novo e continua nos antigos. Chama as actions de categoria em
[`actions/configuracao.ts`](servidor.md#actionsconfiguracaots).

A tela tem três partes: as ativas, o formulário de nova categoria e, se houver, as arquivadas.
Cada linha em repouso mostra a amostra da cor, o nome e os botões *Editar* e *Arquivar*; editar
troca a linha pelo formulário (a lista só guarda qual id está aberto, então cada abertura
recomeça com o estado zerado e o `defaultValue` da categoria atual), e na criação a cor
começa num cinza neutro (`COR_INICIAL`), que é dado e não token, porque vai para o banco.

- **`onSubmit` com `preventDefault`, nunca `action={}`.** O React 19 reseta o formulário quando
  a transição termina, e `NOME_DUPLICADO`, a recusa que a tela existe para mostrar, chegaria
  com o campo em branco. O `reset` acontece uma vez, só no sucesso de criar. O registro está
  na armadilha 10 de [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam) e na seção
  de [`conferencia-fatura.tsx`](#resumoconferencia-faturatsx). A validação do navegador
  (`required`, `pattern`, `maxLength`) continua barrando o envio antes de o handler existir.
- **`FormEvent.currentTarget` é lido de forma síncrona**, antes do `await`, porque ele é nulo
  depois que o handler retorna.
- **Recusa nunca fecha o formulário nem limpa o campo**: fechar faria a tela parecer que gravou.
  `NOME_DUPLICADO` marca o campo de nome (`aria-invalid`, `aria-describedby`). Falha
  (banco fora, rede) aparece pela mesma mensagem, mas é exceção, e não recusa.
- **Os motivos de recusa saem do tipo do repositório**, e o `switch` da mensagem não tem
  `default`: motivo novo quebra a compilação, em vez de cair no vazio, que é a recusa engolida
  como sucesso. Em arquivar só `NAO_ENCONTRADO` é alcançável, mas os dois são tratados.
- **Sem `toast`.** A linha muda de nome, de cor ou de bloco na própria lista, pelo
  `revalidatePath` da action, e o aviso seria ruído sobre o que já está visível.
- **O foco volta ao botão que abriu.** Sair da edição desmonta o campo que o tinha, e sem isso
  ele cairia no `body`; a lista devolve ao *Editar* da linha. Arquivar move a linha de um `<ul>`
  para o outro, e com ela o botão clicado: o efeito reencontra o botão pelo mesmo id, depois que
  a lista nova chega. Por isso depende de `categorias` (identidade nova a cada resposta do
  servidor) e não do clique, que focaria o nó que está para morrer.
- O rótulo do botão de arquivar muda com a gravação em voo, mas o `aria-label` fica no
  infinitivo, para o nome acessível não trocar no meio do clique.

## configuracoes/lista-contas.tsx

Componente de cliente. A lista de contas: editar nome, cor, dia de fechamento, dia de
vencimento e se a conta está ativa, e criar conta nova. Recebe `contas`, **todas**, inativas
incluídas: `/despesas` e `/resumo` filtram as ativas, e é desta tela que se volta atrás.
Chama `acaoEditarConta` e `acaoCriarConta`
([`actions/configuracao.ts`](servidor.md#actionsconfiguracaots)).

O formulário de conta nova substitui o botão *Nova conta* em vez de aparecer abaixo dele: um
botão vivo ao lado do formulário convidaria a clicar de novo no meio do preenchimento. É um
componente à parte, e não uma variante do de edição, porque os dois diferem no que importa:
só o de criação escolhe o `tipo`, não tem `ativa` (conta nasce ativa) e chama outra action.
Criar escolhe o `tipo`, editar nunca o toca, e o motivo está em
[criar conta escolhe o tipo](../decisoes.md#criar-conta-escolhe-o-tipo-editar-nunca-o-toca).
No formulário novo, `ehCartao` é estado: os campos de dia aparecem e somem conforme a pessoa
escolhe.

- **Os dois dias do cartão** moram em `CamposDeCartao`, partilhado por criar e editar, para a
  exigência nunca divergir: são os campos que `CARTAO_SEM_DIAS` recusa no servidor, e um
  `required` corrigido só de um lado deixaria o outro mandando payload que o servidor rejeita.
  Conta externa não os renderiza; ausentes do `FormData`, a gravação manda `null`.
- **`diaDoFormulario`** devolve inteiro ou `null`. Campo ausente vira `null`, o valor certo
  numa conta sem fatura; vazio também, para a action responder `CARTAO_SEM_DIAS`, que a tela
  sabe mostrar. O que não pode acontecer é virar `0` (`Number('')` é zero): passaria pelo
  `.nullable()` e morreria no `.min(1)` como exceção opaca.
- **A recusa aponta os campos.** `CARTAO_SEM_DIAS` traz a mensagem pronta e os `campos` que
  faltam, e `marcacaoDoCampo` os marca no input, para a pessoa saber qual dia falta.
  `NOME_DUPLICADO` não é alcançável: `Conta.nome` não é único no schema, e duas contas de mesmo
  nome, uma de cada pessoa, são dado legítimo; o tipo o traz porque a categoria precisa dele, e
  é tratado para não precisar de `as` nem de `default`. A recusa nunca fecha o formulário nem
  limpa o campo.
- **`onSubmit` com `preventDefault`**, pelo mesmo motivo da lista de categorias (armadilha 10 de
  [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam)): com `action={}` a recusa
  `CARTAO_SEM_DIAS` apareceria com os campos já de volta ao que está gravado. `ativa` é o único
  campo controlado: é booleano, não há `defaultValue` que o React 19 possa restaurar, e vai
  para a action direto do estado.
- **Os rótulos ficam visíveis** aqui, ao contrário das categorias: são até cinco campos na
  linha, e "fecha dia" e "vence dia" são dois números de dois dígitos lado a lado.
- **Linha em repouso.** Mostra "Conta externa" ou "Cartão · fecha dia X · vence dia Y"; cartão
  sem dia só existe em dado antigo ou vindo do Prisma Studio, e mostrar o buraco é melhor do que
  escondê-lo, pois é ele que derruba o cálculo da competência na hora de lançar.
- **O foco volta ao *Editar* da linha** ao sair da edição, como em
  [`lista-categorias.tsx`](#configuracoeslista-categoriastsx).

## configuracoes/lista-membros.tsx

Componente de cliente. A lista das pessoas: nome, cor e quem absorve a sobra do rateio. Recebe
`membros`. Não há "nova pessoa" nem exclusão: são duas, fixadas pela allowlist de e-mails do
login ([`auth.ts`](servidor.md#authts)), e cadastrar aqui criaria alguém que não consegue entrar.
O tipo `Membro` deixa o `email` de fora de propósito: é a chave da allowlist, `editarMembro` não
o grava, e trocá-lo tiraria a pessoa do próprio sistema.

- **Edição de nome e cor**, com os rótulos só para leitor de tela (são dois campos, e o nome já
  aparece escrito no próprio campo). Segue o que as outras listas fazem: `onSubmit` com
  `preventDefault` (armadilha 10 de
  [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam)), recusa que não fecha o
  formulário, e foco devolvido ao *Editar* da linha. `NOME_DUPLICADO` não é alcançável, porque
  `Membro.nome` não é único, mas o `switch` o trata, sem `default`.
- **Pessoa inativa** aparece com "(inativa)" em vez de escondida, mas não há como reativar
  por aqui: `editarMembro` grava nome e cor, e nada mais. Desativar pessoa não será
  construído ([decisão](../decisoes.md#desativar-pessoa-não-será-construído)).
- **`EscolhaDaSobra`** é o grupo de radio de quem fica com o centavo de sobra do rateio. É radio,
  e não um `Switch` por linha, porque dois interruptores independentes permitem marcar zero ou
  dois, e a invariante é que **exatamente um** membro absorva a sobra
  ([a sobra de centavos](../decisoes.md#a-sobra-de-centavos-vai-sempre-para-o-mesmo-membro)). O
  radio nativo já carrega a regra: o navegador desmarca o outro e o leitor de tela anuncia
  "1 de 2". O `radio-group` do shadcn não foi instalado, para não acrescentar um componente
  gerado por um único uso; `accent-acento` pinta o controle com o token da casa.
- **A gravação é imediata**, no `onChange`, sem botão de salvar, e por isso o valor exibido é
  otimista: `useOptimistic` segura a escolha nova durante a transição. Sem ele, o React
  devolveria o radio ao valor antigo no primeiro render da transição, e o clique pareceria não
  ter pegado. Terminada a transição, o valor volta a ser o do servidor: o novo, se gravou, ou o
  antigo, se recusou, e então a mensagem ao lado explica. Um `role="status"` "Salvando…" é o
  único aviso em voo, já que não há botão cujo rótulo o carregue.
- **Zero membros marcados é estado possível no banco**, e uma das razões de a tela existir:
  nenhum radio fica marcado e o aviso pede a escolha.

## configuracoes/lista-terceiros.tsx

Componente de cliente. A lista de terceiros, quem vai devolver um reembolso: criar, renomear,
arquivar e desarquivar. Recebe `terceiros`, **todos**, arquivados incluídos, porque é a única
tela que os mostra. Não se exclui terceiro, como não se exclui categoria: arquivar tira o nome
das sugestões do painel e deixa os lançamentos como estão, e renomear muda o nome em todos eles
([o terceiro como cadastro](../specs/2026-12-09-terceiros-como-cadastro-design.md)). Chama as
actions de terceiro em [`actions/configuracao.ts`](servidor.md#actionsconfiguracaots).

Tem a mesma forma da lista de categorias, sem cor, e vale o que está dito lá: `onSubmit` com
`preventDefault` (a recusa de nome repetido chegaria com o campo em branco com `action={}`),
recusa que não fecha o formulário nem limpa o campo, `currentTarget` lido antes do `await`, e
foco devolvido ao botão que abriu, tanto ao sair da edição quanto depois de arquivar. O campo de
nome é `CampoNomeDoTerceiro`, e o botão de editar não existe no bloco de arquivados, onde a
única ação é desarquivar.

## resumo/cartoes-resumo.tsx

Os três números que alguém abre o Resumo para ver: o total que cada membro paga no mês e a
fatura de cada conta de cartão, com a situação contra o extrato. Recebe `resumo` (`ResumoMes`,
de [`totais.ts`](dominio.md#totaists)), `membros`, `contasCartao` e `valoresReaisPorConta`.

Não há soma nem segunda fonte de verdade aqui: tudo sai do `ResumoMes` que a página monta com
`calcularResumo`, mais `conferir` ([`conferencia.ts`](dominio.md#conferenciats)). Os mesmos números
estão na matriz logo abaixo, e se um dia divergirem o erro está em como este componente lê o
resumo, e não em dois cálculos.

- **Cartão do membro.** O número grande é o *Cabe a* mais o *A receber*, com "próprio + metade"
  embaixo e a parcela "+ a receber" só no mês em que há reembolso (sem ele o total é o próprio
  *Cabe a*, e "+ R$ 0,00 a receber" seria ruído). A decisão está em
  [o cartão mostra o que ela paga](../decisoes.md#o-cartão-de-cada-pessoa-mostra-o-que-ela-paga-no-mês-com-o-a-receber).
- **Cartão da fatura.** Mostra o *Somado* da conta e o `SeloConferencia`.
- **O nome do membro e o "Fatura X" são `span`, não heading.** Foi avaliado e recusado. `h2`
  poria os três no degrau do `h2` que a conferência já usa para o nome do cartão, e o mesmo
  cartão apareceria duas vezes no sumário. `h3` pularia nível, pois acima dos cartões não há
  `h2`. O grupo é nomeado pelo `aria-label` da `section`, que já é um landmark `region`. E o que
  está no cartão é um rótulo grudado num número: como `span`, o cartão é lido de uma vez
  ("Nardy, R$ 474,25, R$ 423,75 próprio mais R$ 50,50 da metade"); como heading, a navegação
  por H entregaria o nome e deixaria o número para trás.

## resumo/conferencia-fatura.tsx

Componente de cliente. A faixa onde se digita o que veio no extrato do cartão e se vê quanto ele
diverge do que o sistema somou. Uma por conta de cartão, logo abaixo da matriz. Recebe `contaId`,
`competencia`, `nome`, `somado`, `valorReal` e `status` (`StatusFatura`). Chama
`acaoRegistrarValorReal` ([`actions/fatura.ts`](servidor.md#actionsfaturats)) e monta o
`SeloConferencia` e a `TravaFatura`.

O selo é o mesmo objeto do cartão lá em cima: aqui fica ao lado do campo, no momento de digitar,
e lá responde de longe. O texto do estado diz as três situações do `StatusFatura` (`ABERTA`,
`CONFERIDA`, `TRAVADA`), por um `switch` sem `default` de propósito: valor novo no enum vira erro
de tipo, e não uma tela que mente. `CONFERIDA` é escrita de verdade, por `registrarValorReal`,
quando o extrato bate, e desfeita quando o valor é corrigido para um que não bate
([`CONFERIDA` é automática](../decisoes.md#conferida-é-automática-e-desfeita-quando-o-valor-muda)).

- **`onSubmit` com `preventDefault`, nunca `action={enviar}`.** Com `action`, o valor do
  extrato recém-digitado seria apagado exatamente quando o servidor recusa por
  `FATURA_TRAVADA`, a recusa que esta faixa existe para mostrar. A medição está em
  [`painel-lancamento.tsx`](#despesaspainel-lancamentotsx), e é a mesma forma das listas de
  Configurações. Não "simplifique" de volta para `action={}`.
- **O `key` do `CampoValor`** é `valorReal ?? 'vazio'`. O `useState` do campo lê o valor inicial
  só na montagem, e sem a troca de chave ele ficaria preso no valor antigo depois de salvar.
  Não conflita com o `onSubmit`: quem remonta o campo é a troca de `key`, não o reset do React.
- **Valor inválido** (o parser recusa) vira a mensagem "Use o formato 1.234,56" sem chamar o
  servidor. `currentTarget` é lido antes de qualquer `await`.
- **Sucesso leva `toast`.** Gravar o extrato não muda nada visível por si só, porque o número
  volta a aparecer no mesmo campo de onde saiu; sem o aviso a pessoa não sabe se salvou.
- **Fatura travada desabilita campo e botão, mas isso é cortesia.** Quem recusa é o servidor, e
  a recusa continua virando mensagem ("Essa fatura está travada…"), porque a fatura pode travar
  entre o carregamento da página e o envio.
- **A `TravaFatura` fica fora do `form`**: travar é um gesto próprio, com confirmação, e dentro
  do formulário o botão do diálogo disputaria o submit.
- O id do campo e o do estado levam o `contaId`, porque há uma faixa por cartão na mesma
  página e `htmlFor` e `aria-describedby` têm que apontar para a desta faixa.

## resumo/matriz-resumo.tsx

A matriz de pessoas por conta, em três bandas: *Gastos do mês* (cada pessoa e o Conjunto),
*Rateio do conjunto, 50/50* (a metade de cada um) e *Resultado*. Recebe `resumo`
(`ResumoMes`), `competencia`, `membros` e `nomesDeConta` (o nome de cada coluna).

Nenhuma soma, subtração ou ordenação de dinheiro acontece aqui: tudo vem pronto do `resumo`,
que os cartões acima também leem, então os dois só divergem se um deles parar de ler daí. A
tabela tem uma coluna por conta mais o *Total*, uma linha por pessoa em cada banda, e o fundo
`realce` nas linhas fortes (*Cabe a*, *Total de*, *Somado*).

- **Zero é "não gastou nada", e não "gastou zero reais".** A célula mostra um travessão
  apagado, e o `sr-only` "zero" existe porque o travessão sozinho, num leitor de tela, tende a
  virar "traço".
- **As linhas *A receber* e *Total de* só existem no mês com reembolso**, aparecem em bloco, e
  ficam entre os *Cabe a* e o *Somado*, que é onde respondem por que o *Somado* é maior que a
  soma dos de cima: as linhas *Total de* fecham a conta e somam exatamente o *Somado*. É a única
  exceção à regra de que a matriz mostra toda linha, com travessão quando zero: sem reembolso o
  *Somado* fecha com a soma dos *Cabe a*, e duas linhas vazias permanentes sugeririam uma
  lacuna que não existe. O `caption` acrescenta uma frase só nesse caso.
- **A linha *A receber* e a lista abaixo leem de lugares diferentes** (armadilha 20 de
  [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam)): confira os dois se mexer
  em um.

## resumo/selo-conferencia.tsx

O selo da situação da fatura contra o extrato (`SituacaoConferencia`, de `conferir`), com o mesmo
texto e a mesma cor em todo lugar onde aparece. Recebe `situacao` e `diferenca`. Aparece duas
vezes no Resumo, no cartão e na faixa de conferência, e é por isso que o texto, a classe e o
próprio `Badge` moram aqui: duas cópias da tabela de situações é como elas passam a discordar.

A tabela é `selo()`, um `switch` sem `default`. `diferenca` só é lido, nunca recalculado, e
`BATE` e `SEM_EXTRATO` nem o usam. As quatro situações trazem fundo **e** tinta, e é isso que
dá a mesma forma a todas: a que sobrar sem fundo herda o `bg-superficie-alta` do
`variant="secondary"`, que em cima do cartão some (era o caso de `SEM_EXTRATO`, e o selo parecia
texto solto ao lado de três pílulas). O `cn` resolve o conflito a favor da classe daqui, então
quem manda na cor é esta tabela, e não a variante.

`SEM_EXTRATO` usa `realce`, o cinza de destaque da casa, neutro de propósito: enquanto o extrato
não chega não há o que comemorar nem do que se preocupar. Ele pesa contra o cartão o mesmo que
os outros três (1,117:1 sobre `superficie`, entre o `positivo-fundo` com 1,137 e o
`atencao-fundo` com 1,113; o `superficie-alta` pesava 1,043, e foi daí que o selo sumiu), e
`tinta-fraca` sobre `realce` dá 5,03:1, acima do 4,5:1 que `text-xs` pede.

## resumo/secao-a-receber.tsx

Componente de cliente. A lista que explica a linha *A receber* da matriz: o que o casal pagou
neste mês e alguém de fora vai devolver, agrupado por terceiro. Recebe `linhas`
(`LinhaAReceber`, de [`servidor.md`](servidor.md#repositoriosresumots)), e o agrupamento vem de
`agruparPorTerceiro` ([`a-receber.ts`](dominio.md#a-receberts)). A regra está em
[a seção *A receber de terceiros*](../regras-de-negocio.md#a-seção-a-receber-de-terceiros) e a
decisão em [a seção "A receber" não guarda data](../decisoes.md#a-seção-a-receber-não-guarda-data-e-não-atravessa-meses).

- Item de parte marca a parte (`parteId`) e diz *parte de R$ X* na segunda linha.
- **Não aparece em mês sem reembolso**, a mesma regra das linhas da matriz: sem nada a receber,
  o *Somado* fecha com a soma dos *Cabe a*, e uma seção vazia permanente sugeriria uma lacuna
  que não existe.
- **Fica logo abaixo da matriz**, e não numa tela própria, porque o número já está ali em cima:
  lista e total a um palmo um do outro. Para duas ou três linhas por mês, uma entrada na barra
  lateral seria navegação sem conteúdo.
- **Um grupo por terceiro**, com o total em aberto dele. O grupo "Sem terceiro" junta os
  reembolsos antigos, de antes de o nome ser obrigatório. O cabeçalho mostra o que está em aberto
  e, quando parte já foi devolvida, "de" quanto.
- **Marcar como recebido não altera número nenhum.** O valor está fora do gasto do casal e
  dentro do *Somado* nos dois estados; a marca responde de quem ainda cobrar. Dívida aqui é
  informação, não contabilidade. A marca é **da parcela deste mês**: num parcelado, receber
  outubro não diz nada sobre novembro.
- **O interruptor é otimista.** `ItemAReceber` guarda `recebido` em estado local e o troca na
  hora; se o servidor recusar (`CONFLITO` ou falha), volta atrás e avisa por `toast`. Sem isso o
  controle fica parado por meio segundo, e a pessoa clica de novo, mandando a marca contrária.
  Chama `acaoMarcarReembolso` ([`actions/lancamento.ts`](servidor.md#actionslancamentots)). A
  seção guarda, por lançamento, a `versao` que o servidor devolveu e a marca de um interruptor em
  andamento; cada item manda a maior entre a `versao` da linha e a devolvida. Enquanto um
  interruptor do lançamento está em andamento, os outros dele ficam desabilitados: as partes da
  mesma compra dividem a `versao` do lançamento, e a segunda marca mandaria a velha.
- **Copiar cobrança.** No cabeçalho de cada grupo com terceiro e com algo em aberto, um botão
  monta o texto por `montarCobranca` ([`cobranca.ts`](dominio.md#cobrancats)) e o grava na área
  de transferência (`navigator.clipboard.writeText`), com o aviso *Cobrança de ‹nome› copiada.*;
  se o navegador recusar, *Não foi possível copiar.* O grupo *Sem terceiro* não tem botão: não há
  nome para a saudação. A mensagem usa as linhas como vieram do servidor, e não o estado otimista
  dos interruptores: ligar *Recebido* e copiar no mesmo instante pode levar o estado de um
  momento antes, e isso foi aceito.

## resumo/trava-fatura.tsx

Componente de cliente. Fechar e reabrir o mês, ao lado do número que se acabou de conferir.
Recebe `contaId`, `competencia`, `nome`, `travada` e `temExtrato`. Chama `acaoTravarFatura` e
`acaoDestravarFatura` ([`actions/fatura.ts`](servidor.md#actionsfaturats)). Os desenhos estão em
[travar exige o extrato](../decisoes.md#travar-fatura-exige-o-extrato-preenchido) e na
[trava](../regras-de-negocio.md#trava).

- **Os dois gestos pedem confirmação**, num `AlertDialog`, e não só o destravar. O invariante 5
  exige explicitude ao destravar, mas travar também é consequente: deixa o mês inteiro
  somente-leitura, e descobrir isso ao tentar lançar é pior do que um diálogo a mais. O texto do
  diálogo diz o que passa a valer.
- **Sem extrato registrado o botão *Fechar o mês* fica desabilitado**, com um `title` que diz
  por quê, para a pessoa não ficar clicando num controle morto sem relação visível com o campo
  vazio ao lado.
- **Quem travou não vem da tela**: a action resolve o membro pela sessão
  ([o membro vem da sessão](../decisoes.md#o-membro-que-travou-vem-da-sessão-não-da-tela)).
- **Não fecha no meio do envio.** Com `pendente`, `onOpenChange` e a tecla Esc são ignorados,
  porque fechar deixaria a transição órfã e a mensagem de recusa sem onde aparecer; é a mesma
  trava do diálogo de exclusão.
- **`textoDaRecusa`** traduz os quatro motivos (`SEM_EXTRATO`, `NAO_EXISTE`, `FATURA_TRAVADA`,
  `NAO_ESTAVA_TRAVADA`) por um `switch` sem `default`: motivo novo em `ResultadoTrava` vira erro
  de tipo, e não uma mensagem vazia. A recusa fica dentro do diálogo, que só fecha no sucesso,
  quando então aparece o `toast`.

## graficos/pecas.tsx

O que os três gráficos têm em comum, para não divergirem no que é pura repetição (um tooltip de
formato diferente entre gráficos da mesma tela faz a pessoa reaprender a ler a cada seção).
Exporta quatro peças:

- **`SemDado({ children })`**: mês sem dado não vira gráfico vazio, vira uma frase numa caixa
  tracejada.
- **`CaixaDaDica({ titulo, itens })`**: a dica do hover. Cada `ItemDaDica` tem `nome`,
  `valorCentavos` e, opcional, `cor`, o quadradinho ao lado do nome (omitido em série única). O
  texto usa a cor de tinta, nunca a da série: quem carrega identidade é o quadradinho, e valor
  colorido fica ilegível justamente nas séries de tom mais claro.
- **`Moldura({ titulo, explicacao, children })`**: a seção com o título e uma linha que diz o que
  o gráfico responde.
- **`mesCurto(competencia)`**: `AAAA-MM` vira `mar/26`, porque o eixo de mês não comporta o nome
  inteiro.

Tipos: `ItemDaDica`.

## graficos/grafico-categorias.tsx

Componente de cliente. Onde o dinheiro foi no mês: barras horizontais, da maior para a menor.
Recebe `fatias` (`FatiaDeCategoria[]`, de `rankingDeCategorias`,
[`graficos.ts`](dominio.md#graficosts)); sem fatia, mostra `SemDado`. Por que são três gráficos e
não os quatro da spec, e o que a paleta custou, está em
[os gráficos](../decisoes.md#os-gráficos-três-e-por-que-não-os-quatro-da-spec).

- **Horizontal, e não vertical**, porque o rótulo é o nome da categoria: na vertical ele vira
  texto girado ou cortado, e com treze categorias não cabe.
- **A cor vem do banco**, a mesma da bolinha da grade, e é reforço, não identidade: cada barra
  leva o nome ao lado e o valor na ponta. É isso que torna aceitável a paleta que o validador de
  dataviz reprovou ([a paleta das categorias](../decisoes.md#a-paleta-das-categorias-reprovou-no-validador-e-mesmo-assim-ficou)).
  Como dado, entra por `fill` inline, a mesma exceção à proibição de cor literal que a bolinha
  da grade abre.
- **A altura é por item** (`fatias.length * 32 + 16`, no mínimo 150), e não fixa: com altura
  fixa, doze categorias dividiriam o espaço que três ocupam e as barras virariam fios.

## graficos/grafico-evolucao.tsx

Componente de cliente. O gasto mês a mês, **empilhado** em compras novas e parcelas de compras
anteriores. Recebe `meses` (`MesDaEvolucao[]`, de `evolucaoMensal`) e `competenciaAtual`, o mês
que se está olhando; sem mês, mostra `SemDado`. O porquê de empilhar está em
[a evolução é empilhada para não mentir](../decisoes.md#a-evolução-mensal-é-empilhada-para-não-mentir):
um mês em que ninguém lançou nada ainda aparece com valor, porque parcelas de compra antiga
caem nele, e uma linha única desenharia isso como "gasto daquele mês". Empilhado, esses meses
mostram a faixa de novas vazia, e a queda depois do mês corrente, que é parcelado terminando e
não gasto diminuindo, se explica sozinha.

- **A linha vertical "mês visto"** marca `competenciaAtual`: à direita dela não há compra nova
  possível, só compromisso já assumido. Some se o mês não está na série.
- **Anteriores embaixo, novas em cima**: o que varia de mês para mês é a compra nova, e série
  que varia lê melhor longe da base.
- **A legenda fica embaixo**: no topo ela disputaria a faixa com o rótulo da linha de
  referência, e os dois se sobreporiam.
- As cores das duas séries são tokens (`--color-grafico-novas` e `--color-grafico-anteriores`),
  e o tema escuro vem de graça ([as cores das séries](../decisoes.md#as-cores-das-séries-são-token-não-literal)).
  Sem animação (`isAnimationActive={false}`).

## graficos/grafico-projecao.tsx

Componente de cliente. O que já está comprometido daqui para a frente, a pergunta que a planilha
nunca soube responder: uma aba por mês não enxerga a parcela que ainda vai cair. Recebe
`projecao` (`Projecao`, de `projecao()`, [`graficos.ts`](dominio.md#graficosts)); sem mês, mostra
`SemDado`. **Nada aqui é estimativa**: cada real é uma parcela já gravada, de compra já feita.
Ver [projeção e alerta](../regras-de-negocio.md#9-projeção-e-alerta).

O número grande (o total e "comprometidos até" o último mês) vem antes do gráfico de propósito:
a resposta é "quanto" e "até quando", e a distribuição mês a mês é o detalhe de quem quiser
olhar. Pôr o gráfico primeiro faria procurar no desenho uma informação que cabe numa linha. É
série única, então sem legenda: o título já diz o que a barra é.

## recorrentes/lista-recorrentes.tsx

Componente de cliente. As despesas que se repetem todo mês (assinatura, seguro, mensalidade):
a lista, o botão *Nova recorrente* e o formulário. Recebe `recorrentes`, `contas`, `categorias`
e `membros` (id, nome e cor, para a faixa; só as opções que se **oferecem** para recorrente nova: contas ativas e categorias
não arquivadas), e `competenciaPadrao`, o mês corrente no fuso de casa, vindo do servidor, como
padrão do "a partir de". Chama `acaoCriarRecorrente` e `acaoEditarRecorrente`
([`actions/recorrente.ts`](servidor.md#actionsrecorrentets)).

**Cadastrar aqui não lança nada.** A recorrente só vira lançamento quando alguém clica na faixa
do Despesas, mês a mês ([a decisão](../decisoes.md#recorrente-vira-lançamento-por-clique-não-por-abrir-o-mês)).
O subtítulo da página `/recorrentes` diz isso em voz alta, porque "cadastrei e não apareceu"
seria a primeira dúvida de quem usa. A lista não tem título próprio: ela é a página inteira, e
o `h1` da página já diz *Recorrentes*. O estado `aberto` é `null` (fechado), `'nova'` (criando)
ou o id de quem está sendo editada.

**Uma seção por pessoa e uma do Conjunto**, na ordem e com as chaves das seções do Despesas (o
id do membro, ou `CHAVE_CONJUNTO`). As três aparecem sempre, mesmo vazias; a exceção é não haver
recorrente nenhuma, que mostra só *Nenhuma recorrente cadastrada*. O cabeçalho tem a
`FaixaCor`, o nome, *N ativas* e o total por mês das ativas — inclusive a que só começa num mês
adiante: é o fixo cadastrado, e não o de um mês. A desativada fica na seção do dono, no fim, fora
da contagem e do total. O `agrupar` roda duas vezes com a mesma ordem: com todas, para a lista;
só com as ativas, para o cabeçalho. As seções não minimizam (decisão do usuário: a lista é curta).
A linha não repete o dono: a seção já diz de quem é.

- **Um formulário só, nos dois modos.** Ao contrário das contas, criar e editar têm exatamente
  os mesmos campos; a única diferença é o interruptor *Ativa*, que só faz sentido em quem já
  existe. Mudar o valor vale para os próximos meses, e o que já foi lançado não muda.
- **`onSubmit` com `preventDefault`**, e não `action={}`: com `action`, o React 19 devolve os
  campos não controlados ao valor inicial quando o envio termina, e a pessoa perde o que digitou
  justamente quando há erro para corrigir (armadilha 10 de
  [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam)).
- **Editando, conta e categoria da recorrente entram nas opções mesmo aposentadas**
  (`contasOferecidas`, `categoriasOferecidas`). É a armadilha 11 de
  [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam) na forma daqui: um `Select`
  cujo `defaultValue` não está na lista cai na primeira opção em silêncio, e salvar trocaria a
  conta e a categoria sem ninguém ver.
- **O escopo é um select só**: cada membro, mais "Conjunto". Um valor de membro vira
  `PESSOAL` com `membroId`; "Conjunto" não manda membro. O padrão é o dono da recorrente ao
  editar, e o primeiro membro ao criar.
- Valor ilegível (`reaisParaCentavos` lança) vira "Valor inválido" sem chamar o servidor.

## lixeira/lista-lixeira.tsx

Componente de cliente. A lixeira: os lançamentos excluídos, com o botão de restaurar. Recebe
`itens` (`ItemDaLixeira[]`, de [`repositorios/lixeira.ts`](servidor.md#repositorioslixeirats));
sem itens, diz que está vazia e que nada é apagado de verdade. Chama `acaoRestaurarLancamento`
([`actions/lancamento.ts`](servidor.md#actionslancamentots)) com a `versao` do item.

É a única tela que não é de um mês e a única leitura **por lançamento**, e não por parcela
(armadilha 21 de [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam)). O que se
procura é "o que eu acabei de excluir", e mostrar doze linhas de um parcelado mentiria sobre o
que volta ao restaurar. Por isso cada item mostra o rótulo da faixa de parcelas
(`rotuloDaFaixa`) e a faixa de meses em que elas caem (`faixaDeMeses`: "primeiro a último", ou o mês
só quando é um), que nenhuma outra tela precisa. A data e hora da exclusão saem no fuso de
casa. A lixeira não esvazia, e isso foi escolhido
([a lixeira não esvazia](../decisoes.md#a-lixeira-não-esvazia-e-isso-foi-escolhido)).

Restaurar pode ser recusado: `FATURA_TRAVADA` mostra a frase de `descreverTrava`
([`trava.ts`](dominio.md#travats)), a mesma de qualquer gravação barrada; qualquer outro motivo
é conflito de versão, "Alguém mexeu neste lançamento". Sucesso leva `toast`.
