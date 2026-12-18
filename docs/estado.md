# Estado do projeto

Atualizado em 2026-12-18. Este arquivo responde "onde paramos" para quem chega agora —
inclusive uma sessão nova de agente, que não tem memória da conversa anterior.

## Onde estamos

**Em 2026-12-18 o modo conferência ficou pronto na branch `modo-conferencia`, sem merge e sem
push.** As caixinhas de conferido do Despesas ficam ocultas e só aparecem no modo conferência,
ligado e desligado por um botão na barra da grade e lembrado num cookie. Fora do modo a grade
fica limpa, sem riscado nem *Desmarcar*; as marcas continuam guardadas. Sem migration e sem
mudança no banco. O desenho está em
[`specs/2026-12-18-modo-conferencia-design.md`](specs/2026-12-18-modo-conferencia-design.md), e
a conferência na tela, que é do usuário, no Passo 21 de [`verificacao-visual.md`](verificacao-visual.md).
O próximo é o export do Despesas em PDF e Excel.

**Em 2026-12-16 o bloco C da segunda lista de melhorias — pago em lançamento de conta Externa —
entrou na `main` e foi publicado, com a migration `20261216120000_pago_da_parcela` aplicada em
produção antes do push.** Cada parcela de conta Externa ganhou a marca de pago, gravada no
banco, e o menu ⋯ tomou o lugar do lápis e da lixeira em todas as linhas do Despesas. O desenho
está em
[`specs/2026-12-16-pago-em-conta-externa-design.md`](specs/2026-12-16-pago-em-conta-externa-design.md).
A consulta de conferência do corte bateu em produção: até `2026-11` só parcelas pagas, de
`2026-12` em diante só a pagar, e nenhuma parcela de cartão marcada. A conferência na tela, que é
do usuário, é o Passo 20 de [`verificacao-visual.md`](verificacao-visual.md).

**Em 2026-12-16 o bloco B da segunda lista de melhorias — a mensagem de cobrança por terceiro —
entrou na `main` e foi publicado, junto com o bloco A, num push só e sem migration.** O plano era
esperar o bloco C para subir os três juntos; o usuário pediu o push de A e B antes. Cada
terceiro do *A receber* ganhou o botão *Copiar cobrança*, que copia uma mensagem pronta para o
WhatsApp. O desenho está em
[`specs/2026-12-16-mensagem-de-cobranca-design.md`](specs/2026-12-16-mensagem-de-cobranca-design.md),
e a conferência na tela, que é do usuário, no Passo 19 de [`verificacao-visual.md`](verificacao-visual.md).

**Em 2026-12-16 o bloco A da segunda lista de melhorias — recorrentes por pessoa e desmarcar por
seção — entrou na `main` e foi publicado junto com o bloco B, sem migration.** Os Passos 18 e 19
esperam a conferência do usuário na tela. A tela de
Recorrentes ganhou as seções do Despesas, com a contagem e o total das ativas no cabeçalho, e cada
seção do Despesas ganhou o botão *Desmarcar (N)*. O desenho está em
[`specs/2026-12-16-recorrentes-por-pessoa-e-desmarcar-design.md`](specs/2026-12-16-recorrentes-por-pessoa-e-desmarcar-design.md),
e a conferência na tela, que é do usuário, no Passo 18 de [`verificacao-visual.md`](verificacao-visual.md).

**Em 2026-12-13 o bloco 3 (compra dividida) entrou na `main` e foi publicado, e em 2026-12-15 o
usuário o conferiu na tela, no Passo 17 de [`verificacao-visual.md`](verificacao-visual.md).**
Uma compra pode ser dividida em partes, cada uma com o seu destino (Nardy, Nick, Conjunto ou um
terceiro) e o seu valor; a grade mostra uma linha por parte, o Resumo e os gráficos contam cada
parte no seu lugar, e o *A receber* marca o devolvido por parte. A migration
`20261213120000_partes_da_compra` só acrescenta duas tabelas e foi aplicada em produção em
2026-12-13, **antes** do push. **Em 2026-12-15 a segunda, `20261213130000_tira_devedor_nome`,
apagou a coluna `devedorNome` e as funções `ligar_terceiros()` e `chave_terceiro`.** Antes dela,
uma contagem só de leitura em produção mostrou que todo texto em `devedorNome` estava em
lançamento já ligado a terceiro: nada se perdeu. **Desde então não há volta pela Vercel para
antes do bloco 3** (ver *`devedorNome` sai em dois tempos* em [`decisoes.md`](decisoes.md)). O desenho está em
[`specs/2026-12-13-compra-dividida-design.md`](specs/2026-12-13-compra-dividida-design.md), e o
plano em [`plans/compra-dividida.md`](plans/compra-dividida.md).

**Em 2026-12-11 o código perdeu quase todos os comentários, e o porquê foi para
[`api/`](api/README.md)**. Ficaram só os avisos que evitam bug,
em até duas linhas. O contrato de cada export mora agora em `docs/api/`, um arquivo por camada,
e `scripts/docs-api.test.ts` cobra a entrada de todo export de `src/domain/` e `src/server/`.
Nenhuma linha de código mudou: um verificador comparou o código sem comentários antes e depois,
camada por camada, e saiu da branch no último commit. O desenho está em
[`specs/2026-12-11-comentarios-e-docs-api-design.md`](specs/2026-12-11-comentarios-e-docs-api-design.md).

**Em 2026-12-10 o bloco 2 (terceiros como cadastro e o A receber agrupado) entrou na `main` e
foi publicado, com migration, e em 2026-12-11 o usuário o conferiu na tela.** Quem vai
devolver um reembolso deixa de ser texto livre: vira o cadastro `Terceiro`, em Configurações, e o
lançamento aponta para um; a seção *A receber de terceiros* do Resumo passa a agrupar por
terceiro, com o em aberto de cada um. A migration `20261210120000_terceiros` só soma (tabela,
coluna e duas funções SQL, e liga os nomes de hoje), e foi para produção com `prisma migrate
deploy` **antes** do push, **com a palavra do usuário** (armadilha 23 de
[`arquitetura.md`](arquitetura.md)). `devedorNome` continua gravado até o bloco 3. **Numa volta
pela Vercel, mantenha curta a janela do código velho no ar, e não crie nem edite reembolso nela:**
o código velho, no ar depois da migration ou numa volta pela Vercel, que edite um reembolso já
ligado a um terceiro deixa a linha com a ligação antiga, e o que cria ou divide um reembolso o
deixa sem ligação (aparece em *Sem terceiro*; um `SELECT ligar_terceiros()` opcional em produção
depois do push, com a palavra do usuário, religa esses: é idempotente e só toca o que está sem
terceiro). Já a ligação antiga não se conserta, porque a chamada de `ligar_terceiros()` do
bloco 3 só liga o que está sem terceiro, então não repara isso (ver *`devedorNome` continua
gravado até o bloco 3* em [`decisoes.md`](decisoes.md)). O desenho está em
[`specs/2026-12-09-terceiros-como-cadastro-design.md`](specs/2026-12-09-terceiros-como-cadastro-design.md),
e o roteiro da conferência no Passo 16 de
[`verificacao-visual.md`](verificacao-visual.md). O bloco 3 veio
em seguida.

**Em 2026-12-09 o bloco 1 (total por pessoa, seções minimizáveis e terceiro na linha) entrou
na `main` e foi publicado, sem migration**, depois de conferido na tela pelo usuário. O cartão do Resumo e a faixa do Despesas
passam a mostrar o que a pessoa paga no mês, com o a receber; cada seção do Despesas ganha uma
seta que a minimiza, lembrada por cookie; e a linha de terceiro mostra o nome depois da descrição.
Na conferência entrou um ajuste do casco: a barra lateral fica presa na tela, com o tema e o sair
sempre à vista, e o rodapé dela não vaza mais da barra estreita abaixo de 1180px.
O desenho está em
[`specs/2026-12-09-total-secoes-e-terceiro-design.md`](specs/2026-12-09-total-secoes-e-terceiro-design.md),
e o roteiro da conferência no Passo 15 de
[`verificacao-visual.md`](verificacao-visual.md). A ordem dos quatro blocos está na seção 1 da spec.

**Em 2026-12-09 as melhorias da tela entraram na `main` e foram publicadas, sem migration.**
Falta o usuário conferi-las na tela. São quatro ajustes só da camada de tela: a coluna e o campo de data
passam a se chamar *Data da compra*; lançar começa com a data de hoje (São Paulo); o campo de
valor ganha a vírgula de app de banco, nos três lugares onde se digita dinheiro; e a grade ganha
uma caixinha de conferido, guardada no navegador. O banco de produção não foi tocado. O desenho
está em [`specs/2026-12-06-melhorias-da-tela-design.md`](specs/2026-12-06-melhorias-da-tela-design.md),
e a conferência na tela, que é do usuário, no passo *Melhorias da tela* de
[`verificacao-visual.md`](verificacao-visual.md). Dividir um lançamento entre vários terceiros ficou
de fora de propósito (muda o modelo e encosta no reembolso e nos totais do Resumo): é o bloco 3 da
ordem que está na seção 1 da spec `2026-12-09`, depois do bloco 2, terceiros como cadastro.

**Em 2026-11-20 a trava por parcela entrou na `main` e foi publicada.** A migration
`20261119120000_faixa_de_parcelas` (`Lancamento.parcelaInicial`, padrão 1, e `parcelaFinal`,
nulo) foi aplicada em produção antes do push, como manda a armadilha 23 de
[`arquitetura.md`](arquitetura.md). Os lançamentos que já existiam ficaram com a faixa inteira,
da parcela 1 até o total. A seção *Trava por parcela* diz o que mudou.

**Não use o *instant rollback* da Vercel para voltar a um deploy anterior a esse merge.**
Assim que existir em produção um lançamento dividido, o código antigo não lê a faixa: o
`editarLancamento` de antes regera a compra inteira dentro do pedaço e duplica as parcelas dos
irmãos, sem índice que reclame. Voltar atrás é um commit novo por cima. Se o rollback já tiver
acontecido, ninguém edita parcelado até o código novo voltar ao ar. Ver as armadilhas 23 e 25
de [`arquitetura.md`](arquitetura.md).

### Trava por parcela

**O defeito.** Em 19/11, com dezembro aberto, lançar e editar respondiam *"Esse mês já está
fechado"*. Dezembro não estava fechado: as faturas travadas eram as do C6 de setembro e de
novembro. **A causa:** editar regerava todas as parcelas do lançamento, e a barreira recusava se
**qualquer** uma caísse em fatura travada. Dezesseis dos vinte lançamentos com parcela em
dezembro eram parcelados do C6 que também passavam por novembro ou setembro — travar um mês
congelava todo parcelado que o atravessasse, por até um ano. Lançar sofria do mesmo jeito: a
data da compra mandava para novembro, travado, mesmo quando a compra só aparecera na fatura de
dezembro.

**O que passou a existir:**

- **A regra nova:** a trava congela as parcelas do mês travado, e só elas. A barreira
  (`travaEntre`) recebe só as parcelas que a operação toca
- **Campo Fatura** no painel, começando no mês da tela, com 12 meses para cada lado e os meses
  travados da conta desabilitados; a data só gera aviso
- **Começa na parcela X de N**, para lançar compra antiga que só agora apareceu
- **Alcance em editar e em excluir:** *só esta*, *esta e as seguintes*, *todas*. Dividir o
  lançamento em pedaços com `parcelaInicial` e `parcelaFinal`; a busca e a lixeira mostram
  *"parcelas 4 a 12 de 12"*
- **A frase da trava** nomeia parcela, mês e conta, e diz onde destravar. Linha de mês travado
  abre com a frase no topo e o Salvar desabilitado; o Salvar também fica desabilitado quando
  nenhum alcance pode ser escolhido (um lançamento `TOTAL` com parcela travada, por exemplo)
- **Só o pedaço que chega à última parcela muda o total.** Nos outros o campo Parcelas fica
  fixo, com a razão abaixo, e o servidor recusa com `TOTAL_INVALIDO`. Sem isso, baixar e subir
  o total de um pedaço de antes duplicava as parcelas do vizinho — achado da revisão final
- **Salvar sem mudar nada não divide** a compra, nem gasta a versão — também da revisão final:
  abrir uma parcela do meio e clicar Salvar deixava três lançamentos

**A conferência dessa tela é do usuário**, pelo passo *Trava por parcela* de
[`verificacao-visual.md`](verificacao-visual.md). Regras em
[`regras-de-negocio.md`](regras-de-negocio.md), escolhas em [`decisoes.md`](decisoes.md) e o
desenho em [`specs/2026-11-19-trava-por-parcela-design.md`](specs/2026-11-19-trava-por-parcela-design.md).

**Fase 1 e o redesenho visual estão os dois em `main`, enviados ao GitHub, e o sistema está
publicado em https://lancardespesas.vercel.app.** O merge do redesenho é o `39bb8e4`, com 61
commits. As branches de trabalho foram apagadas; só existe `main`.

**O login em produção funciona, e a autenticação está verificada pelo par completo:** os dois
e-mails da allowlist entraram, e um e-mail de fora foi bloqueado. É a primeira vez que alguém
passou da tela de login em produção, e com isso a proteção de rota deixa de ser suposição.

**Por que o par importa, e não só a metade que barra:** este arquivo chegou a dizer que *"o
middleware funciona em produção"* com base em ver `/despesas` redirecionar para `/entrar`. O
log mostrou que aquele 307 vinha junto de `MissingSecret` — o redirecionamento acontecia
apesar da configuração quebrada. Sistema quebrado barra todo mundo igual. Ver armadilha 17 em
[`arquitetura.md`](arquitetura.md).

A publicação atravessou dois erros até aqui, os dois registrados porque voltam:

- **`AUTH_SECRET` ausente** no ambiente da Vercel. Toda rota de `/api/auth/*` em 500 com
  `MissingSecret`. Resolvido importando o `.env` para lá — e **variável nova exige deploy
  novo**, não alcança o que já existe
- **`redirect_uri_mismatch` do Google**, resolvido cadastrando
  `https://lancardespesas.vercel.app/api/auth/callback/google`. O URI que o Auth.js realmente
  usa não se adivinha: `GET /api/auth/providers` devolve o `callbackUrl` dele em JSON, sem
  autenticação. **E só dá para entrar pelo domínio estável** — a URL própria de cada deploy
  muda sempre e não há como cadastrá-la (armadilha 18)

O redesenho visual é o trabalho do plano
[`plans/redesenho-visual/`](plans/redesenho-visual/README.md): a camada visual que a Fase 1 não
construiu. As sete etapas estão concluídas, cada tarefa com revisão própria.

| Etapa | Entrega | Situação |
|---|---|---|
| [01 — Fundação](plans/redesenho-visual/01-fundacao.md) | Tokens, tipografia, shadcn revestido, login | Concluída |
| [02 — Casco](plans/redesenho-visual/02-casco.md) | Grupo `(app)/`, barra lateral, faixa de competência | Concluída |
| [03 — Grade](plans/redesenho-visual/03-grade.md) | `agrupamento.ts`, seções por pessoa, chips, estados vazios | Concluída |
| [04 — Painel](plans/redesenho-visual/04-painel.md) | Criar e editar fundidos, dica de competência, diálogo de exclusão | Concluída |
| [05 — Resumo](plans/redesenho-visual/05-resumo.md) | Cartões, matriz em bandas, conferência, fronteira de erro | Concluída |
| [06 — Configurações](plans/redesenho-visual/06-configuracoes.md) | Repositório, actions e as três listas | Concluída |
| [07 — Acabamento](plans/redesenho-visual/07-acabamento.md) | Varredura de cor, verificação guiada, documentação, fechamento | T1 e T3 feitas; **T2 não**; T4 depende da T2 |

**A Tarefa 2 da Etapa 07 — a conferência visual tela a tela — continua sem ser feita**, mas
não há mais impedimento: o login em produção funciona. Até agora a razão era que tudo da Etapa
02 em diante está atrás do Google e nenhum agente entra. É a dívida 1 mais abaixo, e é ela que
segura a Tarefa 4, o fechamento.

Três consertos nasceram fora do plano, de revisão, e entraram junto: conta inativa com
histórico derrubando o mês (`9232252`), categoria arquivada sendo trocada em silêncio ao editar
(`29d7538`), e o reset de formulário do React 19 apagando o que foi digitado (`35ba027`). Os
três viraram armadilha registrada em [`arquitetura.md`](arquitetura.md).

## O que já funciona

**`npm test` hoje: 337 passando e 139 pulados.** Saída literal:

```
 Test Files  25 passed | 8 skipped (33)
      Tests  337 passed | 139 skipped (476)
```

**A suíte de banco, `npm run test:banco`, foi observada passando em 2026-12-18**: `476 passed
(476)`, os 337 de cima mais os 139 de banco. A branch de teste do Neon estava vazia, como
a armadilha 19 de [`arquitetura.md`](arquitetura.md) exige.

Os 139 pulados são **todos** os testes de banco, atrás de `TESTE_DESTRUTIVO=1`, em oito
arquivos: `repositorios/busca.test.ts` (4), `repositorios/configuracao.test.ts` (14),
`repositorios/lancamento.test.ts` (62), `repositorios/pago.test.ts` (13), `repositorios/partes.test.ts` (32),
`repositorios/recorrente.test.ts` (7),
`repositorios/resumo.test.ts` (1) e `repositorios/terceiro.test.ts` (6). Eles rodam com
`npm run test:banco`; a seção sobre isso está mais abaixo. Ficam fora do `npm test` de
propósito, para que a suíte rápida continue sem rede e sem banco.

O Playwright de `e2e/` é pulado à parte e **não** entra no `npm test`, que é `vitest run`.

O domínio de cálculo, puro e sem I/O:

- Dinheiro em centavos, com conversão e formatação em real. Recusa entrada ambígua: `129.54`
  com ponto **não** é aceito como 129 reais e 54 centavos, porque `1.234` seria indistinguível
  de mil duzentos e trinta e quatro
- Datas sem fuso, como string `AAAA-MM-DD`
- Competência a partir da data e do dia de fechamento, com o dia do fechamento inclusive
- Geração de parcelas, com a soma sempre fechando com o total
- Rateio do conjunto, com a sobra de centavos em destino determinístico
- **A matriz de totais reproduzindo a planilha de agosto** — é a prova de paridade
- Conferência do somado contra o valor real do extrato, e o **fechamento do mês**: registrar o
  extrato grava `CONFERIDA` quando bate e desfaz quando é corrigido para um valor que não bate;
  travar exige o extrato preenchido, deixa a fatura somente-leitura e grava quem fechou na
  tabela `Auditoria`; destravar pede confirmação e devolve o status ao que o extrato diz, não a
  `ABERTA` por decreto. **Verificado por execução** contra o banco real, com o estado restaurado
  depois — o ciclo inteiro, incluindo a recusa de lançar com a fatura travada
- Agrupamento com subtotal e contagem, que lança para chave desconhecida ou repetida em vez de
  descartar ou duplicar em silêncio

O produto, ponta a ponta:

- Login com Google restrito à allowlist, com `email_verified` exigido e middleware protegendo
  todas as rotas, inclusive as que ainda não existem
- Grade do mês em `/despesas`, com filtro por conta, e editar e excluir
- Resumo em `/resumo`, com a matriz de pessoas por contas e a conferência da fatura
- Gravação com lock otimista e barreira de fatura travada em criar, editar e excluir
- Importador da planilha, que aborta alto em vez de descartar linha em silêncio
- **Busca** numa barra do Despesas: texto (sem acento) ou valor exato, em todos os meses, com o
  clique levando à linha destacada no mês certo

O que a branch `navegacao` acrescentou — **camada visual, sem tocar em nenhum cálculo**:

- **Um casco comum** às telas com sessão, no grupo de rota `(app)/`: barra lateral com os
  destinos, identidade de quem está logado e botão de sair — que até então não existia em
  lugar nenhum do sistema. As URLs não mudaram
- **Navegação que preserva contexto:** trocar de tela preserva o mês, trocar de mês preserva o
  filtro de conta. Só Gráficos aparece desabilitado, porque a página não existe
- **Faixa de competência** com o mês, as setas de mês, e os totais do mês por membro e por
  fatura de cartão — pelo mesmo `calcularResumo` que o Resumo usa, então as duas telas não
  divergem
- **Grade em seções por pessoa**, com cabeçalho, subtotal por seção e dois estados vazios
  distintos (mês sem lançamento × filtro que não bateu)
- **Painel único de lançamento:** criar e editar no mesmo lugar, com a dica dizendo em qual
  fatura a compra vai cair, e exclusão numa caixa desenhada em vez do `window.confirm` do
  navegador. O aviso antes de regerar parcelas, que também nasceu aqui, deu lugar ao alcance
  em 2026-11-19, e a dica de fatura virou o campo Fatura com o aviso da data
- **Resumo com cartões no topo**, matriz em bandas e o selo de conferência nas quatro situações
- **Tela de Configurações** (`/configuracoes`), nova: criar, editar e arquivar categoria;
  editar conta, inclusive os dias de cartão e o `ativa`; editar nome e cor de pessoa e escolher
  quem absorve a sobra de centavos. **Nada disso precisa mais do `prisma studio`**
- **Fronteira de erro** para as três telas: tela branca virou aviso que não chuta a causa, com
  botão que de fato tenta de novo no servidor
- **Nenhuma cor literal em `src/`.** A varredura da Etapa 07 volta vazia; a única cor escrita à
  mão é `COR_INICIAL` em `lista-categorias.tsx`, que é **dado** (vai para `Categoria.cor`), não
  estilo

## O que ainda não existe

Nenhuma dessas ausências é esquecimento; todas foram decididas ou registradas em revisão.

- **Não há apagar definitivo.** A lixeira só restaura; nada sai do banco. Escolha explícita,
  fiel ao invariante 6 — ver [`decisoes.md`](decisoes.md)
- **Não há tela de resolução de conflito, e NÃO SERÁ construída** — decisão do usuário em
  2026-10-19: o casal lança junto, então a colisão não acontece. O lock otimista continua
  (invariante 7), a recusa aparece e não apaga o que foi digitado. Ver [`decisoes.md`](decisoes.md)
- **Não há visão de pendências que atravesse meses.** A seção *A receber* é por competência, e
  uma dívida de agosto não reaparece em outubro — foi decisão explícita, não lacuna. Ver
  [`decisoes.md`](decisoes.md)
- **Não há histórico de auditoria na tela.** A tabela `Auditoria` passou a receber linhas —
  travar e destravar fatura, com quem e quando —, mas nada as mostra. Hoje só por SQL
- **Não há tema por pessoa.** O escuro existe e segue o sistema operacional, com um botão que
  força claro ou escuro — mas a escolha forçada é por aparelho, num cookie. Preferência que
  segue a pessoa depende da tabela `Preferencia`, de Fase 2
- **Não há rosca de categorias nem evolução por pessoa.** Os gráficos existem — ranking,
  evolução mensal e projeção —, mas a rosca saiu por decisão e não por esquecimento. Ver
  [`decisoes.md`](decisoes.md)
- **Desativar pessoa não existe e NÃO SERÁ construído** — decisão do usuário em 2026-10-14.
  `editarMembro` grava só `nome` e `cor`, e `Membro.ativo` segue como rótulo na lista. A
  armadilha 12 de [`arquitetura.md`](arquitetura.md) continua valendo, mas como *não construa*:
  são quatro pontos do código que se comportam mal com membro desconhecido, e nenhum deles é
  alcançável enquanto a tela não existir
- **`Categoria.icone` existe no schema e não é usado em lugar nenhum**
- **`Preferencia` não existe no banco**, por ser de Fase 2 — `Recorrente` passou a existir com a
  tela de recorrentes. É a `Preferencia`
  que segura o tema escuro por pessoa e o layout A da grade
- **O layout A da grade — painéis lado a lado — continua adiado.** As seções por pessoa **não**
  são ele: é um renderizador só. Ver [`decisoes.md`](decisoes.md)

A tela de cadastro de categoria, que constava aqui como ausente, **passou a existir** com a
Etapa 06 — junto com a de contas e a de pessoas.

## A dívida que ainda depende do usuário

**Leia esta seção antes de qualquer outra coisa.** Nenhuma das duas pode ser resolvida por um
agente sozinho, e as duas ficam abertas entre uma sessão e a seguinte.

A dívida 1, *"os 12 testes de banco nunca foram executados"*, **está fechada** — virou a seção
abaixo.

## Os testes de banco rodam, e o que eles acharam na estreia

```bash
npm run test:banco
```

**Na estreia, 130 passando e nenhum pulado** — a contagem de hoje está em *O que já funciona*.
O usuário criou uma branch no Neon só para teste, e a conexão dela mora em
`DATABASE_URL_TESTE` no `.env`. O `npm test` continua sem tocar banco, em menos de um
segundo.

O runner é [`scripts/testar-banco.mjs`](../scripts/testar-banco.mjs) e existe para que apontar
a suíte destrutiva para produção **deixe de ser possível**: ele lê a variável de teste, ignora
a `DATABASE_URL` de verdade, e recusa rodar se as duas apontarem para o mesmo endpoint do
Neon. As três recusas foram testadas com `.env` falso num diretório temporário.

**Branch do Neon nasce como cópia do pai**, então a de teste veio com os 58 lançamentos reais
dentro. Foram apagados dela — categorias, membros e contas ficaram, porque a suíte os lê como
fixture pelo `findFirstOrThrow`. Quem criar outra branch de teste repete isso, ou a guarda da
suíte recusa rodar.

### A estreia achou duas falhas, e nenhuma era bug de produção

Na primeira execução, 2 de 130 falharam: uma leitura dizendo *"No record was found"* logo
depois de uma gravação bem-sucedida, e a sobra de centavos indo para o membro errado. As duas
pareciam bug grave. **As duas eram os arquivos de teste atropelando um ao outro:** o Vitest roda
arquivos em paralelo, o `limpar()` de `lancamento.test.ts` faz `deleteMany()`, e os três
arquivos compartilham um banco só.

Em série, os mesmos 130 passam. O `--no-file-parallelism` está assado no runner por isso — ver
[`decisoes.md`](decisoes.md) antes de tirar em nome de velocidade.

### 1. ~~A conferência visual~~ — **feita**

Os passos de [`verificacao-visual.md`](verificacao-visual.md) que existiam então (1 a 13) foram
conferidos pelo usuário em 2026-10-12, incluindo a prova de paridade contra a planilha. **Era a dívida mais
antiga do projeto**, aberta desde setembro, e o que a destravou foi o login em produção passar
a funcionar — nenhum agente consegue entrar, então ela nunca dependeu de trabalho, só de
acesso.

Saíram dela dois pedidos, os dois já implementados: o botão flutuante de novo lançamento e a
marca de reembolso no painel. **Nada mais foi apontado como errado** — nem a paridade, nem os
totais, nem o fechamento do mês.

Os passos **8 (lixeira)** e **9 (tema)**, acrescentados depois, também foram conferidos pelo
usuário em 2026-10-14, e os dois passaram. Isso cobre tudo que foi entregue até aqui: **nenhuma
tela do sistema está sem ter sido vista funcionando.**

A camada visual continua sem teste automatizado: o projeto não tem teste de componente, e o
único Playwright está pulado por exigir login. Mudança nessas telas continua precisando de
olho humano, e o roteiro continua valendo como lista.

Para ver as telas com conteúdo sem tocar em dado real:

```bash
npx tsx scripts/dados-ficticios.ts criar
npm run dev
# ao terminar
npx tsx scripts/dados-ficticios.ts limpar
```

### 2. As cores dos membros colidem com as de categoria

`prisma/seed.ts` dá aos dois membros exatamente as cores de duas categorias:

| Quem | Cor | Colide com |
|---|---|---|
| Nardy | `#A8710F` | categoria **Compra Online** |
| Nick | `#9C4275` | categoria **Beleza** |

Na grade, a faixa do cabeçalho de uma pessoa pode ficar idêntica à bolinha de categoria de um
lançamento dela. Ficou decidido trocar a cor dos **membros**, e não a das categorias — são dois
registros contra oito, e a cor de membro aparece em menos lugares.

**Resolvido assim: o casal escolhe na tela, e nenhum agente mexe no banco.** A lista de
Pessoas em `/configuracoes` já tem o seletor de cor por membro (`CampoCor`, ligado a
`acaoEditarMembro`) — a capacidade existe desde a Etapa 06 e ninguém sabia, porque a tela
nunca foi vista. É o Passo 5 do [roteiro](verificacao-visual.md).

Se faltar ponto de partida, `#6D3551` para Nardy e `#2E4A63` para Nick não colidem com
nenhuma das treze categorias. Mas a cor de cada um é escolha deles, não proposta de agente.

## O centavo em que a planilha e o sistema discordam

**O sistema está certo e a planilha erra**, e vale saber disso antes da conferência.

Num conjunto de valor ímpar a metade não existe em centavos. A planilha arredonda as duas para
cima; o sistema dá a sobra a quem tem `absorveSobra` e fecha exato.

Com os números da fixture — pessoal de R$ 423,75 e R$ 500,75, conjunto de R$ 101,01, que não
divide ao meio:

| | planilha | sistema |
|---|---|---|
| Metade de cada um | R$ 50,51 e R$ 50,51 | R$ 50,50 e R$ 50,51 |
| Total geral Nardy | R$ 474,26 | **R$ 474,25** |
| Total geral Nick | R$ 551,26 | R$ 551,26 |
| Soma | R$ 1.025,52 | **R$ 1.025,51**, igual à fatura |

A planilha cria um centavo que ninguém paga. E a diferença **não é de um centavo no total**: é
de um centavo por lançamento conjunto ímpar, e toda ela recai sobre a mesma pessoa — num mês
com nove lançamentos conjuntos, deu dois centavos. Está registrado como armadilha 15 em
[`arquitetura.md`](arquitetura.md).

A seção 4 de [`regras-de-negocio.md`](regras-de-negocio.md) mostra as duas metades em linhas
separadas justamente por isso — a linha única "Metade cada" da planilha não tem como ser
verdadeira quando o conjunto é ímpar.

## Serviços externos

| Serviço | Situação |
|---|---|
| Neon (Postgres) | Criado, migration aplicada, seed rodado, **planilha reimportada como `2026-09`** (58 lançamentos, fatura conferida contra a linha `FATURA:`). É o banco de produção do casal, com dado financeiro real |
| Neon — banco de teste | **Criado**, como branch do projeto. Conexão em `DATABASE_URL_TESTE`; a suíte inteira roda com `npm run test:banco` |
| Google OAuth | Credenciais criadas; os dois e-mails constam como *test users* em Público-alvo. URIs de redirecionamento de `localhost` e de produção cadastrados. **Login verificado nos dois sentidos** |
| Vercel | **Publicado e funcionando** em https://lancardespesas.vercel.app. Variáveis importadas do `.env` local. O `DATABASE_URL_TESTE`, que veio junto na importação do `.env`, já foi removido de lá |
| GitHub | Repositório privado `marcoshocampos/lancardespesas`. `main` enviada e única; branches de trabalho apagadas |

Os segredos moram em `.env`, na raiz, a partir do `.env.example`. **`.env`, e não
`.env.local`** — o CLI do Prisma lê o primeiro nativamente e não lê o segundo, então
migrations não achariam a conexão. O arquivo está no `.gitignore` e nunca apareceu em nenhum
commit, o que foi verificado na árvore inteira.

## Como retomar

```bash
git switch main
npm install
npm test            # sem banco nem rede; a contagem atual está em "O que já funciona"
npm run test:banco  # contra a branch de teste do Neon, em DATABASE_URL_TESTE
```

O `DATABASE_URL` aponta para o **banco de produção do casal**. Nada de `TESTE_DESTRUTIVO=1` à
mão, e nenhum `UPDATE` sem a palavra do usuário. **Não rode `scripts/dados-ficticios.ts`
contra ele**: os fictícios cairiam nos mesmos meses que a finança real — ver
[`verificacao-visual.md`](verificacao-visual.md).

Todo push na `main` publica na Vercel. Migration nova vai para o banco **antes** do push
(armadilha 23 de [`arquitetura.md`](arquitetura.md)).

Leia [`docs/decisoes.md`](decisoes.md) antes de mudar qualquer escolha estrutural, e as
armadilhas de [`docs/arquitetura.md`](arquitetura.md) antes de mexer no casco, no painel de
lançamento ou em qualquer consulta que filtre por `ativa`/`arquivada`/`ativo`.

## Antes de usar de verdade

1. **Fazer a conferência visual** pelo [roteiro](verificacao-visual.md). Os passos 1 a 13 já foram
   conferidos; **falta o Passo 14 (Melhorias da tela)**, criado depois. É o
   que separa "está bonito" de afirmação verificável, e **agora é possível** — até o login
   funcionar, ninguém conseguia passar da primeira tela
2. **Escolher as cores dos membros** em `/configuracoes` → Pessoas (Passo 5 do roteiro)

Já feitos, e que constavam aqui como pendentes: a importação da planilha, a publicação na
Vercel, e o **teste de login** — os dois e-mails da allowlist entraram e um de fora foi
bloqueado, que é o par completo.

## Pendências menores para triar

Sobraram **cinco**, todas triadas na revisão final da Fase 1 como não bloqueantes. As duas que
bloqueavam — o parser de dinheiro aceitando entrada ambígua e a suíte destrutiva deixando
lançamento no banco — já foram corrigidas. Estas são de baixo nível e nenhuma ficou pior com o
redesenho visual; as pendências que importam agora são as duas dívidas lá em cima.

Sobraram **três, e as três foram triadas como não-trabalho** — ficam escritas para que ninguém
as redescubra achando que são tarefa:

1. **`avancarCompetencia` quebra antes do ano `0000`**, porque o `%` do JavaScript preserva o
   sinal do dividendo. Só alcançável com um delta na casa de -24000 meses
2. **O ramo `TOTAL` de `gerarParcelas` nunca é exercitado com valor negativo.** Não é bug: com
   uma parcela a expressão colapsa e a soma fecha por álgebra
3. **`ratear` produz `-0`** quando uma cota trunca para zero num valor negativo. **Nunca
   chega na tela:** `formatarBRL(-0)` imprime `R$ 0,00`, sem sinal — conferido

Três achados da limpeza de comentários, **todos em código**, que a branch `docs-api` não tocou
por só poder mexer em comentário:

- **O texto de `lista-contas.tsx`** (perto da linha 416) diz "Desative só conta sem lançamento
  nenhum…", e isso ficou velho depois da [armadilha 12](arquitetura.md#armadilhas-que-já-morderam):
  conta desativada continua como coluna do Resumo nos meses em que teve movimento, e o mês abre
- **A mensagem de `prisma/seed.ts`** (linha 25) manda "Preencha .env.local", e o segredo mora em
  `.env` ([decisoes.md](decisoes.md))
- **`registrarValorReal`, em `src/server/repositorios/fatura.ts`**, confere a trava `TRAVADA`
  antes do `upsert`, e fora da transação dele. Se a outra pessoa travar a fatura nessa janela
  (milissegundos), o `upsert` sobrescreve o `status` sem linha de auditoria, contra a invariante
  5. Código anterior a esta branch

As que saíram desta lista por terem sido resolvidas:

- *O middleware não excluía `public/`* — asset estático era interceptado e `/robots.txt`
  devolvia **307 para o login** em produção. O `matcher` passou a excluir caminho terminado em
  `.extensão`, e o par foi verificado: arquivo estático serve com 200, rota privada continua
  redirecionando
- *`regras-de-negocio.md` divergia do código sobre editar uma parcela* — resolvido em duas
  etapas. Primeiro a favor do código (a operação não existia); depois, em 2026-11-19, a operação
  passou a existir pelos alcances *só esta* e *esta e as seguintes*, e o documento descreve o
  que foi construído
- *`gravarFilhos` sem transação* — as três gravações de lançamento rodam em
  `prisma.$transaction` desde `28f83e7`
- *A mensagem de recusa em `linha-nova.tsx` ignorava o `motivo`* — saiu de pauta com o
  arquivo: `linha-nova.tsx` e `linha-edicao.tsx` não existem mais

## Histórico de commits da Fase 1

Já em `main`, mais oito commits que vieram depois dela — o importador colunar e a sobra de
centavos explícita. Os 52 commits do redesenho visual estão em `navegacao` e saem de
`git log --oneline main..HEAD`.

```
157afc4 Liga editar e excluir lancamento na grade de despesas
feb0e91 Unifica competenciaAtual() e corrige o fuso
1cebb78 Limpa o banco tambem depois da suite destrutiva
0c32a08 Fatura travada recusa novo valor de extrato
6b99685 Ordena a leitura do rateio igual a gravacao
a6cf4b5 Recusa ponto sem virgula em vez de adivinhar o valor em dinheiro
361bac7 Testa o aborto contra o mapa de producao
4bb9db3 Aceita so os cabecalhos de sub-bloco que a planilha tem
b64df6a Recusa planilha com Outros fora de ordem
752b01b Aceita Conjunto e os cabecalhos antigos no bloco Outros
cf2e1e3 Importa tambem as despesas fora do cartao
99c9a06 Importa o mes corrente e as parcelas em aberto da planilha
ede0e86 Extrai o limite de dia do mes para o dominio
642c085 Confere a fatura contra o valor real do extrato
077f65b Mostra a matriz de totais de pessoas por contas
b6a2068 Permite lancar despesas direto na grade do mes
be0012d Reorganiza a documentacao e marca o que nasce so na Fase 2
6768a6c Lista as parcelas do mes com filtro por conta
3377fef Barra gravacao em fatura travada nos dois sentidos
74f25d2 Grava lancamentos com lock otimista e parcelas automaticas
cae2eca Exige e-mail verificado pelo Google antes da allowlist
d18df64 Restringe o acesso ao login Google com allowlist
41042a6 Modela o banco e semeia contas, categorias e membros
5d362a3 Adiciona o plano de implementacao da Fase 1
043b9dc Registra que o Neon Auth fica desativado
fd1c63b Documenta as variaveis de ambiente e protege os segredos
04adf84 Recusa entrada incoerente na matriz de totais
86753c6 Calcula a matriz de totais de pessoas por contas
69dceb0 Rateia lancamentos de escopo conjunto
30e4fa9 Gera as parcelas de um lancamento
1236a27 Calcula a competencia a partir da data e do fechamento da conta
fa408de Adiciona os tipos base de dinheiro e data do dominio
e200f8c Remove dependencia de teste de componente que nao e usada
50e6413 Cria o esqueleto do projeto com TypeScript estrito e Vitest
```
