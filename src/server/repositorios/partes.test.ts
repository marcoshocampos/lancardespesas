import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { chaveDoTerceiro } from '@/domain/terceiro';
import { prisma } from '../db';
import { buscarLancamentos } from './busca';
import { carregarParcelasParaGraficos } from './graficos';
import { criarLancamento, type EntradaLancamento } from './lancamento';
import { carregarLinhasDaGrade, carregarParcelasDaCompetencia, carregarReembolsosDaCompetencia } from './resumo';

// Apaga dado do banco apontado: so roda pelo npm run test:banco, nunca com TESTE_DESTRUTIVO=1 a mao.
const podeDestruir = process.env.TESTE_DESTRUTIVO === '1';

describe.skipIf(!podeDestruir)('compra dividida', () => {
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
    await prisma.terceiro.deleteMany();
    await prisma.fatura.deleteMany();
  }

  beforeAll(async () => {
    await exigirBancoLivre();
    categoriaId = (await prisma.categoria.findFirstOrThrow()).id;
    const membros = await prisma.membro.findMany({ where: { ativo: true }, orderBy: { criadoEm: 'asc' } });
    const [a, b] = membros;
    if (!a || !b) throw new Error('Preciso de dois membros ativos para estes testes.');
    membroA = a.id;
    membroB = b.id;
  });

  // Conferir o banco e uma vez, no beforeAll; limpar e sempre, no beforeEach. Junta-los reintroduz o bug.
  beforeEach(async () => {
    await limpar();
  });

  // O beforeEach so limpa antes de cada caso: sem este afterAll, o ultimo caso fica no banco.
  afterAll(async () => {
    await limpar();
  });

  const entrada = (): EntradaLancamento => ({
    descricao: 'jantar',
    valorCentavos: 30000,
    origemValor: 'POR_PARCELA',
    dataCompra: '2026-08-01',
    numeroParcelas: 1,
    escopo: 'PESSOAL',
    contaId: 'conta-c6',
    categoriaId,
    membroId: membroA,
  });

  async function criarOk(dados: EntradaLancamento = entrada()): Promise<string> {
    const resultado = await criarLancamento(dados);
    if (!resultado.ok) throw new Error(`criarLancamento recusado: ${resultado.motivo}`);
    return resultado.id;
  }

  type ParteDireta = { destino: 'MEMBRO' | 'CONJUNTO' | 'TERCEIRO'; valorCentavos: number; membroId?: string; terceiro?: string };

  // Grava as partes direto no banco, como a gravacao com partes (Tarefa 4) gravaria.
  async function dividirDireto(lancamentoId: string, partes: ParteDireta[]): Promise<string[]> {
    const ids: string[] = [];
    for (const [ordem, parte] of partes.entries()) {
      const terceiroId = parte.terceiro
        ? (
            await prisma.terceiro.upsert({
              where: { chave: chaveDoTerceiro(parte.terceiro) },
              create: { nome: parte.terceiro, chave: chaveDoTerceiro(parte.terceiro) },
              update: {},
            })
          ).id
        : null;
      const criada = await prisma.parteDoLancamento.create({
        data: {
          lancamentoId,
          ordem,
          valorCentavos: parte.valorCentavos,
          destino: parte.destino,
          membroId: parte.membroId ?? null,
          terceiroId,
        },
      });
      ids.push(criada.id);
    }
    const temConjunto = partes.some((p) => p.destino === 'CONJUNTO');
    if (temConjunto && (await prisma.rateio.count({ where: { lancamentoId } })) === 0) {
      await prisma.rateio.createMany({
        data: [membroA, membroB].map((membroId) => ({ lancamentoId, membroId, percentual: 50 })),
      });
    }
    return ids;
  }

  const JANTAR: ParteDireta[] = [
    { destino: 'CONJUNTO', valorCentavos: 10000 },
    { destino: 'TERCEIRO', valorCentavos: 10000, terceiro: 'Fulana' },
    { destino: 'TERCEIRO', valorCentavos: 10000, terceiro: 'Beltrana' },
  ];

  describe('leitura', () => {
    it('a grade mostra uma linha por parte, na fatia e na secao do destino', async () => {
      const id = await criarOk();
      await dividirDireto(id, [
        { destino: 'CONJUNTO', valorCentavos: 10000 },
        { destino: 'TERCEIRO', valorCentavos: 10000, terceiro: 'Fulana' },
        { destino: 'MEMBRO', valorCentavos: 10000, membroId: membroB },
      ]);

      const linhas = await carregarLinhasDaGrade('2026-08');

      expect(
        linhas.map((l) => ({
          escopo: l.escopo,
          membroId: l.membroId,
          valorCentavos: l.valorCentavos,
          ehReembolso: l.ehReembolso,
          terceiroNome: l.terceiroNome,
          parcelaValorCentavos: l.parcelaValorCentavos,
        })),
      ).toEqual([
        { escopo: 'CONJUNTO', membroId: null, valorCentavos: 10000, ehReembolso: false, terceiroNome: null, parcelaValorCentavos: 30000 },
        { escopo: 'PESSOAL', membroId: membroA, valorCentavos: 10000, ehReembolso: true, terceiroNome: 'Fulana', parcelaValorCentavos: 30000 },
        { escopo: 'PESSOAL', membroId: membroB, valorCentavos: 10000, ehReembolso: false, terceiroNome: null, parcelaValorCentavos: 30000 },
      ]);
      expect(new Set(linhas.map((l) => l.chaveDaLinha)).size).toBe(3);
      expect(linhas[0]?.divisao).toMatchObject({ escopo: 'PESSOAL', membroId: membroA });
      expect(linhas[0]?.divisao?.partes).toHaveLength(3);
      expect(linhas.map((l) => l.parte?.destino)).toEqual(['CONJUNTO', 'TERCEIRO', 'MEMBRO']);
    });

    it('a compra sem divisao continua uma linha so, com a chave de sempre', async () => {
      await criarOk();

      const [linha, ...resto] = await carregarLinhasDaGrade('2026-08');

      expect(resto).toHaveLength(0);
      expect(linha?.chaveDaLinha).toBe(linha?.parcelaId);
      expect(linha?.parte).toBeNull();
      expect(linha?.divisao).toBeNull();
      expect(linha?.parcelaValorCentavos).toBe(linha?.valorCentavos);
    });

    it('o Resumo recebe um item por parte, e as fatias somam a parcela', async () => {
      const id = await criarOk();
      await dividirDireto(id, JANTAR);

      const itens = await carregarParcelasDaCompetencia('2026-08');

      expect(itens).toHaveLength(3);
      expect(itens.reduce((soma, i) => soma + i.valorCentavos, 0)).toBe(30000);
      expect(itens.filter((i) => i.ehReembolso)).toHaveLength(2);
      expect(itens.find((i) => i.escopo === 'CONJUNTO')?.cotas).toHaveLength(2);
    });

    it('o A receber traz so as partes de terceiros, com a fatia e o recebido de cada uma', async () => {
      const id = await criarOk({ ...entrada(), numeroParcelas: 2 });
      const [, fulana] = await dividirDireto(id, [
        { destino: 'CONJUNTO', valorCentavos: 15000 },
        { destino: 'TERCEIRO', valorCentavos: 7500, terceiro: 'Fulana' },
        { destino: 'TERCEIRO', valorCentavos: 7500, terceiro: 'Beltrana' },
      ]);
      if (!fulana) throw new Error('parte da Fulana nao gravada');
      await prisma.parteRecebida.create({ data: { parteId: fulana, numero: 1 } });

      const linhas = await carregarReembolsosDaCompetencia('2026-08');

      expect(
        linhas.map((l) => ({
          terceiroNome: l.terceiroNome,
          valorCentavos: l.valorCentavos,
          recebido: l.recebido,
          numero: l.numero,
          parcelaValorCentavos: l.parcelaValorCentavos,
        })),
      ).toEqual([
        { terceiroNome: 'Fulana', valorCentavos: 7500, recebido: true, numero: 1, parcelaValorCentavos: 30000 },
        { terceiroNome: 'Beltrana', valorCentavos: 7500, recebido: false, numero: 1, parcelaValorCentavos: 30000 },
      ]);
      expect(linhas[0]?.parteId).toBe(fulana);
      expect(linhas[0]?.escopo).toBe('PESSOAL');
    });

    it('o reembolso sem divisao continua no A receber sem parte', async () => {
      await criarOk({ ...entrada(), ehReembolso: true, terceiroNome: 'Tia Cida' });

      const [linha] = await carregarReembolsosDaCompetencia('2026-08');

      expect(linha?.parteId).toBeNull();
      expect(linha?.valorCentavos).toBe(30000);
      expect(linha?.parcelaValorCentavos).toBe(30000);
    });

    it('a busca casa por qualquer terceiro da compra e mostra os dois nomes', async () => {
      const id = await criarOk();
      await dividirDireto(id, JANTAR);

      const resultado = await buscarLancamentos('beltrana', '2026-08');

      expect(resultado.total).toBe(1);
      expect(resultado.itens[0]?.terceiroNome).toBe('Fulana e Beltrana');
      expect(resultado.itens[0]?.ehReembolso).toBe(true);
    });

    it('os graficos contam so as partes do casal, e deixam fora a compra so de terceiros', async () => {
      const jantar = await criarOk();
      await dividirDireto(jantar, [
        { destino: 'CONJUNTO', valorCentavos: 10000 },
        { destino: 'TERCEIRO', valorCentavos: 10000, terceiro: 'Fulana' },
        { destino: 'MEMBRO', valorCentavos: 10000, membroId: membroB },
      ]);
      const deOutros = await criarOk({ ...entrada(), descricao: 'presente de outros', valorCentavos: 10000 });
      await dividirDireto(deOutros, [
        { destino: 'TERCEIRO', valorCentavos: 5000, terceiro: 'Fulana' },
        { destino: 'TERCEIRO', valorCentavos: 5000, terceiro: 'Beltrana' },
      ]);

      const parcelas = await carregarParcelasParaGraficos();

      expect(parcelas.map((p) => p.valorCentavos)).toEqual([20000]);
    });
  });
});
