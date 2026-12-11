# Rotas e middleware

As rotas de `src/app/` e o `src/middleware.ts`: onde o mundo externo entra. O mapa está em
[`arquitetura.md`](../arquitetura.md#camada-4--srcapp). A página lê o banco e o calendário,
decide o que carregar e entrega tudo pronto a um componente de
[`componentes.md`](componentes.md); a gravação não passa por aqui, vai por server action
([`servidor.md`](servidor.md)). A tela de login e o handler do Auth.js (`(auth)/entrar/` e
`api/auth/`) são configuração de identidade e não têm entrada neste arquivo.

## middleware.ts

Tudo exige sessão, menos o que o próprio login precisa e os arquivos estáticos.

- **Regra:** o `matcher` deixa de fora `api/auth`, `entrar`, `_next/static`, `_next/image` e
  todo caminho terminado em `.extensao` (`.*\.[^/]+$`), que cobre o que mora em `public/`.
- **Por quê:** sem a regra da extensão, o middleware respondia arquivo estático com
  redirecionamento para o login. `/robots.txt` devolvia 307 para `/entrar` em produção, e um
  buscador leria a tela de login no lugar do arquivo. O mesmo valeria para `manifest.json`,
  `sitemap.xml` e qualquer imagem pública. `favicon.ico` saiu da lista nominal porque a regra
  já o cobre, e manter exceção por nome sugeria que arquivo estático precisa dela.
- **Cuidado:** nenhuma rota deste sistema tem ponto no caminho. **Se um dia existir uma, ela
  nasce sem login**, e o sintoma é uma página privada abrindo para qualquer um.

O middleware em si é só o `auth` reexportado; quem barra é o `callbacks.authorized`, e sem ele
nenhuma rota é barrada (armadilha 4 de
[`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam)).

## competencia-atual.ts

A única fronteira de fuso horário do sistema: as duas funções que dizem que dia e que mês é
hoje. Fica fora de `src/domain/` de propósito, porque é a única peça que toca o relógio, e por
isso não é função pura nem tem teste automatizado.

### dataDeHoje(): DataISO

- **Regra:** a data de hoje no fuso `America/Sao_Paulo`, no formato `AAAA-MM-DD` de `DataISO`.
  O formato sai de `Intl.DateTimeFormat('sv-SE', { timeZone })`, que já formata a data
  corrigida nesse padrão.
- **Por quê:** na Vercel o runtime roda em UTC. Usar `new Date()` direto faz as telas virarem
  o dia, e o mês, entre 21h e meia-noite no horário de Brasília. Nenhum outro lugar deve
  chamar `new Date()` para descobrir o dia corrente.

### competenciaAtual(): Competencia

A competência de `dataDeHoje()`, no mesmo fuso. É o valor padrão do `?competencia=` em todas
as telas de mês.

## layout.tsx

O layout raiz: o `metadata`, a fonte (Geist), o `Toaster` e o atributo `data-tema` do `<html>`.
O `Toaster` é só para ação sem resultado visível na tela, por isso curto (3 segundos) e
discreto, no canto inferior direito.

O tema forçado vem de **cookie**, lido aqui no servidor, e não de `localStorage`: o servidor
consegue ler cookie e já entrega `data-tema` no HTML. A alternativa, aplicar o atributo por
script antes da primeira pintura, foi construída e descartada, porque o `<html>` ganhava um
atributo que o HTML do servidor não tinha e o React reclamava de hidratação a cada
carregamento; `suppressHydrationWarning` não suprime esse caso no Next 16. O custo é que ler
cookie torna o layout raiz dinâmico e `/entrar` deixa de ser pré-renderizado, o que não pesa
num sistema em que todo o resto já depende de sessão. A decisão inteira está em
[`decisoes.md`](../decisoes.md#o-tema-escuro-guarda-a-escolha-num-cookie-não-no-localstorage)
e a armadilha, em [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam) (22).

O nome do cookie e o tipo vêm de `casco/tema-compartilhado.ts`
([`componentes.md`](componentes.md#cascotema-compartilhadots)), sem `'use client'`, para o
servidor poder importá-los.

## page.tsx

A raiz `/`. Não tem conteúdo próprio: redireciona para `/despesas`, a grade do mês, onde o
casal passa quase todo o tempo. O middleware já exigiu sessão antes de chegar aqui.

## (app)/layout.tsx

O casco comum das telas autenticadas: a barra lateral fixa à esquerda e o conteúdo da página
ocupando o resto. `min-w-0` no `main` impede uma grade larga de estourar o flex, em vez de
rolar dentro do próprio container.

- **Não lê a competência.** A competência mora na query string, e layout do App Router não
  recebe `searchParams` (armadilha 9 de
  [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam)). Cada página resolve a sua;
  quem lê o mês para preservá-lo ao trocar de tela é a própria `BarraLateral`, por
  `useSearchParams()`.
- **`Suspense` em volta da barra.** `BarraLateral` é de cliente por causa desse hook, e o Next
  exige uma fronteira de `Suspense` em volta de quem o usa: sem ela, `npm run build` falha com
  "useSearchParams should be wrapped in a suspense boundary". O fallback repete a largura exata
  da barra (`w-56`, e `w-16` abaixo de 1180px) para a tela não pular ao hidratar.
- **`Identidade` entra como `children` da barra.** Ela é de servidor (lê a sessão com
  `auth()`), e passar como `children` é o jeito de um componente de servidor viver dentro de
  um de cliente sem virar prop serializada.

Conversa com [`casco/barra-lateral.tsx`](componentes.md#cascobarra-lateraltsx) e
[`casco/identidade.tsx`](componentes.md#cascoidentidadetsx).

## (app)/error.tsx

Componente de cliente. A fronteira de erro das telas autenticadas: um `error.tsx` em `(app)/`
cobre todas de uma vez, porque grupo de rota é segmento comum para as convenções de arquivo,
só não entra na URL. Renderiza dentro do casco, com a barra lateral ainda na tela, por isso
não constrói caminho de volta. Erro lançado pelo próprio `(app)/layout.tsx` **não** cai aqui;
para isso a fronteira teria que estar no segmento acima.

- **Props.** O Next entrega três: `error`, `reset` e `retry` (a assinatura está em
  `next/dist/client/components/error-boundary.d.ts`, `ErrorInfo`). O tipo declara `reset` para
  não mentir sobre o contrato, mas o componente só usa `error` e `retry`.
- **Não engole exceção.** Não há `try/catch`: quando o componente renderiza, o erro já foi
  lançado e já chegou ao log do servidor. A fronteira só troca a tela branca por uma
  mensagem, e mostra o `digest` do erro para achá-lo no log.
- **O botão chama `retry`, e não `reset`.** `reset` só limpa o estado da fronteira e remonta
  os mesmos filhos, sem nova busca no servidor, o que nunca recupera erro vindo de Server
  Component, e todo erro daqui vem de um (as páginas são `async` e consultam o banco).
  `retry` faz `router.refresh()` e só então limpa o estado, ou seja, chama o servidor de novo.
  Um "Tentar de novo" que não tenta de novo seria a mesma desonestidade que o texto evita.
- **A mensagem não afirma dado incoerente.** `calcularResumo` lança de propósito para entrada
  incoerente (conta desconhecida, parcela pessoal sem membro, conjunto sem rateio, cotas que
  não fecham), mas esta fronteira pega qualquer erro do segmento, e um tropeço de rede no Neon
  cai aqui também. Num sistema de dinheiro, dizer "seus dados estão incoerentes" quando o
  banco só piscou é pior que não dizer nada. O texto diz só o que se sabe: a tela não subiu, o
  erro ficou registrado, e insistir resolve se, e somente se, foi coisa passageira.

## (app)/despesas/page.tsx

A grade do mês, em `/despesas`. Recebe `searchParams` (uma `Promise`, é preciso `await`):
`competencia` (padrão `competenciaAtual()`), `conta` (o filtro de conta), `q` (a busca) e
`destaque` (o lançamento a destacar, vindo de um resultado de busca). Monta a faixa de
competência, a barra de busca e, abaixo, ou os resultados da busca ou a grade.

Conversa com [`FaixaCompetencia`](componentes.md#cascofaixa-competenciatsx),
[`BarraBusca`](componentes.md#despesasbarra-buscatsx),
[`ResultadosBusca`](componentes.md#despesasresultados-buscatsx),
[`FaixaRecorrentes`](componentes.md#despesasfaixa-recorrentestsx) e
[`GradeLancamentos`](componentes.md#despesasgrade-lancamentostsx), que recebe a competência, as
linhas e as listas de apoio do painel (o painel em si está em
[`componentes.md`](componentes.md#despesaspainel-lancamentotsx)). Os repositórios usados estão
em [`servidor.md`](servidor.md).

- **Seções minimizadas.** O cookie `COOKIE_SECOES_MINIMIZADAS` é lido aqui, no servidor, para
  a página já chegar com as seções fechadas; vai à grade como `minimizadasIniciais`. O
  motivo está em [`decisoes.md`](../decisoes.md#as-seções-minimizadas-ficam-num-cookie-e-não-no-localstorage)
  e a grade explica o resto ([`componentes.md`](componentes.md#despesasgrade-lancamentostsx)).
- **Busca.** O termo vem aparado: só espaços é o mesmo que nenhum termo, e o Despesas continua
  sendo o mês. Com termo, a página mostra os resultados de **todos os meses** no lugar do mês,
  sem recorrentes, sem chips e sem grade, e por isso não carrega as linhas da grade, as
  recorrentes pendentes, as travadas nem os terceiros (o painel não abre). A faixa de
  competência fica, porque é o caminho de volta ao mês e a competência de origem que o clique
  no resultado usa. As parcelas do mês ficam carregadas, porque alimentam a faixa de totais.
  O filtro de conta não entra na busca: um filtro esquecido faria um "não achei" mentir. O
  desenho está em [`decisoes.md`](../decisoes.md#a-busca-em-memória-no-despesas-e-sem-categoria-no-texto).
- **Recorrentes pendentes.** É só leitura: a página descobre o que falta lançar, quem lança é o
  clique na faixa, e nada é gerado durante a renderização. A faixa mostra o mês inteiro, mesmo
  com filtro de conta, porque o que é fixo no mês não deixa de faltar por a pessoa estar
  olhando um cartão só.
- **Travadas.** `carregarTravadasAoRedor` entrega ao painel as faturas travadas perto da tela,
  para ele desabilitar os meses travados do campo Fatura e o alcance que esbarraria numa trava.
- **Terceiros.** Vão ao painel todos, arquivados incluídos: as sugestões são só dos ativos (o
  painel filtra), e o aviso de nome novo ou arquivado precisa dos arquivados também.
- **Contas: todas, e duas listas.** A consulta não filtra por `ativa`. `ativa` quer dizer
  "não ofereça esta conta para lançamento novo", e nunca "esconda o histórico". Se a consulta
  filtrasse, uma conta desativada que ainda tem parcela no mês ficaria de fora do conjunto que
  alimenta `calcularResumo`, que lança "Conta desconhecida no resumo", e o mês inteiro pararia
  de abrir (armadilha 12 de
  [`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam)). Da mesma consulta saem
  duas listas, com os ids das parcelas já carregadas e nenhuma consulta a mais:
  `contasDoMes` (as ativas mais as que têm parcela no mês), que descreve o mês (colunas, chips,
  nomes, totais da faixa), e `contasAtivas`, só as ativas, que são as únicas que chegam ao
  select do painel. Com uma lista só, ou o mês volta a não abrir, ou o painel passa a oferecer
  uma conta aposentada para lançamento novo.
- **Categorias: todas, arquivadas incluídas.** Mesmo princípio: `arquivada` quer dizer "não
  ofereça para lançamento novo". Dois consumidores precisam da arquivada: a bolinha de cor de
  cada linha da grade (`secao-pessoa.tsx`, que procura a categoria por id e ficaria sem cor) e
  o select do painel no modo editar (`categoriasOferecidas`, em
  [`painel-lancamento.tsx`](componentes.md#despesaspainel-lancamentotsx), que sem ela
  recategorizaria o lançamento em silêncio ao salvar). Quem recusa a categoria arquivada para
  lançamento novo é o painel, no modo criar.
- **Totais da faixa.** O de cada pessoa é `totalComReembolso[...][COLUNA_TOTAL]`, o mesmo
  número do cartão do Resumo: o que ela paga no mês, com o que vai receber de terceiros. Com o
  "cabe a", a pessoa teria um número aqui e outro lá, no mesmo mês. As faturas saem das contas
  **do mês**, não das ativas: a fatura de um cartão aposentado que ainda recebe parcela é
  dinheiro de verdade deste mês, e o total da faixa tem que bater com a coluna que o Resumo
  mostra para ele. O cartão some sozinho no mês em que não tiver movimento.
- **`hoje`.** `dataDeHoje()` vai à grade como a data inicial da *Data da compra*.

## (app)/resumo/page.tsx

O Resumo do mês, em `/resumo`. Recebe `competencia` (padrão `competenciaAtual()`). Carrega
membros ativos, todas as contas, as parcelas e os reembolsos do mês, e monta
[`CartoesResumo`](componentes.md#resumocartoes-resumotsx),
[`MatrizResumo`](componentes.md#resumomatriz-resumotsx),
[`SecaoAReceber`](componentes.md#resumosecao-a-recebertsx) e uma
[`ConferenciaFatura`](componentes.md#resumoconferencia-faturatsx) por cartão.

- **Uma lista de contas só.** Esta tela não oferece nada para lançar, então existe a lista do
  mês: as ativas mais as que têm parcela nele. `ativa` decide o que se pode gastar daqui para
  a frente, e nada aqui gasta, tudo descreve o que já aconteceu. A consulta de contas não
  filtra por `ativa`, pelo mesmo motivo do Despesas: conta desativada com parcela no mês tem
  que estar no conjunto de `calcularResumo`, ou o mês não abre. Efeito: uma conta aposentada
  vira coluna nos meses em que teve movimento e some nos que não teve.
- **Cartões: inclui o aposentado com parcela no mês.** Um parcelado não some junto com o
  cartão: a fatura continua chegando, e conferir contra o extrato é o que sobra a fazer com
  ela. Sem isso, a matriz mostraria a coluna e o Somado do cartão e a faixa de conferência não
  existiria para explicá-lo, a mesma página dizendo duas coisas.
- **Uma consulta, lida de dois jeitos.** `carregarFatura` de cada cartão serve aos cartões do
  topo, que só precisam do valor do extrato (`valoresReaisPorConta`), e à faixa de conferência,
  que também precisa do status.
- **Status.** Fatura sem linha na tabela ainda está `ABERTA`: não há registro porque ninguém
  conferiu, não porque o mês fechou.
- **Nomes das colunas.** `nomesDeConta` sai das contas do mês, o mesmo conjunto de
  `resumo.contas`: um nome que faltasse viraria um cuid cru no cabeçalho da coluna.

## (app)/graficos/page.tsx

Os gráficos, em `/graficos`. Recebe `competencia` (padrão `competenciaAtual()`). **Uma consulta
só** alimenta os três: as parcelas de todas as competências chegam cruas
(`carregarParcelasParaGraficos`) e a agregação acontece em
[`domain/graficos.ts`](dominio.md#graficosts), que é função pura e tem teste. O gráfico por
categoria usa só as parcelas do mês; a evolução usa todas; a projeção usa todas, olhando para
depois do mês.

Os três falam de **gasto do casal**, e não do que passou no cartão: reembolso de terceiro fica
de fora, pela mesma regra do Resumo. Isso está escrito na explicação de cada gráfico (a
`Moldura`), porque um total que não bate com a fatura precisa dizer por quê. As peças estão em
[`componentes.md`](componentes.md#graficospecastsx), e a decisão dos três gráficos em
[`decisoes.md`](../decisoes.md#os-gráficos-três-e-por-que-não-os-quatro-da-spec).

## (app)/recorrentes/page.tsx

O cadastro das recorrentes, em `/recorrentes`. Tem destino próprio na barra, logo depois de
Despesas, porque é de lá que a pessoa vem, pela faixa de pendentes do mês. Monta a
[`ListaRecorrentes`](componentes.md#recorrenteslista-recorrentestsx) com `competenciaPadrao`
igual a `competenciaAtual()`. O desenho está em
[`decisoes.md`](../decisoes.md#recorrente-vira-lançamento-por-clique-não-por-abrir-o-mês).

- **Sem `searchParams`**, como Configurações: o cadastro não pertence a um mês. A barra lateral
  carrega `?competencia=` ao trocar de tela, e a página ignora o parâmetro
  ([`barra-lateral.tsx`](componentes.md#cascobarra-lateraltsx) explica por que a barra o leva).
- **`export const dynamic = 'force-dynamic'`.** Nada aqui é API dinâmica, e sem a linha o Next
  prerenderizaria a rota no `next build`, lendo o banco de **produção** na hora de compilar e
  servindo a lista congelada naquele instante.
- **Opções do formulário.** São as mesmas que o painel de lançamento oferece para lançamento
  novo: conta ativa, categoria não arquivada, pessoa ativa. Em ordem, para a pessoa reencontrar
  o que viu no painel: conta pela `ordem`, categoria por nome, pessoa por `criadoEm`.

## (app)/configuracoes/page.tsx

O cadastro, em `/configuracoes`: categorias, terceiros, contas e pessoas, nas quatro listas de
[`componentes.md`](componentes.md#configuracoescampos-nome-e-cortsx) (`ListaCategorias`,
`ListaTerceiros`, `ListaContas` e `ListaMembros`). Recorrentes saiu daqui para destino próprio.

- **Sem `searchParams`:** configuração não pertence a um mês. A barra lateral carrega
  `?competencia=` ao trocar de tela, e a página ignora o parâmetro, como explica a seção
  [`casco/barra-lateral.tsx`](componentes.md#cascobarra-lateraltsx).
- **`export const dynamic = 'force-dynamic'`.** Pelo mesmo motivo de Recorrentes: sem a linha, o
  `next build` prerenderizaria a rota e leria o banco de produção na compilação
  ([`arquitetura.md`](../arquitetura.md#camada-4--srcapp)). `/despesas`, `/resumo` e
  `/graficos` já são dinâmicas porque dependem de `searchParams`.
- **Sem `where` em nenhuma das quatro leituras.** É a única tela que mostra categoria
  arquivada, conta inativa, pessoa inativa e terceiro arquivado, e a única de onde se volta
  atrás. `/despesas` e `/resumo` continuam filtrando as listas que oferecem.
- **Ordem.** A mesma das outras telas, para a pessoa reencontrar o que viu lá: categoria por
  nome, conta pela `ordem` (a das colunas da matriz do Resumo, que não se edita), pessoa por
  `criadoEm`. Os terceiros são ordenados em JavaScript, como o painel e o Resumo, e não pelo
  banco, porque a collation do banco põe "fulana" depois de "Ze".

## (app)/lixeira/page.tsx

A lixeira, em `/lixeira`. **A única tela do sistema que não é de um mês**: o que se procura
aqui é "o que eu acabei de excluir", não "o que foi excluído em setembro". Por isso não há
`FaixaCompetencia`. Carrega `carregarLixeira` (uma leitura por lançamento, e não por parcela) e
monta a [`ListaLixeira`](componentes.md#lixeiralista-lixeiratsx).

A barra lateral ainda manda `?competencia=` no link, e a página o ignora, como Configurações:
é esse parâmetro ignorado que preserva o mês ao voltar para Despesas. O porquê de ser leitura
por lançamento, e o que a restauração verifica de novo, está na armadilha 21 de
[`arquitetura.md`](../arquitetura.md#armadilhas-que-já-morderam).
