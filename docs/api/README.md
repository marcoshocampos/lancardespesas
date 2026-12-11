# Documentação de API

O contrato de cada módulo, e o porquê que é só dele. O código tem poucos comentários de
propósito: o que antes morava neles mora aqui.

| Arquivo | Cobre |
|---|---|
| [`dominio.md`](dominio.md) | `src/domain/`: as regras de cálculo, puras |
| [`servidor.md`](servidor.md) | O modelo de dados, a infraestrutura, os repositórios e as actions de `src/server/` |
| [`componentes.md`](componentes.md) | `src/components/`, menos as primitivas do shadcn em `ui/` |
| [`app.md`](app.md) | As rotas de `src/app/` e o `src/middleware.ts` |
| [`scripts.md`](scripts.md) | `scripts/`, `prisma/seed.ts` e os arquivos de configuração da raiz |

O mapa das camadas e as armadilhas que já morderam estão em
[`arquitetura.md`](../arquitetura.md); o porquê das escolhas estruturais, em
[`decisoes.md`](../decisoes.md); o comportamento, em
[`regras-de-negocio.md`](../regras-de-negocio.md). Este diretório aponta para eles em vez de
repeti-los.

## Uma entrada

Cada módulo é uma seção `##` com o caminho do arquivo relativo à raiz da camada. A âncora segue
a regra do GitHub — minúsculas, sem pontuação, espaço vira hífen — e é ela que um comentário do
código cita: `## divisao.ts` vira `dominio.md#divisaots`.

Em domínio e servidor, toda função exportada tem uma entrada `###` com a assinatura, e só as
linhas que se aplicam:

- **Regra** — o comportamento que quem chama precisa saber e que a assinatura não diz.
- **Por quê** — o motivo, quando é desta função. Se ele já mora num dos documentos acima, a
  linha é um link.
- **Lança / Recusa** — quando lança, e que `{ ok: false, motivo }` devolve.

Tipo com significado próprio ganha entrada; os demais entram numa linha `Tipos:` do módulo,
cada nome entre crases. Constante exportada também, com o porquê do valor quando ele tem um.

Em componentes e app, a entrada é por componente ou rota: o que recebe, o que faz que não é
óbvio pela tela, e com quem conversa.

**Todo export de `src/domain/` e `src/server/` tem que aparecer aqui entre crases.**
[`scripts/docs-api.test.ts`](../../scripts/docs-api.test.ts) cobra isso no `npm test`. Ele
confere que a entrada existe, não que o texto está certo: mudou o contrato, mude a entrada.
