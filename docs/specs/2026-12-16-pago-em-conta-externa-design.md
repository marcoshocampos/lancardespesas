# Pago em lançamento de conta Externa — documento de design

Data: 2026-12-16. O bloco C da segunda lista de melhorias pedidas pelo usuário depois de usar o
sistema (a ordem dos blocos está na seção 1 de
[`2026-12-16-recorrentes-por-pessoa-e-desmarcar-design.md`](2026-12-16-recorrentes-por-pessoa-e-desmarcar-design.md)).
O pedido 3: marcar lançamento de conta Externa como **pago**, gravado no banco, útil só para a
conta Externa. É o *pedido 6* da primeira lista, que esperava "esclarecer o que ele marca".

Hoje nada marca um lançamento como pago. A caixinha de conferido fica no navegador de quem clicou
(regras, seção 14), e o meio de pagamento existe no banco mas o formulário não o preenche — e,
preenchido, diria *como*, não *se*. O pago novo mora no banco, e a Nardy e o Nick veem a mesma
marca.

**Toca o banco**: uma coluna nova, com migration, e uma gravação nova com lock otimista. Na tela,
o lápis e a lixeira de cada linha do Despesas dão lugar a um menu ⋯.

## 1. Decisões tomadas com o usuário

| Pergunta | Escolha |
|---|---|
| O que a marca cobre | **A parcela de cada mês**, como o *Recebido* do A receber. Num boleto parcelado, pagar outubro não marca novembro |
| O que já está lançado | **A migration marca como pagas as parcelas Externas de competência anterior a `2026-12`**; dezembro em diante nasce desmarcado |
| Onde se troca a marca | **Num menu ⋯ novo**, com *Editar*, *Marcar como pago* e *Excluir*. O selo na linha só mostra o estado. O menu substitui o lápis e a lixeira em todas as linhas |
| Com que marca nasce um lançamento | **Sempre *a pagar***: pelo formulário, pelas Recorrentes, parcelado ou não |
| Total do que falta pagar | **Nenhum**: só o selo em cada linha |

A primeira proposta de onde trocar a marca citava um menu ⋯ que não existia — as ações da linha
eram dois ícones soltos, o lápis e a lixeira. Corrigido isso, o usuário escolheu criar o menu de
verdade, e não um terceiro ícone ao lado dos dois.

## 2. A marca

- **Coluna nova `Parcela.pago`**, `Boolean` com padrão `false`. É da parcela, como
  `reembolsoRecebido`: cada mês tem a sua.
- **Só existe em conta Externa.** Em linha de cartão o menu não oferece a troca e não há selo; o
  servidor recusa a marca em lançamento de cartão. No cartão quem se paga é a fatura, e não cada
  compra.
- **Todo lançamento nasce *a pagar***: o do formulário, o gerado pelas Recorrentes, o parcelado.
- **Compra dividida:** a marca é da parcela, e as linhas das partes daquela parcela mostram todas a
  mesma marca. Marcar numa marca todas, porque o pagamento foi um só.
- **Não muda número nenhum.** A despesa conta igual nos dois estados, no Despesas, no Resumo e
  nos gráficos. Não há total do que falta pagar.
- **É independente do conferido.** A marca de conferido continua no navegador, e uma linha pode
  estar conferida e a pagar, ou paga e não conferida.

## 3. A migration

`prisma/migrations/20261216120000_pago_da_parcela/migration.sql`, só de adição:

```sql
ALTER TABLE "Parcela" ADD COLUMN "pago" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Parcela" p
SET "pago" = true
FROM "Lancamento" l
JOIN "Conta" c ON c."id" = l."contaId"
WHERE p."lancamentoId" = l."id"
  AND c."tipo" = 'EXTERNA'
  AND p."competencia" < '2026-12';
```

- **O corte é fixo em `2026-12`**, o mês da decisão. Se a migration for aplicada em janeiro,
  dezembro continua *a pagar*, e quem já pagou marca.
- **Inclui o que está na lixeira e as parcelas canceladas**: restaurar um lançamento antigo o
  traz já pago, e a parcela cancelada não aparece em lugar nenhum.
- **É uma gravação em produção.** Vai pelo `migrate deploy` com a palavra do usuário, antes do
  push (armadilha 23 de [`arquitetura.md`](../arquitetura.md)). Depois dele, uma consulta só de
  leitura conta as parcelas Externas pagas e as a pagar, por competência, para conferir o corte.

**O limite na volta.** O código antigo não conhece a coluna: ao editar um lançamento Externo, ele
apaga e regera as parcelas, e as regeradas nascem `false`. Entre o `migrate deploy` e o push, ou
depois de um *instant rollback* da Vercel, **ninguém edita lançamento de conta Externa**. Criar e
excluir continuam seguros.

## 4. A gravação

- **`marcarPago(id, versao, numero, pago)`**, em `src/server/repositorios/lancamento.ts`, chamada
  pela ação `acaoMarcarPago` em `src/server/actions/lancamento.ts`. Segue `marcarReembolso`:
  - **lock otimista**: incrementa a `versao` do lançamento com `WHERE versao = ?`; versão diferente,
    ou lançamento na lixeira, é `CONFLITO`, com o lançamento atual;
  - **lançamento de cartão** é recusado com o motivo novo `NAO_E_EXTERNA`, como `NAO_E_REEMBOLSO`
    recusa marcar recebido no que não é reembolso;
  - número de parcela que não existe é erro, como lá;
  - devolve a `versao` nova, para a tela mandar a certa no clique seguinte;
  - revalida `/despesas`.
- **Não consulta trava.** A trava é da fatura, e conta Externa não tem fatura.
- **Editar preserva o pago de cada parcela pelo número**, como já preserva `cancelada` e o
  recebido: na edição no lugar e na que divide a compra por alcance. O pedaço que se separa sem
  ser editado já leva as próprias parcelas, com a coluna junto (`separar` só troca o
  `lancamentoId` delas). Corrigir a descrição não faz uma conta paga voltar a *a pagar*.
- **Trocar a conta muda a marca:** para cartão, o pago de todas as parcelas regeradas é apagado;
  de cartão para Externa, elas nascem *a pagar*.
- **Excluir e restaurar preservam a marca**: a parcela não é apagada de verdade (invariante 6).

## 5. A tela

### O selo

Ao lado da descrição, só nas linhas de conta Externa, no lugar dos selos que já existem
(*a receber*, *parte de R$ X*):

```
05/12  Conta de luz   (a pagar)     Moradia        R$ 180,00
10/12  Condomínio     [pago]        Moradia        R$ 650,00
12/12  Compra no C6                 Mercado        R$  90,00      ← cartão: sem selo
```

- ***pago*** em verde, com o fundo e a tinta de positivo.
- ***a pagar*** só com contorno, em cinza, como o *parte de R$ X*. Não em âmbar: âmbar é o
  *a receber*, e uma linha Externa de reembolso mostra os dois selos juntos.
- O selo **não é clicável**. A troca é pelo menu.

### O menu ⋯

- **Substitui o lápis e a lixeira em todas as linhas** do Despesas, de cartão e Externas. Aparece
  como eles apareciam: ao passar o mouse na linha ou ao chegar nele pelo teclado, e fica visível
  enquanto o menu está aberto. O nome acessível do botão é *Ações de ‹descrição›*.
- **Os itens**, nesta ordem:
  1. *Editar* — abre o mesmo painel de hoje;
  2. *Marcar como pago* ou *Marcar como a pagar*, conforme o estado — **só nas linhas Externas**;
  3. um separador, e *Excluir*, em vermelho — abre o mesmo diálogo de hoje, com a escolha de
     alcance.
- **Ao fechar o painel de edição, o foco volta ao ⋯** da linha, como voltava ao lápis.
- **A marca muda na hora**, sem esperar o servidor, como o interruptor do *Recebido*. Se o
  servidor recusar (`CONFLITO` ou falha), volta atrás e avisa por `toast`.
- **Numa compra dividida**, a troca numa parte vale para a parcela; as outras partes da mesma
  parcela mostram o estado novo quando a página recarrega com o `revalidatePath`.

## 6. Onde mora no código

| Peça | Onde |
|---|---|
| A coluna | `prisma/schema.prisma` (`Parcela.pago`) e a migration da seção 3 |
| Marcar | `marcarPago` em `repositorios/lancamento.ts`, e `acaoMarcarPago` em `actions/lancamento.ts` |
| Preservar na edição | `marcasDe` e `gravarParcelas` em `repositorios/lancamento.ts`: um conjunto `pagos` ao lado de `cancelados`, gravado só quando a conta nova é Externa. `separar` não muda: ele move as parcelas, e a coluna vai junto |
| A leitura | `carregarLinhasDaGrade` em `repositorios/resumo.ts`: `LinhaGrade` ganha `pago: boolean \| null`, `null` em linha de cartão |
| O menu | `src/components/ui/dropdown-menu.tsx`, novo, no padrão shadcn, sobre o `radix-ui` que já está instalado — nada é baixado |
| O selo e o menu na linha | `AcoesLinha` e `LinhaDaSecao` em `despesas/secao-pessoa.tsx` |
| Excluir pelo menu | `despesas/dialogo-exclusao.tsx`: o diálogo passa a abrir pelo item do menu, com o `aberto` vindo de fora, em vez do próprio botão |

O id que o painel usa para devolver o foco (`idBotaoEditar`) passa do lápis para o ⋯.

## 7. Testes

- **Banco** (`npm run test:banco`), num arquivo novo `repositorios/pago.test.ts`:
  - marcar e desmarcar uma parcela, e a `versao` sobe;
  - lançamento de cartão é recusado com `NAO_E_EXTERNA`, sem mudar nada;
  - versão velha e lançamento na lixeira dão `CONFLITO`;
  - editar a descrição preserva o pago de cada parcela;
  - editar *esta e as seguintes* num parcelado preserva o pago dos dois pedaços;
  - trocar a conta para cartão apaga o pago; trocar de cartão para Externa nasce *a pagar*;
  - lançamento novo e lançamento gerado pela recorrente nascem *a pagar*;
  - compra dividida: uma marca só, e a leitura da grade mostra a mesma em todas as partes;
  - a leitura da grade traz `pago` nas linhas Externas e `null` nas de cartão.
- **Sem banco** (`npm test`): nada novo de regra pura; o `docs-api.test.ts` cobra a entrada dos
  exports novos.
- **Na tela, pelo usuário:** o Passo 20 novo em [`verificacao-visual.md`](../verificacao-visual.md).

## 8. Documentos que mudam

| Documento | O que muda |
|---|---|
| [`regras-de-negocio.md`](../regras-de-negocio.md) | Seção nova, *17. Pago em conta Externa*; a seção 14 cita que o conferido é independente do pago |
| [`decisoes.md`](../decisoes.md) | Entrada nova: o pago é da parcela, nasce *a pagar*, a migration marca o passado, e o menu ⋯ substitui o lápis e a lixeira |
| [`arquitetura.md`](../arquitetura.md) | `dropdown-menu` na lista das primitivas de `ui/`; as linhas de `secao-pessoa.tsx` e `dialogo-exclusao.tsx`; o limite na volta da migration na armadilha 23 |
| [`api/servidor.md`](../api/servidor.md) | `marcarPago`, `acaoMarcarPago`, `NAO_E_EXTERNA` e `LinhaGrade.pago` |
| [`api/componentes.md`](../api/componentes.md) | O menu e o selo em `despesas/secao-pessoa.tsx`, e o diálogo aberto pelo menu. As primitivas de `ui/` ficam fora desse arquivo, como as outras |
| [`verificacao-visual.md`](../verificacao-visual.md) | Passo 20 — Pago em conta Externa e o menu ⋯ |
| [`estado.md`](../estado.md) | O bloco C entregue, a migration, as contagens |
| [`CLAUDE.md`](../../CLAUDE.md) e `README.md` | Esta spec na tabela de documentos, e as contagens |

## 9. Publicação

1. Os testes de banco passam com a migration aplicada no banco de teste (o runner faz isso).
2. **Com a palavra do usuário**, `migrate deploy` em produção, e a consulta de conferência da seção 3.
3. Merge e push logo em seguida, para a janela do código velho com o banco novo ser curta. Nela,
   ninguém edita lançamento Externo.
4. O usuário faz o Passo 20 em produção.

## 10. Fora deste documento

- **Total do que falta pagar**, no Despesas ou no Resumo — descartado pelo usuário; dá para
  acrescentar depois.
- **Filtro *só a pagar*** — não pedido.
- **Data do pagamento** — não guardada, como a do recebimento (decisões, *A seção "A receber" não
  guarda data*).
- **Pago em cartão, ou fatura paga** — fora do pedido: o usuário quer o pago só na conta Externa.
- **A caixinha *Já pago* no formulário**, e **nascer pago pelo formulário** — descartadas pelo
  usuário: tudo nasce *a pagar*.
- **O meio de pagamento no formulário** — não pedido; existe no banco e continua sem tela.
- **Um terceiro ícone ao lado do lápis e da lixeira**, e **a troca no painel de edição** —
  alternativas descartadas pelo usuário.
- **O selo nos resultados da busca e no Resumo** — não pedido.
- **Exportar o Despesas em PDF e Excel** — o próximo trabalho, depois deste bloco.
