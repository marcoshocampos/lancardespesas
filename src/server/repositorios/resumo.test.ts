import { afterEach, describe, expect, it } from 'vitest';
import { criarLancamento, type EntradaLancamento } from './lancamento';
import { carregarParcelasDaCompetencia } from './resumo';
import { prisma } from '../db';

const podeDestruir = process.env.TESTE_DESTRUTIVO === '1';

describe.skipIf(!podeDestruir)('carregarParcelasDaCompetencia — sobra de centavos', () => {
  // 2099: competencia onde nunca havera dado real. Nao apaga nada alem do que criou.
  const COMPETENCIA_DE_TESTE = '2099-01';
  let lancamentoId: string | undefined;

  afterEach(async () => {
    if (lancamentoId) {
      await prisma.lancamento.delete({ where: { id: lancamentoId } }).catch(() => {});
      lancamentoId = undefined;
    }
  });

  it('da a sobra ao membro com absorveSobra=true, nao ao mais antigo por cadastro', async () => {
    const membros = await prisma.membro.findMany({ where: { ativo: true } });
    const comAbsorve = membros.find((m) => m.absorveSobra);
    const semAbsorve = membros.find((m) => !m.absorveSobra);
    if (!comAbsorve || !semAbsorve) {
      throw new Error(
        'Preciso de exatamente um membro com absorveSobra=true e outro com false para este teste.',
      );
    }

    const categoriaId = (await prisma.categoria.findFirstOrThrow()).id;

    const entrada: EntradaLancamento = {
      descricao: 'teste sobra de centavos (apagado ao final)',
      valorCentavos: 101,
      origemValor: 'POR_PARCELA',
      dataCompra: `${COMPETENCIA_DE_TESTE}-15`,
      numeroParcelas: 1,
      escopo: 'CONJUNTO',
      contaId: 'conta-externa',
      categoriaId,
    };

    const resultado = await criarLancamento(entrada);
    if (!resultado.ok) throw new Error('criarLancamento deveria ter sucedido');
    lancamentoId = resultado.id;

    const parcelas = await carregarParcelasDaCompetencia(COMPETENCIA_DE_TESTE);
    const parcela = parcelas.find((p) => p.escopo === 'CONJUNTO' && p.valorCentavos === 101);
    if (!parcela || parcela.escopo !== 'CONJUNTO' || !parcela.cotas) {
      throw new Error('Parcela de teste nao encontrada na competencia 2099-01');
    }
    const cotas = parcela.cotas;

    const cotaAbsorve = cotas.find((c) => c.membroId === comAbsorve.id);
    const cotaOutro = cotas.find((c) => c.membroId === semAbsorve.id);

    expect(cotaAbsorve?.valorCentavos).toBe(51);
    expect(cotaOutro?.valorCentavos).toBe(50);
  });
});
