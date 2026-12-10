# Terceiros como cadastro — documento de design

Data: 2026-12-09. O segundo dos quatro blocos que saíram da lista de oito melhorias pedidas pelo
usuário; a ordem está na seção 1 de
[`2026-12-09-total-secoes-e-terceiro-design.md`](2026-12-09-total-secoes-e-terceiro-design.md).
Este bloco junta o pedido 8, **o terceiro deixa de ser texto livre e vira cadastro**, e o
pedido 5, **o total de cada terceiro para cobrar**.

Hoje quem vai devolver um reembolso é o campo de texto `Lancamento.devedorNome`. Somar por texto
livre junta errado: "Fulana", "fulana" e "Fulana " são três devedores. Os pedidos 5 e 7, a
exportação do bloco 4 e a divisão do bloco 3 leem esse nome, e por isso o cadastro vem antes de
todos eles.

## 1. Decisões tomadas com o usuário

| Pergunta | Escolha |
|---|---|
| O total de cada terceiro é de quê? | **Do mês**, no Resumo: a seção *A receber de terceiros* passa a agrupar por terceiro. Sem tela nova, e a dívida continua sem passar para o mês seguinte |
| Terceiro obrigatório com a marca de reembolso ligada? | **Sim.** Reembolso antigo sem nome continua válido até ser editado |
| A mesma pessoa escrita de jeitos diferentes | **Só a junção automática**: maiúscula, acento e espaço. Apelido e nome completo ficam dois terceiros. Sem ação de juntar |
| Como escolher ou criar no painel | **Campo com sugestões**: digitou um nome que não existe, ele nasce junto com o lançamento |
| Como guardar | **Tabela `Terceiro` e uma chave estrangeira no lançamento**, como a categoria |

A tabela de partes (lançamento ↔ terceiro com cota) foi considerada e ficou para o bloco 3: ela
traria agora regras de divisão que o bloco 3 ainda não desenhou. Quando ele vier, cada ligação
deste bloco vira uma parte única de 100%.

## 2. O cadastro

Um **terceiro** é quem vai devolver um reembolso. Tem:

- **Nome**, como é exibido: aparado nas pontas, com os espaços do meio reduzidos a um, e com as
  maiúsculas e os acentos como foram digitados. Até 80 caracteres, como o campo de hoje.
- **Chave**, única: o nome aparado, com os espaços reduzidos a um, **sem acento e em
  minúsculas**. É a chave que decide se dois nomes são o mesmo terceiro — "Fulana", "fulana" e
  "  FULÂNA " são um só.
- **Arquivado**, sim ou não.

Não tem cor, ao contrário da categoria: o nome do terceiro não aparece em gráfico nem em faixa
de cor. **Não se exclui um terceiro**, como não se exclui categoria: arquivar tira das
sugestões, e os lançamentos que já apontam para ele continuam mostrando o nome.

A chave é uma função pura do domínio, `chaveDoTerceiro`, a mesma normalização de acento e caixa
que a busca já usa (`normalizarTexto`), mais o tratamento dos espaços.

## 3. Comportamento

### 3.1 Painel do lançamento

- O campo **Quem vai devolver** continua aparecendo só com a marca *Alguém vai devolver*
  ligada, e passa a **sugerir os terceiros cadastrados** enquanto a pessoa digita — só os não
  arquivados, em ordem alfabética.
- Abaixo do campo, um aviso quando o nome digitado não casa com nenhum cadastrado: **"Novo:
  será cadastrado ao salvar."** Se casa com um arquivado: **"Arquivado: volta para a lista ao
  salvar."** Casar é comparar pela chave.
- **Obrigatório.** Com a marca ligada e o campo vazio, o painel recusa com *"Diga quem vai
  devolver."*, e o servidor recusa também.
- **Ao salvar, o servidor resolve o nome dentro da transação do lançamento**:
  - procura pela chave, **arquivados incluídos**. Achou, usa esse terceiro; se estava
    arquivado, desarquiva — alguém acabou de usá-lo;
  - não achou, **cria o terceiro**, com o nome como digitado (aparado);
  - duas pessoas criando o mesmo nome ao mesmo tempo dão um terceiro só: procurar e criar é
    uma operação única no banco, um *upsert* pela chave (`INSERT … ON CONFLICT`). Capturar a
    colisão e reler, como faz `configuracao.ts`, não serve aqui: dentro de uma transação do
    Postgres, a violação da chave única aborta a transação inteira, e a do lançamento junto.
  - o terceiro só é criado **depois** das recusas da gravação: uma fatura travada que recusa
    o lançamento não deixa terceiro órfão no cadastro.
- **Desligar a marca desfaz a ligação**, como hoje apaga o nome. O terceiro continua no
  cadastro.
- **Editar abre com o nome do terceiro** no campo.
- **Reembolso antigo sem terceiro** abre com o campo vazio; para salvar, pede o nome.
- **Mudar só o valor de uma parcela** (alcance *só esta*) **não exige terceiro**: o pedaço
  copia o terceiro do original, nulo inclusive, como copia os outros campos. O mesmo vale para
  os pedaços que `separar` cria fora do alcance editado.

O campo continua **não controlado**, como os outros de texto do painel
([`decisoes.md`](../decisoes.md), *O seletor de categoria é controlado, e só ele*). As
sugestões são do próprio navegador, por `<datalist>`, sem componente novo; o aviso de
*novo* lê o que foi digitado sem passar a controlar o campo.

### 3.2 Configurações

Uma lista **Terceiros**, abaixo de Categorias, no mesmo molde, sem o campo de cor:

- **Criar**, **renomear**, **arquivar** e **desarquivar**.
- **Nome repetido pela chave é recusado**: *"Já existe um terceiro com esse nome."* Renomear
  para outra grafia do mesmo nome — corrigir um acento, uma maiúscula — é permitido: a chave é a
  do próprio terceiro.
- **Renomear muda o nome em todo lugar** — grade, Resumo, busca —, porque os lançamentos
  apontam para o terceiro, e não guardam o nome.
- Sem lock otimista, como a categoria: renomear não toca em lançamento.

### 3.3 *A receber de terceiros*, no Resumo

A seção continua no mesmo lugar, logo abaixo da matriz, com as mesmas regras da seção 6 de
[`regras-de-negocio.md`](../regras-de-negocio.md) — só no mês com reembolso, item recebido
riscado e ainda na lista, um parcelado uma vez por mês. Muda a organização:

```
A receber de terceiros                     R$ 450,00 em aberto, de R$ 520,00

Beltrana                                   R$ 70,00 em aberto
  cinema 12/11            pago por Nick no Cartão A     R$ 70,00   Recebido ○

Fulana                                     R$ 380,00 em aberto, de R$ 450,00
  presente 03/10    2/3   pago por Nardy no Cartão A   R$ 150,00   Recebido ○
  farmácia 08/11          pago por Nardy no Pix        R$ 70,00    Recebido ●
  ...
```

- **Um grupo por terceiro**, em ordem alfabética. Os reembolsos antigos sem terceiro ficam num
  grupo **Sem terceiro**, por último, e só aparecem se existirem.
- O cabeçalho do grupo mostra **quanto está em aberto** e, quando parte já foi devolvida,
  **de quanto**: a mesma regra do cabeçalho da seção.
- Os itens são os de hoje, com o interruptor *Recebido*, **sem repetir o nome** na segunda
  linha, que fica *pago por ‹quem› no ‹conta›*. Dentro do grupo, a ordem de hoje: data da
  compra, depois número da parcela.
- O cabeçalho da seção continua com o total do mês.

O agrupamento e as somas de cada grupo são uma função pura do domínio, com teste: é dinheiro
somado, e o bloco 4 vai precisar do mesmo agrupamento no PDF.

### 3.4 Grade e busca

- A linha **"descrição - Nome"** do bloco 1 passa a ler o nome do terceiro, e não o texto.
- A **busca** casa pelo nome do terceiro, como hoje casa pelo texto, e o resultado continua
  dizendo *a receber de ‹nome›*.

## 4. Banco e migração

### 4.1 O modelo

- Tabela nova **`Terceiro`**: `id`, `nome`, `chave` (única), `arquivado` (padrão falso),
  `criadoEm`.
- **`Lancamento.terceiroId`**, opcional, chave estrangeira para `Terceiro`, com índice.
- `Parcela`, `Rateio`, `statusReembolso` e `reembolsoRecebido` não mudam. **Nenhum cálculo
  muda**: o terceiro não entra em `calcularResumo`, e o *A receber*, os *Totais* e o *Somado*
  continuam os mesmos.

### 4.2 Os nomes de hoje viram terceiros

A migração cria a tabela e a coluna, e liga os reembolsos que já existem:

- Entram os lançamentos **com a marca de reembolso e com nome**, **inclusive os da lixeira** —
  restaurar um deles traz o terceiro junto.
- Os nomes são agrupados **pela chave**. Cada grupo vira um terceiro, exibido com a **grafia
  mais usada** no grupo; no empate, a do lançamento mais antigo.
- Cada lançamento passa a apontar para o terceiro do seu grupo.
- Reembolso sem nome fica sem terceiro, e cai no grupo *Sem terceiro* do Resumo.

A regra da chave existe também em SQL, numa função do banco, **`chave_terceiro`**, e a ligação
numa segunda, **`ligar_terceiros()`**, que cria os terceiros que faltam e liga os reembolsos com
nome e sem terceiro — e, quando o terceiro da chave já existe, só liga. A migração chama
`ligar_terceiros()` uma vez. As duas ficam no banco por três motivos: a migração posterior (4.3)
chama a mesma função, a suíte de banco a exercita com dados de teste, e um teste compara
`chave_terceiro` com `chaveDoTerceiro` numa lista de nomes, para as duas regras não divergirem.

### 4.3 O texto antigo sai depois, não agora

**`devedorNome` continua no banco nesta publicação.** A migration vai para produção antes do
código (armadilha 23 de [`arquitetura.md`](../arquitetura.md)), e na janela entre as duas coisas
o código que está no ar lê e grava só o texto. Esta migration só acrescenta; o código velho
segue funcionando.

O código novo **não lê mais `devedorNome`**, mas **continua gravando nele o nome do terceiro**,
junto com o `terceiroId`. É o que deixa voltar para o deploy anterior, pela Vercel, sem perder os
nomes dos lançamentos salvos depois desta publicação. Renomear um terceiro não reescreve o texto:
ele só serve a essa volta.

A coluna sai numa migração posterior, **junto com o bloco 3**, que mexe nesta mesma ligação.
Antes de apagá-la, essa migração chama `ligar_terceiros()` de novo, para os reembolsos que o
código velho tenha gravado na janela, e depois apaga as duas funções.

## 5. Onde mora no código

| Peça | Onde |
|---|---|
| A chave do nome | `src/domain/terceiro.ts`, novo: `chaveDoTerceiro` e o nome de exibição aparado. Teste ao lado |
| O agrupamento do A receber | `src/domain/a-receber.ts`, novo: os grupos por terceiro, com aberto e total. Teste ao lado |
| O modelo e a migração | `prisma/schema.prisma` e uma migration nova, com as duas funções SQL e a chamada a `ligar_terceiros()` |
| Resolver o nome num terceiro | `src/server/repositorios/terceiro.ts`, novo: o *upsert* pela chave, e a procura sem criar que a edição usa para saber se algo mudou |
| Gravar a ligação | `src/server/repositorios/lancamento.ts`: `camposDeReembolso` passa a receber o terceiro resolvido; criar, editar e `separar` gravam `terceiroId` e o texto |
| A obrigatoriedade | `src/server/actions/lancamento.ts` (o esquema troca `devedorNome` por `terceiroNome`) e o envio do painel |
| O campo com sugestões | `src/components/despesas/painel-lancamento.tsx`; a página do Despesas passa a lista de terceiros |
| O cadastro em Configurações | `src/server/repositorios/configuracao.ts` e `src/server/actions/configuracao.ts` ganham criar, editar e arquivar terceiro; `src/components/configuracoes/lista-terceiros.tsx`, novo |
| O nome lido do cadastro | `src/server/repositorios/resumo.ts` (grade e A receber), `src/server/repositorios/busca.ts`, `src/domain/busca.ts`, `descricao-da-linha.ts`, `resultados-busca.tsx` |
| O Resumo agrupado | `src/components/resumo/secao-a-receber.tsx` |
| Os dados fictícios | `scripts/dados-ficticios.ts` cria terceiros em vez de texto |

## 6. Testes

- **Vitest**, sem banco:
  - `chaveDoTerceiro`: acento, caixa, espaços nas pontas e no meio, nome só de espaços.
  - O agrupamento: ordem alfabética, *Sem terceiro* por último, aberto e total por grupo, grupo
    todo recebido, mês sem reembolso.
  - A linha da grade e a busca lendo o nome do terceiro.
- **`npm run test:banco`**, na branch de teste, que recebe a migration pelo próprio runner:
  - `chave_terceiro` igual a `chaveDoTerceiro` numa lista de nomes com acento, caixa e espaços.
  - `ligar_terceiros()`: junta grafias pela chave, escolhe a mais usada e desempata pela mais
    antiga, liga os da lixeira, reusa terceiro existente, ignora reembolso sem nome e
    lançamento comum.
  - Gravar: nome novo cria o terceiro; outra grafia de um existente reusa; arquivado reusa e
    desarquiva; reembolso sem nome é recusado; desligar a marca limpa a ligação e o texto;
    *só esta* mantém o terceiro do original, nulo inclusive; `separar` copia; o texto é gravado
    junto.
  - Configurações: criar, renomear, nome repetido pela chave, arquivar e desarquivar.
- **Na tela, pelo usuário:** um passo novo em [`verificacao-visual.md`](../verificacao-visual.md),
  incluindo olhar a lista de Terceiros logo depois da migração em produção — é ali que aparece
  se a junção automática deixou duas grafias da mesma pessoa.

## 7. Publicação

Tem migration, e a ordem é a da armadilha 23:

1. `npm run test:banco` passando na branch de teste, com a migration aplicada pelo runner.
2. **Com a palavra do usuário**, `prisma migrate deploy` em produção, **antes** do push. O código
   no ar não lê nada do que ela cria.
3. Merge e push; a Vercel publica.
4. O usuário confere a lista de Terceiros em Configurações e o Resumo de um mês com reembolso.

A volta para o deploy anterior pela Vercel continua possível (4.3). A proibição do *instant
rollback* para antes da trava por parcela continua valendo, pelo motivo de lá.

## 8. Fora deste documento

- **A dívida acumulada entre meses**, numa tela própria — descartada pelo usuário; o total é do
  mês.
- **Juntar dois terceiros** — descartado pelo usuário; a junção é só a automática.
- **Excluir um terceiro** — arquivar resolve, como na categoria.
- **Terceiro em recorrente** — recorrente não tem reembolso hoje.
- **Dividir um lançamento entre vários terceiros**, e apagar `devedorNome` — bloco 3.
- **Exportar o Despesas em PDF e Excel** (pedidos 1 e 2) — bloco 4.
- **PAGO em lançamento de conta Externa** (pedido 6) — depois de esclarecido o que ele marca.
