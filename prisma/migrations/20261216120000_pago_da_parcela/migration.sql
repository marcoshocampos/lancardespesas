-- Bloco C: a marca de pago, por parcela, so em conta EXTERNA.
-- O passado Externo nasce pago; dezembro de 2026 em diante, a pagar.
ALTER TABLE "Parcela" ADD COLUMN "pago" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Parcela" p
SET "pago" = true
FROM "Lancamento" l
JOIN "Conta" c ON c."id" = l."contaId"
WHERE p."lancamentoId" = l."id"
  AND c."tipo" = 'EXTERNA'
  AND p."competencia" < '2026-12';
