# Melhorias da tela de lançamento — documento de design

Data: 2026-12-06. Quatro ajustes pedidos pelo usuário depois de usar o sistema no dia a dia:
o nome da coluna de data, a data padrão, a vírgula automática no valor e uma marca visual de
conferido na grade. **Nenhum deles toca o banco, os cálculos ou as actions**: são todos da
camada de tela.

Um quinto pedido, **dividir um lançamento entre vários terceiros**, ficou de fora deste
documento de propósito. Ele muda o modelo, encosta no reembolso que já está em uso e nos
totais do Resumo, e terá o seu próprio design. Estas quatro são publicadas antes, porque não
dependem dele.

## 1. Decisões tomadas com o usuário

| Pergunta | Escolha |
|---|---|
| O nome da coluna | **"Data da compra"**, na grade e no painel |
| A data ao lançar | **Hoje**, no fuso de São Paulo. Editar mantém a data gravada |
| Como a vírgula entra | **Como app de banco**: os dígitos entram pela direita, sem nunca digitar vírgula |
| Onde fica o check | **Só na tela, sem banco e sem fluxo novo.** *"É apenas para, enquanto estamos conferindo o extrato, irmos riscando o que já foi lançado"* |
| Ordem | **As quatro publicadas antes** dos terceiros |

## 2. Comportamento

### 2.1 "Data da compra"

O cabeçalho `Data` da grade e o rótulo `Data` do painel passam a dizer **Data da compra**. O
campo sempre gravou a data da compra (`dataCompra`); só o nome muda. A célula da grade continua
mostrando `DD/MM`.

### 2.2 Hoje como data padrão

Ao abrir o painel para **lançar**, o campo *Data da compra* já vem com a data de hoje. Ao
**editar**, continua vindo a data gravada.

- **Hoje é no fuso `America/Sao_Paulo`**, nunca no do runtime — a mesma regra de
  `competenciaAtual()`, e pelo mesmo motivo: a Vercel roda em UTC, e entre 21h e meia-noite o
  dia já seria o seguinte.
- **O campo Fatura continua começando no mês da tela.** A decisão da trava por parcela
  ([spec](2026-11-19-trava-por-parcela-design.md)) não muda: a data só gera aviso. Com a data
  preenchida desde a abertura, **o aviso pode aparecer logo ao abrir**, quando hoje cai em
  outra fatura — ao lançar uma compra de cartão feita depois do fechamento, por exemplo, ou ao
  lançar com a tela num mês passado. É o aviso fazendo o trabalho dele, não ruído: ele diz para
  qual fatura a data aponta, e a pessoa escolhe.

### 2.3 Vírgula de app de banco

Um campo de valor único, usado nos **três** lugares onde se digita dinheiro: o *Valor* do
painel de lançamento, o *Valor por mês* da recorrente e o *valor real do extrato* na
conferência da fatura. O terceiro não foi pedido; entra para os três campos de dinheiro se
comportarem igual.

**Digitar.** Os dígitos entram pela direita, preenchendo os centavos:

| Teclas | Campo mostra |
|---|---|
| `5` | `0,05` |
| `5` `0` | `0,50` |
| `5` `0` `0` `0` | `50,00` |
| `1` `2` `3` `4` `5` `6` | `1.234,56` |
| `Backspace` em `50,00` | `5,00` |
| apagar tudo | campo vazio, com o `0,00` de placeholder |

- **Campo vazio fica vazio**, e não `0,00`: o `required` do formulário continua barrando o
  envio sem valor.
- **Qualquer caractere que não seja dígito é ignorado**, inclusive vírgula e ponto
  digitados por hábito. A regra é derivar o valor dos dígitos do texto inteiro a cada mudança,
  e não interpretar teclas: assim funciona igual em teclado físico, teclado de celular e
  edição no meio do texto.
- **No máximo nove dígitos** (R$ 9.999.999,99). Dígitos além disso são ignorados.

**Sinal.** No lançamento, um `-` digitado em qualquer ponto **inverte o sinal**, para os
estornos continuarem possíveis (regras, seção 7). Dois `-` voltam ao positivo; apagar o `-` do
começo também. Na recorrente o `-` é ignorado, porque o servidor já recusa valor menor ou igual
a zero ali. Na conferência da fatura o `-` vale, como no lançamento: o servidor aceita, e uma
fatura com saldo credor existe.

**Colar.** Colar não segue a regra dos dígitos: `R$ 65` colado viraria `0,65`. O texto colado
passa por `reaisParaCentavos`, o leitor que já existe, e `1.025,51`, `R$ 65` e `-100,00` entram
certos. **Se o leitor recusar** — `1.234`, que pode ser mil ou um real e vinte e três —, a
colagem é ignorada e o campo fica como estava. É a mesma razão do leitor: um ponto de decimal
colado de um extrato não pode virar, em silêncio, um valor cem vezes maior ou menor.

**Enviar.** O campo continua com `name="valor"` (e `valorReal` na conferência) e o texto
formatado, `50,00` ou `-50,00`, que o `reaisParaCentavos` de cada formulário já lê. **Nada muda
no envio nem no servidor.**

### 2.4 Check de conferido

Uma caixinha no começo de cada linha da grade, para ir riscando o que já foi lançado enquanto
se confere o extrato.

- **Linha marcada fica apagada, com a descrição e o valor riscados.** As ações da linha
  continuam funcionando.
- **Não muda número nenhum**: subtotal da seção, Resumo e conferência da fatura ignoram a
  marca.
- **Fica guardada no navegador** (`localStorage`), para não sumir ao recarregar a página ou
  ao salvar outro lançamento no meio da conferência. Não vai para o banco, e cada navegador tem
  as suas marcas — o casal lança junto, na mesma mesa ([`decisoes.md`](../decisoes.md), *A tela
  de resolução de conflito não será construída*).
- **A marca é do lançamento e do número da parcela**, e não do id da parcela: editar a linha no
  lugar regera as parcelas com ids novos, e a marca tem que sobreviver a isso. Uma edição que
  divide a compra cria lançamento novo para o pedaço editado, e a marca daquele pedaço se perde
  — caso raro, e desmarcado é o estado seguro.
- **Desmarcar é clicar de novo.** Não há "limpar tudo": o pedido é explícito em não querer
  fluxo novo.
- **Lida depois de montar, nunca durante a renderização.** O servidor não conhece o
  `localStorage`; ler na renderização faria o HTML do cliente divergir do servidor — o erro de
  hidratação da armadilha 22 de [`arquitetura.md`](../arquitetura.md). As marcas aparecem um
  instante depois da grade, e isso é aceitável.
- **Navegador que recusa armazenamento** (janela anônima, cota cheia): as marcas funcionam
  enquanto a página está aberta, e somem ao recarregar. Nenhum erro aparece.

O armazenamento é uma chave por competência, `lancardespesas:conferidos:AAAA-MM`, com a lista de
marcas daquele mês. Marcas de meses antigos não são limpas: são poucos bytes por mês.

## 3. Onde mora no código

| Peça | Onde |
|---|---|
| Ler a digitação e formatar o valor digitado | `src/domain/money.ts`, funções puras, com teste |
| O campo de valor | `src/components/ui/campo-valor.tsx`, novo, usado pelo painel, pela recorrente e pela conferência |
| Hoje no fuso | `src/app/competencia-atual.ts` passa a expor também a data de hoje; a página do Despesas a calcula e passa à grade, que a entrega ao painel |
| Alternar e serializar as marcas | `src/components/despesas/conferidos.ts`, funções puras com teste ao lado, mais o hook que fala com o `localStorage` |
| A caixinha e o riscado | `grade-lancamentos.tsx` (cabeçalho) e `secao-pessoa.tsx` (linha) |

**A data de hoje vem do servidor**, e não do relógio do navegador: assim o único lugar que toca
o relógio continua sendo `competencia-atual.ts`, e o painel não corre risco de divergir na
hidratação.

## 4. Testes

- **Vitest**, sem banco: a regra dos dígitos (as linhas da tabela de 2.3, o limite de nove
  dígitos, o sinal com um e com dois `-`, o `-` ignorado quando o campo não aceita negativo) e
  a serialização das marcas (marcar, desmarcar, ler lista malformada como vazia).
- **Na tela, pelo usuário:** um passo novo em [`verificacao-visual.md`](../verificacao-visual.md)
  — o Despesas exige login com Google, que os agentes não fazem.

## 5. Publicação

Sem migration e sem mudança no servidor: o merge e o push bastam. O *instant rollback* da
Vercel continua proibido pelo motivo da trava por parcela, e não por este trabalho.

## 6. Fora deste documento

- **Dividir um lançamento entre vários terceiros** — design próprio, a seguir.
- Marca de conferido compartilhada entre os dois, no banco — descartada pelo usuário.
- Botão de limpar todas as marcas — descartado pelo usuário: nada de fluxo novo.
