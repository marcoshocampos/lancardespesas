# Roteiro de verificação visual

A camada visual não tem teste automatizado: nenhum agente consegue passar do login com Google,
então tudo daqui pra frente depende de olho humano. Este é o roteiro — escrito para ser seguido
sem memória da conversa que construiu as telas.

É a Tarefa 2 da [Etapa 07](plans/redesenho-visual/07-acabamento.md), a única que continua aberta.

## Antes de começar

```bash
npm run dev
```

**Não rode `scripts/dados-ficticios.ts criar`.** O plano original mandava, porque foi escrito
quando o banco estava vazio. Hoje o banco tem a importação real de agosto, e os lançamentos
fictícios caem nas mesmas competências — julho, agosto e setembro. Você olharia para uma tela
misturando invenção com finança de verdade e não saberia qual número cobrar. O script só detecta
a própria bagunça anterior, não a presença de dado real, então ele não vai te impedir.

Se em algum momento precisar dos fictícios, aponte o `DATABASE_URL` para um banco vazio primeiro.

## Passo 1 — Casco

Abra `http://localhost:3000`. Deve cair em `/despesas` sozinho.

- [ ] A barra lateral mostra **Despesas**, **Resumo** e **Configurações** clicáveis, e
      **Gráficos** e **Lixeira** apagados. Tente alcançar os dois apagados com `Tab`: eles têm
      que ser pulados, não focados.
- [ ] Troque de tela pela barra. **O mês tem que ir junto** — se você estava em julho no
      Despesas, cai em julho no Resumo.
- [ ] Filtre por uma conta no Despesas e troque de mês pelas setas. **O filtro tem que
      sobreviver** à troca.
- [ ] **Sair** encerra a sessão e leva para `/entrar`. Depois disso, digitar `/despesas` na
      barra do navegador não pode abrir a tela.
- [ ] Estreite a janela para ~1100px: a barra vira só ícones e a página **não** ganha rolagem
      horizontal.

## Passo 2 — Despesas

- [ ] Os totais da faixa do topo batem com os do Resumo do mesmo mês. Abra as duas telas lado a
      lado se ajudar.
- [ ] Com um filtro de conta ligado, a faixa continua somando **o mês inteiro** e diz isso em
      algum lugar — ela não passa a somar só o filtrado sem avisar.
- [ ] Some os subtotais de cada seção de pessoa: tem que dar o total do rodapé.
- [ ] Um lançamento à vista **não** mostra `—` na coluna de parcela.
- [ ] Data repetida na linha seguinte aparece esmaecida, não repetida em cheio.
- [ ] `Tab` alcança os botões de editar e excluir de cada linha.
- [ ] Filtre por uma conta que não teve movimento no mês: o estado vazio tem que falar **do
      filtro**, não dizer que o mês está vazio.

## Passo 3 — Painel de lançamento

- [ ] Lance uma compra com data **depois do dia de fechamento** do cartão, deixando a Fatura
      no mês da tela. O aviso abaixo do campo tem que dizer *"Pela data, cairia em …"*, o mês
      seguinte, e o envio **não** pode ser impedido: a linha aparece no mês da Fatura.
- [ ] Abra uma parcela do meio de um lançamento parcelado e salve **sem mudar nada** em cada
      alcance: **Só esta**, **Esta e as seguintes** e **Todas**. O valor não pode encolher, e a
      compra **não pode se dividir**: buscada, ela continua sendo um resultado só, sem
      *"parcelas … a … de …"*. (O valor já quebrou assim uma vez: o valor da parcela era gravado
      como se fosse o total, e cada salvamento o dividia de novo pelo número de parcelas. A
      divisão também: salvar sem mudar deixava três lançamentos em *só esta*, e dividir não tem
      volta.)
- [ ] Abrir um parcelado para editar mostra o **alcance** no topo, e não uma confirmação
      antes de enviar. O passo 13 percorre cada alcance.
- [ ] Abra a mesma tela em duas abas, edite o mesmo lançamento nas duas e salve nas duas. A
      segunda tem que **recusar**, mostrar o que ficou gravado, e **não apagar o que você
      digitou**.
- [ ] `Esc` fecha o painel.

## Passo 4 — Resumo

- [ ] Os cartões do topo e a matriz nunca divergem entre si.
- [ ] As duas linhas de metade continuam separadas, uma por pessoa.
- [ ] Zero aparece como `—`, não como `R$ 0,00`.
- [ ] Digite no campo de extrato um valor diferente do somado: o selo da conferência tem que
      mudar de forma, não só de cor.
- [ ] **Sem extrato registrado, "Fechar o mês" está desabilitado** e o `title` explica por quê.
- [ ] Digite o valor que bate com o `Somado`: o texto de estado passa a *Fatura conferida*.
      Troque para um valor que não bate: volta a *Fatura aberta*.
- [ ] **Fechar o mês** pede confirmação, e a confirmação diz o que vai acontecer. Depois de
      fechar: o campo do extrato e o botão Conferir ficam desabilitados, e o botão vira
      *Reabrir*.
- [ ] Com a fatura fechada, vá ao Despesas e abra uma linha desse mês. O topo do painel tem que
      mostrar *"A parcela N cai em … de …, e a fatura do … desse mês está travada. Destrave-a no
      Resumo de … para mudá-la."*, com o mês e o cartão certos, e o Salvar desabilitado. **Existe
      onde destravar**, que era a mensagem apontando para o nada. O passo 13 cobre lançar.
- [ ] **Reabrir** pede confirmação. Depois: se o extrato batia, o estado volta a *Fatura
      conferida* — e não a *aberta*. Lançar volta a funcionar.
- [ ] **Num mês sem reembolso, a seção "A receber de terceiros" não existe.** Em mês com, ela
      aparece abaixo da matriz, e a soma dela bate com a linha *A receber* da matriz.
- [ ] Ligue **Recebido** num item: o valor fica riscado, o item **continua na lista**, e o
      cabeçalho passa a mostrar quanto sobrou em aberto. **Nenhum total da matriz se move** —
      recebido ou não, o valor está fora do gasto de vocês e dentro do Somado.
- [ ] Desligue de novo: volta ao estado anterior. Abra a mesma tela em duas abas e marque nas
      duas — a segunda tem que recusar, avisando que alguém mexeu.
- [ ] Num reembolso **parcelado**, ligue **Recebido** num mês e avance para o seguinte: lá a
      parcela continua **em aberto**. Volte: o primeiro mês continua recebido. Desligar um não
      desliga o outro.
- [ ] **Sem reembolso no mês, não existe linha "A receber"** — e o `Somado` fecha com a soma
      dos dois `Cabe a`.
- [ ] Marque um lançamento como reembolso de terceiro e volte ao Resumo. Agora: duas linhas
      **A receber** aparecem entre os `Cabe a` e o `Somado`; o `Somado` **não muda** (continua
      sendo a fatura); o `Cabe a` da pessoa cai exatamente o valor do reembolso; e
      `Cabe a` + `A receber` dos dois volta a dar o `Somado`. Desmarque depois.

      Este é o único passo que verifica a linha nova. O cálculo está testado, a renderização
      **não** — nenhum agente consegue passar do login para olhar.

## Passo 5 — Configurações

- [ ] Tente criar uma categoria com nome que já existe: a mensagem aparece **no campo**, não
      numa faixa genérica.
- [ ] Arquive uma categoria: ela some do painel de lançamento e **continua** nos lançamentos
      antigos que já a usavam.
- [ ] Troque duas vezes quem absorve a sobra de centavos. Depois, exatamente **um** membro pode
      estar marcado.

## Passo 6 — Paridade

Esta é a que decide se o cálculo está certo.

Abra `/resumo` na competência da planilha que você importou e compare com a planilha original:

- [ ] O **Somado da coluna do cartão** é igual à linha `FATURA:` da planilha.
- [ ] O total geral de cada pessoa bate com a linha dela na planilha.
- [ ] O que era conta externa na planilha aparece fora da coluna do cartão.

**Se divergir, pare.** Não é ajuste de tela — é o cálculo, e mexer na aparência em cima de um
número errado só esconde o problema.

> Os valores esperados não estão escritos aqui de propósito: são a finança real do casal e o
> repositório não recebe dado financeiro. A planilha é a referência.

## Passo 7 — Quando terminar

Marque a Tarefa 2 na [Etapa 07](plans/redesenho-visual/07-acabamento.md) e atualize o
[`estado.md`](estado.md), que hoje registra esta conferência como a dívida que segura o
fechamento da fase.

## Passo 8 — Lixeira

- [ ] Com nada excluído, a tela diz que está vazia e explica que exclusão vem parar ali — não
      mostra só "vazio".
- [ ] Exclua um lançamento **parcelado** no Despesas. Ele aparece na Lixeira como **uma** linha,
      com `12x` e a faixa de meses em que as parcelas caem — não doze linhas.
- [ ] **Restaure.** Ele volta à grade do mês com as mesmas parcelas, nos mesmos meses e valores.
- [ ] Exclua outro, **feche o mês** de alguma parcela dele no Resumo, e tente restaurar: tem que
      recusar dizendo que a fatura foi fechada depois da exclusão.
- [ ] Indo de Despesas para a Lixeira e voltando, **o mês não se perde** — a Lixeira não tem
      faixa de competência, mas preserva a da tela anterior.

## Passo 9 — Tema

O botão fica no rodapé da barra lateral, acima do seu nome, e cicla **sistema → claro →
escuro**.

- [ ] Com o botão em **sistema** (ícone de monitor), troque o tema do seu sistema operacional:
      a tela acompanha.
- [ ] Ponha o sistema no **escuro** e force **claro** pelo botão. A tela fica clara e
      **continua clara ao recarregar** — é a direção que costuma falhar.
- [ ] Force **escuro** e recarregue: **nenhum lampejo branco** antes da página aparecer.
- [ ] Volte para **sistema**: o ícone vira monitor e a tela volta a obedecer o aparelho.
- [ ] No escuro, abra o painel de lançamento e clique no campo de **data**: o calendário do
      navegador tem que abrir escuro também, não branco.
- [ ] No escuro, confira os selos de conferência e as mensagens de erro — verde, vermelho e
      laranja precisam continuar legíveis.
- [ ] As bolinhas de categoria e as faixas de membro **não mudam** com o tema, por decisão. Se
      alguma ficar ilegível no escuro, dá para reajustar em Configurações.

## Passo 10 — Criar conta

- [ ] Em Configurações, o botão **Nova conta** abre o formulário **no lugar do botão** — não
      sobra um botão vivo ao lado do formulário.
- [ ] Com tipo **Cartão**, os campos *Fecha dia* e *Vence dia* aparecem. Troque para
      **Externa**: os dois somem.
- [ ] Crie uma conta **externa**. Ela aparece na lista, e **editando-a o tipo não é oferecido** —
      é escolha de criação, permanente.
- [ ] Crie um **cartão** e confira no Resumo: a coluna nova aparece **no fim**, depois das que
      já existiam.
- [ ] Tente criar um cartão deixando *Fecha dia* vazio: o navegador barra antes de enviar. Se
      passar, o servidor recusa dizendo qual dia falta.
- [ ] A conta criada já nasce **ativa** e aparece nas opções de lançamento novo.

## Passo 11 — Recorrentes

- [ ] Na barra lateral, **Recorrentes** aparece logo abaixo de Despesas, e Configurações não tem
      mais a seção. Trocar de tela por ali **mantém o mês**: de Recorrentes de volta a
      Despesas, cai no mês em que você estava.
- [ ] Em Recorrentes, **Nova recorrente** abre o formulário. Crie uma de cartão com dia de
      cobrança **depois** do fechamento (no C6, que fecha dia 4, use dia 15).
- [ ] Vá ao Despesas no mês corrente: aparece a faixa *"1 recorrente para lançar neste mês"*,
      com nome e valor. **Nada foi lançado ainda.**
- [ ] Clique **Lançar**: a faixa some e a recorrente aparece na grade, com data do **mês
      anterior** — dia 15 do mês passado, como no extrato.
- [ ] Recarregue a página: a faixa **não volta**.
- [ ] Edite esse lançamento (mude o valor) e salve: ele **continua no mesmo mês**.
- [ ] Exclua o lançamento: a faixa **não volta** para este mês — excluir é pular o mês. Vá ao
      mês seguinte: lá ela aparece normalmente.
- [ ] Desative a recorrente em Recorrentes: ela some da faixa dos meses seguintes.

## Passo 12 — Busca

- [ ] No Despesas, a barra de busca aparece abaixo do título, e o campo **não** pega o foco
      sozinho ao abrir a tela.
- [ ] Busque uma palavra **sem acento** de uma descrição que tem acento (`farmacia`): acha.
      O cabeçalho diz *em todos os meses*, e recorrentes, chips e grade sumiram.
- [ ] Busque um valor do extrato, com vírgula (`89,90`): acha o lançamento, e num parcelado a
      linha mostra o total, `em Nx` e a faixa de meses.
- [ ] Busque `89.90`, com ponto: **não** acha pelo valor.
- [ ] Clique num resultado: abre o mês dele, com a linha **realçada e rolada até a vista**, e a
      barra de busca **vazia**. O voltar do navegador devolve os resultados.
- [ ] Estando num mês em que um parcelado tem parcela, busque-o e clique: abre **esse** mês, e
      não o da primeira parcela.
- [ ] Com um filtro de conta ligado, busque algo de **outra** conta: acha. **Limpar busca**
      volta ao mês com o filtro.
- [ ] Exclua um lançamento e busque por ele: não aparece.
- [ ] Busque algo que não existe: a mensagem diz que não achou e que a lixeira fica de fora.
- [ ] Com uma busca aberta, troque de mês pelas setas: a busca termina e o mês aparece.

## Passo 13 — Trava por parcela

Prepare com a fatura de **novembro travada** e a de dezembro aberta, e um parcelado do cartão
que tenha parcela em novembro e em dezembro, ao menos duas parcelas depois de dezembro.

- [ ] Abra dezembro e edite a **parcela de dezembro** desse parcelado. O alcance aparece no
      topo. **Todas** vem desabilitado, com a frase da trava escrita abaixo
      (*"A parcela … cai em novembro de …, e a fatura do … desse mês está travada. Destrave-a no
      Resumo de novembro para mudá-la."*). **Só esta** vem escolhido e salva.
- [ ] Em **Só esta**, só o campo de valor está habilitado; descrição, categoria, pessoa, cartão e
      Fatura estão desabilitados. Mude o valor e salve: só dezembro muda, novembro e as parcelas
      seguintes continuam como estavam.
- [ ] Em **Esta e as seguintes**, mude a **descrição** e salve. Dezembro e as seguintes mostram a
      descrição nova; **novembro continua com a antiga**. Na grade do mês cada um continua sendo
      uma linha só.
- [ ] Lance uma compra nova em dezembro: a **Fatura** começa em dezembro, e novembro aparece
      desabilitado, marcado *travada*. Troque para uma conta externa: nada fica desabilitado.
      Volte ao cartão.
- [ ] Com Fatura em dezembro, ponha a data da compra em **3/11**: aparece o aviso da data
      (*"Pela data, cairia em novembro de …"*), o envio não é impedido, e a compra é salva em
      **dezembro**.
- [ ] Lance um parcelado em 6x com **Começa na parcela 3 de 6**: a linha nova mostra **3/6** em
      dezembro, e as parcelas 4 a 6 caem nos três meses seguintes. As parcelas 1 e 2 não
      existem.
- [ ] Exclua **Esta e as seguintes** de uma parcela de dezembro: a caixa diz o que sai
      (*"Excluir "…" remove as parcelas … a …, de dezembro de … a …. Essa ação não pode ser
      desfeita por aqui."*). Depois, a compra some de dezembro em diante, as
      parcelas de novembro ficam, e a **lixeira** mostra o pedaço excluído como *"parcelas 3 a 6
      de 6"*. Restaure: ele volta, nos mesmos meses.
- [ ] Abra uma **linha de novembro**, o mês travado: aviso no topo com a frase da trava, e o
      Salvar desabilitado.
- [ ] Destrave novembro no Resumo e abra a mesma linha: o aviso some e **Todas** passa a ficar
      habilitado.
- [ ] Nessa mesma linha, em **Todas**, o campo **Parcelas** fica desabilitado no total da compra,
      com *"O total fica em …: as parcelas depois da … estão em outro lançamento."* abaixo dele —
      dezembro em diante virou outro lançamento no passo da descrição. Salve mudando só a
      descrição: novembro muda, e dezembro em diante continua uma linha só em cada mês.

## Passo 14 — Melhorias da tela

Feito na branch `melhorias-da-tela`, antes do merge. O `npm run dev` roda contra o banco de **produção**: use só o lançamento de teste deste passo,
nunca uma linha real.

- [ ] O cabeçalho da coluna de data da grade e o rótulo do campo no painel dizem **Data da
      compra**.
- [ ] **Novo lançamento** abre com a data de **hoje**. Editar um lançamento abre com a data
      gravada.
- [ ] No campo *Valor* do painel, digite `5` `0` `0` `0`: mostra `50,00`. Backspace: `5,00`.
      Digite `-`: `-5,00`, e um segundo `-` volta a `5,00`.
- [ ] Cole `R$ 65`: o campo mostra `65,00`. Cole `1.234`: o campo **não muda**.
- [ ] Salve um lançamento de teste **parcelado em 2x** (para o alcance *Todas* aparecer) e
      confira o valor na grade.
- [ ] Na **recorrente**, o campo *Valor por mês* se digita do mesmo jeito, e o `-` **não faz
      nada**.
- [ ] Na **conferência da fatura**, no Resumo, o valor do extrato se digita do mesmo jeito.
- [ ] Ligue o **Modo conferência**, na barra do Despesas, e marque a caixinha de uma parcela do
      lançamento de teste: a linha fica apagada, com a descrição e o valor riscados, e o
      **subtotal da seção não muda**.
- [ ] Recarregue a página: a marca **continua**.
- [ ] Edite a descrição dele em
      **Todas**: a marca **continua**.
- [ ] Desmarque a caixinha: a linha volta ao normal.
- [ ] Estorno: crie um lançamento de teste com `-` e valor `50`, ou abra um negativo seu: o
      campo mostra `-50,00`, e o Backspace **mantém o sinal** (`-5,00`).
- [ ] Exclua o lançamento de teste, **todas as parcelas**.

## Passo 15 — Total, seções e terceiro

Feito na branch `total-secoes-e-terceiro`, antes do merge. O `npm run dev` roda contra o banco de
**produção**: use só o lançamento de teste deste passo, nunca uma linha real.

- [ ] Crie um lançamento de teste de terceiro: ligue *terceiros* e preencha o nome. Na grade, a
      linha mostra **"descrição - Nome"**, com o selo *a receber*.
- [ ] No **Resumo** desse mês, o cartão da pessoa mostra a conta com **+ a receber**, e o número
      grande é o *Cabe a* mais o *A receber*.
- [ ] Na matriz, as linhas **Total de ‹pessoa›** aparecem abaixo das *A receber por*, e a soma
      delas bate com o **Somado** na coluna Total.
- [ ] A faixa do **Despesas** mostra o mesmo número do cartão.
- [ ] Num mês **sem reembolso**: o cartão fica sem *+ a receber*, e a matriz sem as linhas *A
      receber* e *Total de*.
- [ ] No Despesas, clique no cabeçalho de uma seção: as linhas somem e a seta gira; o cabeçalho
      continua com a contagem e o subtotal.
- [ ] Recarregue a página: a seção chega **fechada**, sem aparecer aberta antes. Troque de mês:
      continua fechada. Clique de novo: abre.
- [ ] Com a seção do lançamento de teste minimizada, busque pela descrição dele e clique no
      resultado: a seção aparece **aberta**, com a linha realçada. Troque de mês e volte: a seção
      volta **fechada**. Com o `?destaque=` ainda na URL, fechar e reabrir a seção rola a página
      de volta até a linha realçada: é esperado.
- [ ] Minimize uma seção, abra o **Resumo** pela barra lateral e aperte **Voltar**: a seção
      continua **fechada**. O mesmo depois de uma busca e Voltar.
- [ ] Com **Tab**, chegue ao cabeçalho de uma seção: **Enter** ou **Espaço** alterna.
- [ ] Role até o fim de um mês comprido: a barra lateral fica parada, e o botão de tema e o de
      sair continuam à vista no rodapé dela.
- [ ] Estreite a janela para uns 1100px: a barra fica só com ícones, e no rodapé o tema, a
      inicial e o sair aparecem um embaixo do outro, todos dentro da barra.
- [ ] Exclua o lançamento de teste, **todas as parcelas**.

## Passo 16 — Terceiros como cadastro

Feito **em produção (Vercel), logo depois do push**, como na spec (§7): a migration já está
aplicada e o código novo no ar. **A primeira parte só vale logo depois da migration**, enquanto a
lista de Terceiros ainda é a que ela montou: é a primeira coisa a olhar. Use só o lançamento e o
terceiro de teste deste passo, nunca uma linha real. (Se preferir conferir localmente antes, a
ordem é `migrate deploy`, Passo 16 local com `npm run dev`, e só então merge e push, sem ninguém
criar nem editar reembolso no app publicado nesse meio-tempo.)

- [ ] Em **Configurações → Terceiros**: a lista tem os nomes que já existiam nos reembolsos.
      Procure a mesma pessoa em duas grafias que a junção automática não pegou (apelido e nome
      completo): se houver, anote. Dá para arquivar uma, e os lançamentos dela continuam com o
      nome.
- [ ] No **Resumo** de um mês com reembolso: a seção *A receber de terceiros* aparece agrupada
      por terceiro, em ordem alfabética, cada grupo com o em aberto; a soma dos grupos bate com o
      cabeçalho da seção. Um reembolso antigo sem nome, se houver, fica no grupo *Sem terceiro*,
      por último.
- [ ] No **Despesas**, abra um reembolso existente: o campo *Quem vai devolver* mostra o nome.
      Digite o mesmo nome com outra caixa: nenhum aviso aparece.
- [ ] Crie um lançamento de teste de terceiro com o nome **Teste Terceiro**: as sugestões
      aparecem ao digitar; o aviso *Novo: será cadastrado ao salvar* aparece; salve. A linha
      mostra "descrição - Teste Terceiro", e o terceiro aparece em Configurações.
- [ ] Tente salvar um reembolso com o campo vazio: o painel recusa com *Diga quem vai devolver.*
- [ ] Em Configurações, renomeie *Teste Terceiro* para *Teste Terceiro 2*: a linha da grade e o
      grupo do Resumo mudam. Arquive-o: ele some das sugestões do painel; digite o nome dele num
      reembolso e veja o aviso *Arquivado: volta para a lista ao salvar*.
- [ ] Exclua o lançamento de teste, **todas as parcelas**, e deixe *Teste Terceiro 2* arquivado
      (não há como excluir terceiro).

## Passo 17 — Compra dividida

Feito **em produção (Vercel), logo depois do push**, com a primeira migration do bloco 3 já
aplicada. Use só os lançamentos e os terceiros de teste deste passo, nunca uma linha real.

- [ ] No **Despesas**, crie *Teste jantar*, R$ 300,00, à vista, no cartão. Clique em **Dividir a
      compra**: a primeira parte vem com o destino de agora e R$ 300,00. Mude-a para Conjunto,
      R$ 100,00; a segunda para Terceiro, *Teste Fulana*, R$ 100,00; **+ Parte**, Terceiro,
      *Teste Beltrana*, R$ 100,00. O totalizador acompanha cada tecla (*faltam*, *passou*) e
      fecha em R$ 300,00 de R$ 300,00. *Quem adiantou* aparece com a primeira parte de terceiro.
- [ ] Tente salvar com duas partes do mesmo terceiro, e com a soma errada: o painel recusa com a
      frase certa.
- [ ] Salve. Aparecem três linhas: uma no Conjunto e duas na seção de quem adiantou, com
      *Teste jantar - Teste Fulana* e *Teste jantar - Teste Beltrana*, cada uma com R$ 100,00 e
      a marca *parte de R$ 300,00*. O subtotal de cada seção sobe certo.
- [ ] O **Somado** da coluna do cartão no Resumo subiu R$ 300,00; o *A receber* de quem adiantou
      subiu R$ 200,00; o Conjunto, R$ 100,00.
- [ ] Na seção **A receber de terceiros**, *Teste Fulana* e *Teste Beltrana* aparecem cada uma no
      seu grupo, com *parte de R$ 300,00*. Marque *Recebido* na Fulana: a Beltrana continua em
      aberto.
- [ ] Clique numa das linhas: o painel abre a compra inteira, com as três partes. Remova as
      partes até sobrar a da Beltrana: o painel volta a *Alguém vai devolver*, com *Teste
      Beltrana* e quem adiantou no *De quem*. Feche **sem salvar**.
- [ ] Busque *beltrana*: a compra aparece uma vez, *a receber de Teste Fulana e Teste Beltrana*.
- [ ] Crie *Teste 70/30*, R$ 100,00, dividida em Nardy R$ 70,00 e Nick R$ 30,00: uma linha em
      cada seção, sem *Quem adiantou*.
- [ ] Crie *Teste parcelado*, R$ 100,00 em 3x no cartão, dividida entre duas partes de R$ 50,00
      (uma Conjunto, outra Terceiro *Teste Fulana*). Nos meses em que a divisão não é exata, a
      primeira parte fica com a sobra de centavos; no mês sem sobra, as partes são exatas. Em
      todos, a soma das duas partes é a parcela, sem diferença de centavo.
- [ ] Edite *Teste parcelado* numa parcela do meio, com **esta e as seguintes**, mudando as
      partes: os meses anteriores continuam com as partes antigas e os seguintes mostram as novas.
- [ ] Exclua os lançamentos de teste, **todas as parcelas**, e arquive *Teste Fulana* e
      *Teste Beltrana* em Configurações.

## Passo 18 — Recorrentes por pessoa e desmarcar por seção

Feito **em produção (Vercel), logo depois do push**. Nada aqui grava no banco: as Recorrentes só
são olhadas, e as marcas de conferido ficam no navegador.

- [ ] Em **Recorrentes**, a lista aparece em três seções — Nardy, Nick e Conjunto —, cada uma com
      a faixa de cor, o nome, *N ativas* e um valor. Some de cabeça as ativas de uma seção: bate
      com o valor do cabeçalho.
- [ ] Uma recorrente desativada aparece no fim da seção do dono, apagada, e não entra no número
      nem no valor do cabeçalho.
- [ ] Clique em **Editar** numa recorrente: o formulário abre no lugar dela, dentro da seção.
      Clique em **Cancelar** sem salvar.
- [ ] No **Despesas**, ligue o **Modo conferência** e, com **Todos**, marque três linhas do Nick:
      duas do C6 e uma da Externa. O cabeçalho do Nick mostra **Desmarcar (3)**, e o subtotal não
      sai do lugar.
- [ ] Clique no chip **C6**: o cabeçalho mostra **Desmarcar (2)**. Clique nele: as duas linhas
      do C6 ficam desmarcadas e o botão some. A seção **não** minimizou.
- [ ] Volte para **Todos**: a linha da Externa continua marcada, e o botão mostra
      **Desmarcar (1)**.
- [ ] Minimize a seção do Nick e clique em **Desmarcar (1)**: a seção continua minimizada.
      Abra-a: nenhuma linha marcada.
- [ ] Pelo teclado: Tab até o nome de uma seção e Enter minimiza e abre. Marque uma linha, Tab
      até o **Desmarcar** e Enter desmarca, sem minimizar, e o
      foco volta ao nome da seção.
- [ ] Clicar no subtotal de uma seção continua minimizando e abrindo.

## Passo 19 — Mensagem de cobrança

Feito **em produção (Vercel), logo depois do push**, num mês que
tenha reembolso de terceiro. Nada aqui grava no banco: só se olha e se copia.

- [ ] No **Resumo**, na seção *A receber de terceiros*, cada terceiro com algo em aberto mostra
      o botão **Copiar cobrança** ao lado do valor em aberto. O grupo *Sem terceiro*, se
      aparecer, não tem o botão.
- [ ] Clique em **Copiar cobrança** de um terceiro: aparece o aviso *Cobrança de ‹nome›
      copiada.*
- [ ] Cole numa conversa do WhatsApp consigo mesmo (sem enviar a ninguém). A mensagem começa com
      *Oi, ‹nome›! Tudo bem?*, lista cada item com a data da compra (`DD/MM`), e o total aparece
      em **negrito**. Termina com *Obrigado!*.
- [ ] Um item parcelado mostra *(parcela N/T)*; uma parte de compra dividida mostra *(sua parte
      de R$ X)*, com X igual ao *parte de R$ X* da lista.
- [ ] O total da mensagem é igual ao *em aberto* do cabeçalho do terceiro. Se o terceiro tiver
      algum item já marcado como *Recebido*, esse item não está na mensagem.
- [ ] Num terceiro com tudo recebido, se houver, o botão não aparece.

## Passo 20 — Pago em conta Externa e o menu ⋯

Feito **em produção (Vercel), logo depois do push**, que só acontece depois da migration aplicada
em produção. Os itens que marcam pago **gravam no banco**: desmarque no fim o que marcou só para
testar.

- [ ] No **Despesas**, passe o mouse numa linha qualquer: no lugar do lápis e da lixeira aparece
      um **⋯**. Clicar abre o menu com *Editar* e *Excluir*, este em vermelho e separado.
- [ ] *Editar* abre o painel de sempre; ao fechar, o foco volta ao ⋯ da mesma linha (Tab ou
      Enter mostram onde ele está). *Excluir* abre o diálogo de sempre; *Cancelar* não exclui.
- [ ] Com o filtro **Externa**, cada linha mostra o selo *a pagar* (contorno cinza) ou *pago*
      (verde). Nos meses anteriores a dezembro de 2026, todas as linhas Externas estão *pago*.
- [ ] Com o filtro **C6**, nenhuma linha tem selo, e o menu não tem o item de pago.
- [ ] Numa linha Externa *a pagar*, o menu tem *Marcar como pago*. Clicar muda o selo na hora para
      *pago*. Recarregue a página: continua *pago*. Abra o mesmo mês no navegador do outro: também.
- [ ] Na mesma linha, *Marcar como a pagar* volta o selo.
- [ ] Num parcelado Externo, marcar a parcela deste mês não marca a do mês seguinte.
- [ ] Edite a descrição de uma linha *pago*: depois de salvar, continua *pago*.
- [ ] A marca de conferido (a caixinha, com o **Modo conferência** ligado) continua funcionando à
      parte, e não muda o selo.
- [ ] Nenhum total, subtotal ou número do Resumo muda ao marcar ou desmarcar.

## Passo 21 — Modo conferência

Feito **em produção (Vercel), depois do push**. Nada aqui grava no banco: o modo e as marcas
ficam no navegador.

- [ ] Abra o **Despesas**: a grade não tem a coluna das caixinhas, e na barra, entre os filtros
      de conta e o *Novo lançamento*, há o botão **Modo conferência**.
- [ ] Clique nele: a coluna das caixinhas aparece, e o botão passa a dizer **Sair do modo
      conferência**, realçado na cor de acento.
- [ ] Marque duas linhas de uma seção: elas ficam apagadas e riscadas, e o cabeçalho da seção
      mostra *Desmarcar (2)*.
- [ ] Recarregue a página: o modo continua ligado, a coluna já aparece com a tabela (sem entrar
      depois e empurrar as outras), e as duas marcas continuam.
- [ ] Troque de mês pelas setas e troque o filtro de conta: o modo continua ligado.
- [ ] Clique em **Sair do modo conferência**: a coluna some, as duas linhas voltam ao normal,
      sem riscado, e o *Desmarcar (2)* some.
- [ ] Recarregue: o modo continua desligado. Ligue de novo: as duas marcas estão lá.
- [ ] Busque um lançamento e clique no resultado: a linha destacada tem a barra de acento na
      primeira célula, com o modo ligado e com o modo desligado.
- [ ] Num mês sem lançamento, o botão continua na barra.
- [ ] Nenhum total, subtotal ou número do Resumo muda ao ligar ou desligar o modo.
- [ ] No fim, desmarque as duas linhas de teste e saia do modo, se quiser a grade limpa.
