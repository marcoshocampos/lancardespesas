import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ParteDigitada } from '@/domain/partes';
import { chaveDoTerceiro } from '@/domain/terceiro';
import { prisma } from '../db';
import { buscarLancamentos } from './busca';
import { carregarParcelasParaGraficos } from './graficos';
import {
  criarLancamento,
  editarLancamento,
  excluirLancamento,
  marcarReembolso,
  restaurarLancamento,
  type EntradaLancamento,
} from './lancamento';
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

  async function travarFatura(competencia: string): Promise<void> {
    await prisma.fatura.create({
      data: {
        contaId: 'conta-c6',
        competencia,
        dataFechamento: `${competencia}-04`,
        dataVencimento: `${competencia}-10`,
        status: 'TRAVADA',
        travadaEm: new Date(),
      },
    });
  }

  const partesDoJantar = (): ParteDigitada[] => [
    { destino: 'CONJUNTO', valorCentavos: 10000 },
    { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 10000 },
    { destino: 'TERCEIRO', terceiroNome: 'Beltrana', valorCentavos: 10000 },
  ];

  const jantar = (extras: Partial<EntradaLancamento> = {}): EntradaLancamento => ({
    ...entrada(),
    partes: partesDoJantar(),
    ...extras,
  });

  const partesDe = (lancamentoId: string) =>
    prisma.parteDoLancamento.findMany({
      where: { lancamentoId },
      orderBy: { ordem: 'asc' },
      include: { terceiro: true, recebidas: { orderBy: { numero: 'asc' } } },
    });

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
      expect(linha?.dataCompra).toBe('2026-08-01');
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

  describe('gravacao', () => {
    it('cria a compra dividida com as partes na ordem e o terceiro de cada uma', async () => {
      const id = await criarOk(
        jantar({
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 10000 },
            { destino: 'TERCEIRO', terceiroNome: '  Fulana ', valorCentavos: 10000 },
            { destino: 'TERCEIRO', terceiroNome: 'beltrana', valorCentavos: 10000 },
          ],
        }),
      );

      const salvo = await prisma.lancamento.findUniqueOrThrow({ where: { id } });
      const partes = await partesDe(id);
      expect(partes.map((p) => [p.ordem, p.destino, p.valorCentavos, p.terceiro?.nome ?? null])).toEqual([
        [0, 'CONJUNTO', 10000, null],
        [1, 'TERCEIRO', 10000, 'Fulana'],
        [2, 'TERCEIRO', 10000, 'beltrana'],
      ]);
      expect(salvo.statusReembolso).toBeNull();
      expect(salvo.terceiroId).toBeNull();
      expect(salvo.escopo).toBe('PESSOAL');
      expect(salvo.membroId).toBe(membroA);
      expect(await prisma.rateio.count({ where: { lancamentoId: id } })).toBe(2);
    });

    it('a divisao so do casal grava Conjunto como quem adiantou', async () => {
      const id = await criarOk(
        jantar({
          partes: [
            { destino: 'MEMBRO', membroId: membroA, valorCentavos: 21000 },
            { destino: 'MEMBRO', membroId: membroB, valorCentavos: 9000 },
          ],
        }),
      );

      const salvo = await prisma.lancamento.findUniqueOrThrow({ where: { id } });
      expect(salvo.escopo).toBe('CONJUNTO');
      expect(salvo.membroId).toBeNull();
      const linhas = await carregarLinhasDaGrade('2026-08');
      expect(linhas.map((l) => [l.membroId, l.valorCentavos])).toEqual([
        [membroA, 21000],
        [membroB, 9000],
      ]);
    });

    it('recusa partes que nao fecham com o valor, sem gravar nada', async () => {
      await expect(
        criarLancamento(jantar({ partes: partesDoJantar().slice(0, 2) })),
      ).rejects.toThrow('As partes não fecham com o valor da compra');

      expect(await prisma.lancamento.count()).toBe(0);
      expect(await prisma.terceiro.count()).toBe(0);
    });

    it('recusa o mesmo terceiro em duas partes, por outra grafia', async () => {
      await expect(
        criarLancamento(
          jantar({
            partes: [
              { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 15000 },
              { destino: 'TERCEIRO', terceiroNome: 'fulána', valorCentavos: 15000 },
            ],
          }),
        ),
      ).rejects.toThrow('Cada destino aparece numa parte só');
    });

    it('nao cria terceiro quando a fatura travada recusa a compra dividida', async () => {
      await travarFatura('2026-08');

      const resultado = await criarLancamento(jantar());

      expect(resultado.ok).toBe(false);
      expect(await prisma.terceiro.count()).toBe(0);
    });

    it('ignora a marca de reembolso numa compra dividida', async () => {
      const id = await criarOk(jantar({ ehReembolso: true, terceiroNome: 'Ciclana' }));

      const salvo = await prisma.lancamento.findUniqueOrThrow({ where: { id } });
      expect(salvo.statusReembolso).toBeNull();
      expect(salvo.terceiroId).toBeNull();
      expect(await prisma.terceiro.findUnique({ where: { chave: 'ciclana' } })).toBeNull();
    });

    it('editar todas troca as partes, e o terceiro que saiu fica no cadastro', async () => {
      const id = await criarOk(jantar());

      const resultado = await editarLancamento(
        id,
        1,
        jantar({
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 15000 },
            { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 15000 },
          ],
        }),
      );

      expect(resultado).toEqual({ ok: true });
      expect((await partesDe(id)).map((p) => [p.destino, p.valorCentavos])).toEqual([
        ['CONJUNTO', 15000],
        ['TERCEIRO', 15000],
      ]);
      expect(await prisma.terceiro.count()).toBe(2);
    });

    it('desfazer a divisao apaga as partes', async () => {
      const id = await criarOk(jantar());

      const resultado = await editarLancamento(id, 1, entrada());

      expect(resultado).toEqual({ ok: true });
      expect(await partesDe(id)).toHaveLength(0);
      expect((await carregarLinhasDaGrade('2026-08')).map((l) => l.valorCentavos)).toEqual([30000]);
    });

    it('esta e as seguintes: o pedaco novo leva as partes novas, o anterior guarda as antigas', async () => {
      const id = await criarOk(jantar({ numeroParcelas: 3 }));

      const resultado = await editarLancamento(
        id,
        1,
        jantar({
          numeroParcelas: 3,
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 15000 },
            { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 15000 },
          ],
        }),
        'ESTA_E_SEGUINTES',
        2,
      );

      expect(resultado).toEqual({ ok: true });
      const pedacos = await prisma.lancamento.findMany({ orderBy: { parcelaInicial: 'asc' } });
      expect(pedacos).toHaveLength(2);
      const [antes, depois] = pedacos;
      if (!antes || !depois) throw new Error('pedacos faltando');
      expect(await partesDe(antes.id)).toHaveLength(3);
      expect((await partesDe(depois.id)).map((p) => p.valorCentavos)).toEqual([15000, 15000]);
    });

    it('so esta no meio: os tres pedacos tem partes, e o do meio escalado ao valor novo', async () => {
      const id = await criarOk(
        jantar({
          numeroParcelas: 3,
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 10000 },
            { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 20000 },
          ],
        }),
      );

      const resultado = await editarLancamento(id, 1, { ...entrada(), valorCentavos: 15000 }, 'SO_ESTA', 2);

      expect(resultado).toEqual({ ok: true });
      const pedacos = await prisma.lancamento.findMany({ orderBy: { parcelaInicial: 'asc' } });
      expect(pedacos.map((p) => p.parcelaInicial)).toEqual([1, 2, 3]);
      const valores = await Promise.all(
        pedacos.map(async (p) => (await partesDe(p.id)).map((parte) => parte.valorCentavos)),
      );
      expect(valores).toEqual([
        [10000, 20000],
        [5000, 10000],
        [10000, 20000],
      ]);
    });

    it('so esta de valor zero numa compra dividida e recusado', async () => {
      const id = await criarOk(jantar({ numeroParcelas: 2 }));

      await expect(
        editarLancamento(id, 1, { ...entrada(), valorCentavos: 0 }, 'SO_ESTA', 2),
      ).rejects.toThrow('Estorno não se divide');
    });

    it('salvar esta e as seguintes sem mudar nada nao divide a compra dividida', async () => {
      const dados = jantar({ numeroParcelas: 4 });
      const id = await criarOk(dados);

      const resultado = await editarLancamento(id, 1, dados, 'ESTA_E_SEGUINTES', 3);

      expect(resultado).toEqual({ ok: true });
      expect(await prisma.lancamento.count()).toBe(1);
    });

    it('mudar so as partes num mes travado e recusado, sem criar o terceiro novo', async () => {
      const id = await criarOk(jantar({ numeroParcelas: 2 }));
      await travarFatura('2026-08');

      const resultado = await editarLancamento(
        id,
        1,
        jantar({
          numeroParcelas: 2,
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 15000 },
            { destino: 'TERCEIRO', terceiroNome: 'Ciclana', valorCentavos: 15000 },
          ],
        }),
      );

      expect(resultado).toMatchObject({ ok: false, motivo: 'FATURA_TRAVADA' });
      expect(await prisma.terceiro.findUnique({ where: { chave: 'ciclana' } })).toBeNull();
    });
  });

  describe('recebido por parte', () => {
    const parteDe = async (lancamentoId: string, terceiro: string) => {
      const parte = (await partesDe(lancamentoId)).find((p) => p.terceiro?.nome === terceiro);
      if (!parte) throw new Error(`sem parte de ${terceiro}`);
      return parte;
    };
    const recebidasDe = async (lancamentoId: string, terceiro: string) =>
      (await parteDe(lancamentoId, terceiro)).recebidas.map((r) => r.numero);

    it('marca a parte de um terceiro sem marcar a do outro, e desmarca', async () => {
      const id = await criarOk(jantar());
      const fulana = await parteDe(id, 'Fulana');

      expect(await marcarReembolso(id, 1, 1, true, fulana.id)).toEqual({ ok: true, versao: 2 });
      expect(await recebidasDe(id, 'Fulana')).toEqual([1]);
      expect(await recebidasDe(id, 'Beltrana')).toEqual([]);

      expect(await marcarReembolso(id, 2, 1, false, fulana.id)).toEqual({ ok: true, versao: 3 });
      expect(await recebidasDe(id, 'Fulana')).toEqual([]);
    });

    it('devolve a versao nova, e com ela a parte irma marca em seguida', async () => {
      const id = await criarOk(jantar());
      const fulana = await parteDe(id, 'Fulana');
      const beltrana = await parteDe(id, 'Beltrana');

      const primeira = await marcarReembolso(id, 1, 1, true, fulana.id);
      if (!primeira.ok) throw new Error('primeira marcacao recusada');
      const segunda = await marcarReembolso(id, primeira.versao, 1, true, beltrana.id);

      expect(segunda.ok).toBe(true);
      const gravada = (await prisma.lancamento.findUniqueOrThrow({ where: { id } })).versao;
      expect(primeira.versao).toBe(2);
      expect(segunda.ok && segunda.versao).toBe(gravada);
      expect(await recebidasDe(id, 'Beltrana')).toEqual([1]);
    });

    it('recusa marcar parte que nao e de terceiro, sem gastar a versao', async () => {
      const id = await criarOk(jantar());
      const [doConjunto] = await partesDe(id);
      if (!doConjunto) throw new Error('sem parte');

      expect(await marcarReembolso(id, 1, 1, true, doConjunto.id)).toEqual({ ok: false, motivo: 'NAO_E_REEMBOLSO' });
      expect((await prisma.lancamento.findUniqueOrThrow({ where: { id } })).versao).toBe(1);
    });

    it('recusa a segunda marcacao concorrente em vez de sobrescrever', async () => {
      const id = await criarOk(jantar());
      const fulana = await parteDe(id, 'Fulana');

      expect((await marcarReembolso(id, 1, 1, true, fulana.id)).ok).toBe(true);
      expect(await marcarReembolso(id, 1, 1, false, fulana.id)).toMatchObject({ ok: false, motivo: 'CONFLITO' });
      expect(await recebidasDe(id, 'Fulana')).toEqual([1]);
    });

    it('marcar parcela que nao existe falha sem gastar a versao', async () => {
      const id = await criarOk(jantar());
      const fulana = await parteDe(id, 'Fulana');

      await expect(marcarReembolso(id, 1, 7, true, fulana.id)).rejects.toThrow('nao tem parcela 7');
      expect((await prisma.lancamento.findUniqueOrThrow({ where: { id } })).versao).toBe(1);
    });

    it('o A receber mostra o recebido de cada parte', async () => {
      const id = await criarOk(jantar());
      const fulana = await parteDe(id, 'Fulana');
      await marcarReembolso(id, 1, 1, true, fulana.id);

      const linhas = await carregarReembolsosDaCompetencia('2026-08');

      expect(linhas.map((l) => [l.terceiroNome, l.recebido])).toEqual([
        ['Fulana', true],
        ['Beltrana', false],
      ]);
    });

    it('editar todas preserva o recebido de quem continua, e tira o de quem saiu', async () => {
      const id = await criarOk(jantar());
      await marcarReembolso(id, 1, 1, true, (await parteDe(id, 'Fulana')).id);
      await marcarReembolso(id, 2, 1, true, (await parteDe(id, 'Beltrana')).id);

      const resultado = await editarLancamento(
        id,
        3,
        jantar({
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 15000 },
            { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 15000 },
          ],
        }),
      );

      expect(resultado).toEqual({ ok: true });
      expect(await recebidasDe(id, 'Fulana')).toEqual([1]);
      expect(await prisma.parteRecebida.count()).toBe(1);
    });

    it('separar leva o recebido de cada parte junto com a parcela', async () => {
      const id = await criarOk(jantar({ numeroParcelas: 3 }));
      await marcarReembolso(id, 1, 3, true, (await parteDe(id, 'Fulana')).id);

      const resultado = await editarLancamento(id, 2, { ...entrada(), valorCentavos: 15000 }, 'SO_ESTA', 2);

      expect(resultado).toEqual({ ok: true });
      const ultimo = await prisma.lancamento.findFirstOrThrow({ where: { parcelaInicial: 3 } });
      expect(await recebidasDe(ultimo.id, 'Fulana')).toEqual([3]);
      expect(await recebidasDe(id, 'Fulana')).toEqual([]);
    });

    it('esta e as seguintes leva o recebido das parcelas do alcance para o pedaco novo', async () => {
      const id = await criarOk(jantar({ numeroParcelas: 3 }));
      await marcarReembolso(id, 1, 1, true, (await parteDe(id, 'Fulana')).id);
      await marcarReembolso(id, 2, 3, true, (await parteDe(id, 'Fulana')).id);

      const resultado = await editarLancamento(
        id,
        3,
        jantar({ numeroParcelas: 3, descricao: 'jantar (corrigido)' }),
        'ESTA_E_SEGUINTES',
        2,
      );

      expect(resultado).toEqual({ ok: true });
      const novo = await prisma.lancamento.findFirstOrThrow({ where: { parcelaInicial: 2 } });
      expect(await recebidasDe(id, 'Fulana')).toEqual([1]);
      expect(await recebidasDe(novo.id, 'Fulana')).toEqual([3]);
    });

    it('dividir um reembolso leva o recebido da parcela para a parte do terceiro', async () => {
      const id = await criarOk({ ...entrada(), numeroParcelas: 2, ehReembolso: true, terceiroNome: 'Tia Cida' });
      await marcarReembolso(id, 1, 1, true);

      const resultado = await editarLancamento(
        id,
        2,
        jantar({
          numeroParcelas: 2,
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 15000 },
            { destino: 'TERCEIRO', terceiroNome: 'Tia Cida', valorCentavos: 15000 },
          ],
        }),
      );

      expect(resultado).toEqual({ ok: true });
      expect(await recebidasDe(id, 'Tia Cida')).toEqual([1]);
      const parcelas = await prisma.parcela.findMany({ where: { lancamentoId: id }, orderBy: { numero: 'asc' } });
      expect(parcelas.map((p) => p.reembolsoRecebido)).toEqual([false, false]);
    });

    it('desfazer a divisao traz o recebido do terceiro de volta para a parcela', async () => {
      const id = await criarOk(
        jantar({
          numeroParcelas: 2,
          partes: [
            { destino: 'CONJUNTO', valorCentavos: 15000 },
            { destino: 'TERCEIRO', terceiroNome: 'Tia Cida', valorCentavos: 15000 },
          ],
        }),
      );
      await marcarReembolso(id, 1, 2, true, (await parteDe(id, 'Tia Cida')).id);

      const resultado = await editarLancamento(id, 2, {
        ...entrada(),
        numeroParcelas: 2,
        ehReembolso: true,
        terceiroNome: 'Tia Cida',
      });

      expect(resultado).toEqual({ ok: true });
      const parcelas = await prisma.parcela.findMany({ where: { lancamentoId: id }, orderBy: { numero: 'asc' } });
      expect(parcelas.map((p) => p.reembolsoRecebido)).toEqual([false, true]);
      expect(await prisma.parteDoLancamento.count()).toBe(0);
    });

    it('excluir e restaurar levam a compra inteira, com as partes e o recebido', async () => {
      const id = await criarOk(jantar());
      await marcarReembolso(id, 1, 1, true, (await parteDe(id, 'Fulana')).id);

      expect(await excluirLancamento(id, 2)).toEqual({ ok: true });
      expect(await carregarLinhasDaGrade('2026-08')).toHaveLength(0);

      expect(await restaurarLancamento(id, 3)).toEqual({ ok: true });
      expect(await carregarLinhasDaGrade('2026-08')).toHaveLength(3);
      expect(await recebidasDe(id, 'Fulana')).toEqual([1]);
    });
  });
});
