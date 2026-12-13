-- Bloco 3: so acrescenta. Vai para producao antes do push (armadilha 23);
-- o codigo no ar nessa janela nao conhece as partes e nao cria nenhuma.
-- CreateEnum
CREATE TYPE "DestinoDaParte" AS ENUM ('MEMBRO', 'CONJUNTO', 'TERCEIRO');

-- CreateTable
CREATE TABLE "ParteDoLancamento" (
    "id" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "destino" "DestinoDaParte" NOT NULL,
    "lancamentoId" TEXT NOT NULL,
    "membroId" TEXT,
    "terceiroId" TEXT,

    CONSTRAINT "ParteDoLancamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParteRecebida" (
    "numero" INTEGER NOT NULL,
    "parteId" TEXT NOT NULL,

    CONSTRAINT "ParteRecebida_pkey" PRIMARY KEY ("parteId","numero")
);

-- CreateIndex
CREATE INDEX "ParteDoLancamento_terceiroId_idx" ON "ParteDoLancamento"("terceiroId");

-- CreateIndex
CREATE UNIQUE INDEX "ParteDoLancamento_lancamentoId_ordem_key" ON "ParteDoLancamento"("lancamentoId", "ordem");

-- AddForeignKey
ALTER TABLE "ParteDoLancamento" ADD CONSTRAINT "ParteDoLancamento_lancamentoId_fkey" FOREIGN KEY ("lancamentoId") REFERENCES "Lancamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParteDoLancamento" ADD CONSTRAINT "ParteDoLancamento_membroId_fkey" FOREIGN KEY ("membroId") REFERENCES "Membro"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParteDoLancamento" ADD CONSTRAINT "ParteDoLancamento_terceiroId_fkey" FOREIGN KEY ("terceiroId") REFERENCES "Terceiro"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParteRecebida" ADD CONSTRAINT "ParteRecebida_parteId_fkey" FOREIGN KEY ("parteId") REFERENCES "ParteDoLancamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

