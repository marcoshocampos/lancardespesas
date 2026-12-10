-- O terceiro deixa de ser texto livre e vira cadastro
-- (docs/specs/2026-12-09-terceiros-como-cadastro-design.md). So de adicao: o
-- codigo de antes continua lendo e gravando "devedorNome", que fica (armadilha 23).

-- AlterTable
ALTER TABLE "Lancamento" ADD COLUMN     "terceiroId" TEXT;

-- CreateTable
CREATE TABLE "Terceiro" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "arquivado" BOOLEAN NOT NULL DEFAULT false,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Terceiro_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Terceiro_chave_key" ON "Terceiro"("chave");

-- CreateIndex
CREATE INDEX "Lancamento_terceiroId_idx" ON "Lancamento"("terceiroId");

-- AddForeignKey
ALTER TABLE "Lancamento" ADD CONSTRAINT "Lancamento_terceiroId_fkey" FOREIGN KEY ("terceiroId") REFERENCES "Terceiro"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A chave do terceiro, a mesma regra de `chaveDoTerceiro` (src/domain/terceiro.ts):
-- espacos reduzidos a um e aparados, sem acento (NFD sem as marcas combinantes)
-- e em minusculas. Um teste de banco compara as duas.
CREATE FUNCTION chave_terceiro(nome TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE
AS $$
  SELECT lower(
    regexp_replace(
      normalize(btrim(regexp_replace(coalesce(nome, ''), '[\s\u00a0]+', ' ', 'g')), NFD),
      '[\u0300-\u036f]', '', 'g'
    )
  )
$$;

-- Liga os reembolsos com nome e sem terceiro: cria um terceiro por chave que
-- ainda nao tem, com a grafia mais usada (no empate, a do lancamento mais
-- antigo), e aponta cada lancamento para o terceiro da sua chave. Inclui os da
-- lixeira. Devolve quantos lancamentos ligou. A migration do bloco 3 chama de
-- novo antes de apagar "devedorNome", para o que o codigo velho gravou na janela.
CREATE FUNCTION ligar_terceiros() RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  ligados integer;
BEGIN
  INSERT INTO "Terceiro" ("id", "nome", "chave")
  SELECT gen_random_uuid()::text, grafia, chave
  FROM (
    SELECT
      chave,
      grafia,
      row_number() OVER (PARTITION BY chave ORDER BY usos DESC, primeiro ASC, grafia ASC) AS ordem
    FROM (
      SELECT
        chave_terceiro(l."devedorNome") AS chave,
        btrim(regexp_replace(l."devedorNome", '[\s\u00a0]+', ' ', 'g')) AS grafia,
        count(*) AS usos,
        min(l."criadoEm") AS primeiro
      FROM "Lancamento" AS l
      WHERE l."statusReembolso" IS NOT NULL
        AND l."terceiroId" IS NULL
        AND chave_terceiro(l."devedorNome") <> ''
      GROUP BY 1, 2
    ) AS grafias
  ) AS escolhidas
  WHERE ordem = 1
  ON CONFLICT ("chave") DO NOTHING;

  UPDATE "Lancamento" AS l
  SET "terceiroId" = t."id"
  FROM "Terceiro" AS t
  WHERE l."statusReembolso" IS NOT NULL
    AND l."terceiroId" IS NULL
    AND t."chave" = chave_terceiro(l."devedorNome");

  GET DIAGNOSTICS ligados = ROW_COUNT;
  RETURN ligados;
END;
$$;

SELECT ligar_terceiros();
