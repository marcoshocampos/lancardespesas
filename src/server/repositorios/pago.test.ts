import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import {
  criarLancamento,
  editarLancamento,
  excluirLancamento,
  marcarPago,
  type EntradaLancamento,
} from './lancamento';
import { criarRecorrente, lancarRecorrentes } from './recorrente';
import { carregarLinhasDaGrade } from './resumo';

// Apaga dado do banco apontado: so roda pelo npm run test:banco, nunca com TESTE_DESTRUTIVO=1 a mao.
const podeDestruir = process.env.TESTE_DESTRUTIVO === '1';

describe.skipIf(!podeDestruir)('pago em conta externa', () => {
  let categoriaId: string;
  let membroA: string;
  let membroB: string;
  let bancoLiberado = false;

  async function exigirBancoLivre(): Promise<void> {
    const existentes = await prisma.lancamento.count();
    if (existentes > 0) {
      throw new Error(
        `Banco tem ${existentes} lancamento(s) — recuso rodar TESTE_DESTRUTIVO aqui. ` +
          'Aponte DATABASE_URL para um banco vazio.',
      );
    }
    bancoLiberado = true;
  }

  async function limpar(): Promise<void> {
    if (!bancoLiberado) {
      throw new Error('limpar() chamada sem exigirBancoLivre() ter passado — nao apago nada.');
    }
    await prisma.parteRecebida.deleteMany();
    await prisma.parteDoLancamento.deleteMany();
    await prisma.parcela.deleteMany();
    await prisma.rateio.deleteMany();
    await prisma.lancamento.deleteMany();
    await prisma.recorrente.deleteMany();
    await prisma.terceiro.deleteMany();
    await prisma.fatura.deleteMany();
  }

  beforeAll(async () => {
    await exigirBancoLivre();
    categoriaId = (await prisma.categoria.findFirstOrThrow()).id;
    const [a, b] = await prisma.membro.findMany({ where: { ativo: true }, orderBy: { criadoEm: 'asc' } });
    if (!a || !b) throw new Error('Preciso de dois membros ativos para estes testes.');
    membroA = a.id;
    membroB = b.id;
  });

  beforeEach(async () => {
    await limpar();
  });

  afterAll(async () => {
    await limpar();
  });

  const entrada = (): EntradaLancamento => ({
    descricao: 'conta de luz',
    valorCentavos: 18000,
    origemValor: 'POR_PARCELA',
    dataCompra: '2026-08-10',
    numeroParcelas: 1,
    escopo: 'PESSOAL',
    contaId: 'conta-externa',
    categoriaId,
    membroId: membroA,
  });

  async function criarOk(dados: EntradaLancamento = entrada()): Promise<string> {
    const resultado = await criarLancamento(dados);
    if (!resultado.ok) throw new Error(`criarLancamento recusado: ${resultado.motivo}`);
    return resultado.id;
  }

  async function pagosDe(lancamentoId: string): Promise<boolean[]> {
    const parcelas = await prisma.parcela.findMany({
      where: { lancamentoId },
      orderBy: { numero: 'asc' },
      select: { pago: true },
    });
    return parcelas.map((p) => p.pago);
  }

  async function versaoDe(id: string): Promise<number> {
    return (await prisma.lancamento.findUniqueOrThrow({ where: { id } })).versao;
  }

  it('marca e desmarca a parcela, e a versao sobe', async () => {
    const id = await criarOk();

    expect(await marcarPago(id, 1, 1, true)).toEqual({ ok: true, versao: 2 });
    expect(await pagosDe(id)).toEqual([true]);

    expect(await marcarPago(id, 2, 1, false)).toEqual({ ok: true, versao: 3 });
    expect(await pagosDe(id)).toEqual([false]);
  });

  it('num parcelado, marca so a parcela do numero', async () => {
    const id = await criarOk({ ...entrada(), numeroParcelas: 3 });

    await marcarPago(id, 1, 2, true);

    expect(await pagosDe(id)).toEqual([false, true, false]);
  });

  it('recusa lancamento de cartao sem mudar nada', async () => {
    const id = await criarOk({ ...entrada(), contaId: 'conta-c6' });

    expect(await marcarPago(id, 1, 1, true)).toEqual({ ok: false, motivo: 'NAO_E_EXTERNA' });
    expect(await versaoDe(id)).toBe(1);
    expect(await pagosDe(id)).toEqual([false]);
  });

  it('versao velha e conflito, e a marca fica', async () => {
    const id = await criarOk();
    await marcarPago(id, 1, 1, true);

    const resultado = await marcarPago(id, 1, 1, false);

    expect(!resultado.ok && resultado.motivo).toBe('CONFLITO');
    expect(await pagosDe(id)).toEqual([true]);
  });

  it('lancamento na lixeira e conflito', async () => {
    const id = await criarOk();
    expect((await excluirLancamento(id, 1)).ok).toBe(true);

    const resultado = await marcarPago(id, await versaoDe(id), 1, true);

    expect(!resultado.ok && resultado.motivo).toBe('CONFLITO');
    expect(await pagosDe(id)).toEqual([false]);
  });

  it('parcela que nao existe lanca, e a versao nao se gasta', async () => {
    const id = await criarOk();

    await expect(marcarPago(id, 1, 9, true)).rejects.toThrow('nao tem parcela 9');
    expect(await versaoDe(id)).toBe(1);
  });

  it('nasce a pagar, pelo formulario e pela recorrente', async () => {
    const avulso = await criarOk({ ...entrada(), numeroParcelas: 2 });
    expect(await pagosDe(avulso)).toEqual([false, false]);

    await criarRecorrente({
      descricao: 'internet',
      valorCentavos: 12000,
      escopo: 'PESSOAL',
      membroId: membroA,
      contaId: 'conta-externa',
      categoriaId,
      diaDoMes: 5,
      competenciaInicio: '2026-08',
    });
    expect((await lancarRecorrentes('2026-08')).lancadas).toBe(1);
    const gerado = await prisma.lancamento.findFirstOrThrow({ where: { recorrenteId: { not: null } } });
    expect(await pagosDe(gerado.id)).toEqual([false]);
  });

  it('editar a descricao preserva o pago de cada parcela', async () => {
    const id = await criarOk({ ...entrada(), numeroParcelas: 3 });
    await marcarPago(id, 1, 1, true);
    await marcarPago(id, 2, 3, true);

    const editado = await editarLancamento(id, 3, { ...entrada(), numeroParcelas: 3, descricao: 'luz' });

    expect(editado.ok).toBe(true);
    expect(await pagosDe(id)).toEqual([true, false, true]);
  });

  it('editar esta e as seguintes preserva o pago dos dois pedacos', async () => {
    const id = await criarOk({ ...entrada(), numeroParcelas: 3 });
    await marcarPago(id, 1, 1, true);
    await marcarPago(id, 2, 3, true);

    const editado = await editarLancamento(
      id,
      3,
      { ...entrada(), numeroParcelas: 3, descricao: 'luz' },
      'ESTA_E_SEGUINTES',
      2,
    );

    expect(editado.ok).toBe(true);
    const parcelas = await prisma.parcela.findMany({
      orderBy: { numero: 'asc' },
      select: { numero: true, pago: true, lancamentoId: true },
    });
    expect(parcelas.map((p) => [p.numero, p.pago])).toEqual([
      [1, true],
      [2, false],
      [3, true],
    ]);
    expect(parcelas[0]?.lancamentoId).toBe(id);
    expect(parcelas[2]?.lancamentoId).not.toBe(id);
  });

  it('trocar a conta para cartao apaga o pago', async () => {
    const id = await criarOk({ ...entrada(), numeroParcelas: 2 });
    await marcarPago(id, 1, 1, true);

    const editado = await editarLancamento(id, 2, { ...entrada(), numeroParcelas: 2, contaId: 'conta-c6' });

    expect(editado.ok).toBe(true);
    expect(await pagosDe(id)).toEqual([false, false]);
  });

  it('de cartao para Externa, nasce a pagar', async () => {
    const id = await criarOk({ ...entrada(), contaId: 'conta-c6' });

    const editado = await editarLancamento(id, 1, entrada());

    expect(editado.ok).toBe(true);
    expect(await pagosDe(id)).toEqual([false]);
  });

  it('compra dividida: uma marca so, e a grade a mostra em todas as partes', async () => {
    const id = await criarOk({
      ...entrada(),
      valorCentavos: 30000,
      partes: [
        { destino: 'MEMBRO', membroId: membroA, valorCentavos: 21000 },
        { destino: 'MEMBRO', membroId: membroB, valorCentavos: 9000 },
      ],
    });

    expect(await marcarPago(id, 1, 1, true)).toEqual({ ok: true, versao: 2 });

    const linhas = (await carregarLinhasDaGrade('2026-08')).filter((l) => l.lancamentoId === id);
    expect(linhas).toHaveLength(2);
    expect(linhas.map((l) => l.pago)).toEqual([true, true]);
  });

  it('a grade traz o pago na Externa e null no cartao', async () => {
    const externa = await criarOk();
    const cartao = await criarOk({ ...entrada(), descricao: 'mercado', contaId: 'conta-c6' });
    await marcarPago(externa, 1, 1, true);

    const daExterna = (await carregarLinhasDaGrade('2026-08')).find((l) => l.lancamentoId === externa);
    expect(daExterna?.pago).toBe(true);

    const { competencia } = await prisma.parcela.findFirstOrThrow({ where: { lancamentoId: cartao } });
    const doCartao = (await carregarLinhasDaGrade(competencia)).find((l) => l.lancamentoId === cartao);
    expect(doCartao?.pago).toBeNull();
  });
});
