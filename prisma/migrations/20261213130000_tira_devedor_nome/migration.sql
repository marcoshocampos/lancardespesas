-- Bloco 3, segunda migration: roda depois do push, quando nenhum codigo no ar grava a coluna.
-- Liga uma ultima vez o que o codigo do bloco 1, numa volta pela Vercel, gravou so com o texto.
SELECT ligar_terceiros();

ALTER TABLE "Lancamento" DROP COLUMN "devedorNome";

DROP FUNCTION ligar_terceiros();
DROP FUNCTION chave_terceiro(TEXT);
