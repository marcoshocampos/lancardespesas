# Mensagem de cobrança por terceiro — documento de design

Data: 2026-12-16. O bloco B da segunda lista de melhorias pedidas pelo usuário depois de usar o
sistema (a ordem dos blocos está na seção 1 de
[`2026-12-16-recorrentes-por-pessoa-e-desmarcar-design.md`](2026-12-16-recorrentes-por-pessoa-e-desmarcar-design.md)).
O pedido 4: na seção *A receber de terceiros* do Resumo, um botão que copia uma mensagem de
cobrança pronta para o terceiro, já com a formatação do WhatsApp, para só colar e enviar.

**Não toca o banco nem as actions.** A leitura do A receber ganha um campo, a data da compra; o
resto é uma função pura no domínio e um botão na tela.

## 1. Decisões tomadas com o usuário

| Pergunta | Escolha |
|---|---|
| Ponto de partida | **O rascunho proposto**, ajustado item por item |
| Como situar o terceiro no tempo | **A data da compra em cada item**, e o cabeçalho sem mês. No cartão a competência é o mês da fatura, e "dezembro" confundiria quem lembra da compra em novembro |
| Itens pagos pela Nardy e pelo Nick, para o mesmo terceiro | **Um total só**, sem separar por quem pagou: o casal acerta entre si |
| O fim da mensagem | **Só "Obrigado!"**, sem chave Pix nem pedido de Pix |
| Como a mensagem chega ao WhatsApp | **Copiada para a área de transferência**; colar e enviar fica com quem copia |

## 2. A mensagem

```
Oi, Fulana! Tudo bem?
Segue o que ficou em aberto:

• 20/11 · Cinema (parcela 2/3) — R$ 70,00
• 03/12 · Presente de aniversário — R$ 150,00
• 13/12 · Jantar (sua parte de R$ 300,00) — R$ 100,00

*Total: R$ 320,00*

Obrigado!
```

- **O texto é exatamente este**, com as linhas separadas por `\n`, uma linha em branco depois do
  cabeçalho, outra antes do total e outra antes do *Obrigado!*. Os caracteres são o marcador `•`
  (U+2022), o ponto do meio `·` (U+00B7) e o travessão `—` (U+2014). O total vai entre
  asteriscos, que o WhatsApp mostra em negrito.
- **O nome é o do cadastro de terceiros**, como está gravado.
- **Só os itens ainda em aberto** do terceiro, na competência da tela. Item marcado como
  *Recebido* fica de fora, e o total é a soma dos que ficam — o mesmo *em aberto* do cabeçalho do
  grupo.
- **A ordem é a da lista** do A receber: pela data da compra, e depois pelo número da parcela.
- **A data é a da compra**, `DD/MM`, sem o ano. Num parcelado é a data da compra original, e não a
  do mês da parcela: é a compra que o terceiro reconhece.
- **O complemento entre parênteses** só aparece quando há o que dizer:
  - parcelado (mais de uma parcela no total): `(parcela 2/3)`;
  - parte de compra dividida: `(sua parte de R$ X)`, onde X é o valor **daquela parcela** da
    compra inteira, o mesmo número que a lista mostra em *parte de R$ X*;
  - os dois: `(parcela 2/3, sua parte de R$ 300,00)`;
  - nenhum: sem parênteses.
- **A descrição vai como foi digitada.** Um asterisco ou sublinhado nela pode ser lido como
  formatação pelo WhatsApp; é raro, e não se escapa nada.
- **O total aparece sempre**, mesmo com um item só.
- **Sem item em aberto, não há mensagem.**
- **Estorno marcado como reembolso** entra como os outros itens, com o valor negativo
  (`— -R$ 150,00`), e abate do total. Se o total em aberto der zero ou negativo, o botão aparece
  mesmo assim e a mensagem mostra esse total. Decisão do usuário, 2026-12-16, depois da revisão:
  fica assim, porque o caso é raro e o número é o mesmo do cabeçalho do grupo.

## 3. O botão

- **"Copiar cobrança"**, no cabeçalho de cada grupo de terceiro da seção *A receber de
  terceiros*, ao lado do valor em aberto.
- **Só aparece quando o grupo tem algo em aberto.** Some quando tudo do terceiro está recebido, e
  **não existe no grupo *Sem terceiro***, que não tem nome para a saudação.
- **Ao copiar**, o aviso *Cobrança de Fulana copiada.* Se o navegador recusar a área de
  transferência, o aviso de erro *Não foi possível copiar.*, e nada mais acontece. *De* Fulana, e
  não *da*: o nome do terceiro não diz o gênero.
- **A mensagem usa o que está gravado.** O interruptor *Recebido* é otimista: ele muda na hora,
  e a página só traz o estado novo quando a gravação termina (`revalidatePath('/resumo')`). Ligar
  o *Recebido* e copiar no mesmo instante pode levar a mensagem de um momento antes. Aceito: é
  raro, e evitar exigiria subir o estado de cada item para o grupo.
- **Nenhum número muda** e nada é gravado. Copiar não marca nada como cobrado.

## 4. Onde mora no código

| Peça | Onde |
|---|---|
| Montar o texto | `src/domain/cobranca.ts`, novo: `montarCobranca(terceiroNome, itens)`, pura, com teste ao lado. Recebe os itens do grupo, filtra os em aberto, e devolve o texto ou `null` quando não há nenhum. O dinheiro passa por `formatarBRL`; a data sai da string `AAAA-MM-DD` por fatia, sem `Date` (invariante 3) |
| A data da compra na leitura | `carregarReembolsosDaCompetencia`, em `src/server/repositorios/resumo.ts`: o `select` do lançamento ganha `dataCompra`, e `LinhaAReceber` ganha `dataCompra: string` |
| O botão | `src/components/resumo/secao-a-receber.tsx`, no cabeçalho de `GrupoAReceber`: chama `montarCobranca` com as linhas do grupo e grava pelo `navigator.clipboard.writeText`, com o aviso do `sonner` que a seção já usa |

**O tipo de item de `montarCobranca` é estrutural**: os campos que ela lê (`dataCompra`,
`descricao`, `valorCentavos`, `numero`, `numeroParcelas`, `parcelaValorCentavos`, `parteId`,
`recebido`), e `LinhaAReceber` cabe nele sem conversão. O domínio não importa nada do servidor.

## 5. Testes

- **Vitest**, sem banco, em `src/domain/cobranca.test.ts`:
  - a mensagem do exemplo da seção 2, inteira, caractere por caractere;
  - item recebido fica de fora, e o total é só o dos em aberto;
  - tudo recebido, ou lista vazia, devolve `null`;
  - compra à vista sem parte: sem parênteses;
  - parcelado e parte juntos: `(parcela 2/3, sua parte de R$ 300,00)`;
  - um item só: o total aparece mesmo assim;
  - a data sai como `DD/MM` da `dataCompra`.
- **O banco** ganha uma asserção, e não um teste: a leitura só acrescenta um campo ao `select`, e
  o teste *o reembolso sem divisao continua no A receber sem parte*, em
  `repositorios/partes.test.ts`, passa a conferir a `dataCompra`. A consulta já é coberta ali e em
  `repositorios/lancamento.test.ts`.
- **Na tela, pelo usuário:** o Passo 19 novo em [`verificacao-visual.md`](../verificacao-visual.md),
  colando a mensagem numa conversa do WhatsApp consigo mesmo para ver o negrito.

## 6. Documentos que mudam

| Documento | O que muda |
|---|---|
| [`regras-de-negocio.md`](../regras-de-negocio.md) | Seção 6, em *A seção A receber de terceiros*: o botão *Copiar cobrança*, o formato da mensagem e o que entra nela |
| [`decisoes.md`](../decisoes.md) | Entrada nova: a cobrança é copiada, e não aberta no WhatsApp; um total só; data por item e cabeçalho sem mês; sem chave Pix |
| [`arquitetura.md`](../arquitetura.md) | A linha de `cobranca.ts` na tabela do domínio; a de `secao-a-receber.tsx`, se citar o que o cabeçalho do grupo tem |
| [`api/dominio.md`](../api/dominio.md) | `montarCobranca` e o tipo do item (o verificador de `scripts/docs-api.test.ts` cobra a entrada) |
| [`api/servidor.md`](../api/servidor.md) | `LinhaAReceber` ganha `dataCompra` |
| [`api/componentes.md`](../api/componentes.md) | O botão em `resumo/secao-a-receber.tsx` |
| [`verificacao-visual.md`](../verificacao-visual.md) | Passo 19 — Mensagem de cobrança |
| [`estado.md`](../estado.md) | O bloco B entregue, a contagem nova do `npm test` |
| [`CLAUDE.md`](../../CLAUDE.md) e `README.md` | Esta spec na tabela de documentos, e as contagens |

## 7. Publicação

Sem migration e sem mudança de gravação. O plano era subir os blocos A, B e C num push só, depois
do C. **Mudou em 2026-12-16:** o usuário pediu o push de A e B juntos, logo depois do merge deste
bloco, sem esperar o C. O Passo 19 é feito depois desse push.

## 8. Fora deste documento

- **Abrir o WhatsApp com o texto já escrito** (link `wa.me`) — descartado: o pedido é copiar, e o
  link depende do WhatsApp instalado ou logado no navegador.
- **A chave Pix na mensagem** — descartada pelo usuário. Teria de morar no banco, por pessoa, porque
  o repositório é público.
- **Separar o total por quem pagou**, ou um botão por pessoa — descartados pelo usuário: o casal
  acerta entre si.
- **O mês da competência no cabeçalho da mensagem** — descartado pelo usuário, pela confusão entre
  mês da fatura e mês da compra.
- **Registrar que a cobrança foi enviada** — não pedido. A seção não guarda data nem atravessa
  meses ([`decisoes.md`](../decisoes.md), *A seção "A receber" não guarda data*).
- **Pago em lançamento de conta Externa** (pedido 3) — bloco C.
