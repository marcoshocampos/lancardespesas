import type { Categoria } from '@prisma/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import {
  arquivarCategoria,
  arquivarTerceiro,
  criarCategoria,
  criarConta,
  criarTerceiro,
  definirQuemAbsorveSobra,
  editarCategoria,
  editarTerceiro,
} from './configuracao';
import { criarLancamento } from './lancamento';
import { carregarLinhasDaGrade } from './resumo';

// Apaga dado do banco apontado: so roda pelo npm run test:banco, nunca com TESTE_DESTRUTIVO=1 a mao.
const podeDestruir = process.env.TESTE_DESTRUTIVO === '1';

// Toda categoria do teste leva este prefixo: um deleteMany sem filtro levaria as do seed junto.
const PREFIXO = 'zz-teste-configuracao';

describe.skipIf(!podeDestruir)('repositorio de configuracao', () => {
  let membroA: string;
  let membroB: string;
  let absorvedorOriginal: string | undefined;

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

    await prisma.parcela.deleteMany();
    await prisma.rateio.deleteMany();
    await prisma.lancamento.deleteMany();
    await prisma.terceiro.deleteMany();
    await prisma.categoria.deleteMany({ where: { nome: { startsWith: PREFIXO } } });
  }

  beforeAll(async () => {
    await exigirBancoLivre();

    const [primeiro, segundo] = await prisma.membro.findMany({ orderBy: { criadoEm: 'asc' } });
    if (!primeiro || !segundo) {
      throw new Error(
        'Os casos de absorveSobra precisam de dois membros no banco. Rode `npm run db:seed`.',
      );
    }
    membroA = primeiro.id;
    membroB = segundo.id;
    absorvedorOriginal = (await prisma.membro.findFirst({ where: { absorveSobra: true } }))?.id;
  });

  // O beforeEach so limpa antes de cada caso: sem este afterAll, o ultimo caso fica no banco.
  afterAll(async () => {
    await limpar();
    if (absorvedorOriginal !== undefined) {
      await prisma.membro.updateMany({
        where: { NOT: { id: absorvedorOriginal } },
        data: { absorveSobra: false },
      });
      await prisma.membro.update({
        where: { id: absorvedorOriginal },
        data: { absorveSobra: true },
      });
    }
  });

  // Conferir o banco e uma vez, no beforeAll; limpar e sempre, no beforeEach. Junta-los reintroduz o bug.
  beforeEach(async () => {
    await limpar();
  });

  async function criarCategoriaOk(sufixo: string): Promise<Categoria> {
    const resultado = await criarCategoria({ nome: `${PREFIXO} ${sufixo}`, cor: '#1B7C90' });
    if (!resultado.ok) {
      throw new Error(`criarCategoria deveria ter sucedido, foi recusada: ${resultado.motivo}`);
    }
    return resultado.registro;
  }

  async function criarLancamentoOk(categoriaId: string): Promise<string> {
    const resultado = await criarLancamento({
      descricao: 'oleo do carro',
      valorCentavos: 12990,
      origemValor: 'POR_PARCELA',
      dataCompra: '2026-08-01',
      numeroParcelas: 1,
      escopo: 'PESSOAL',
      contaId: 'conta-c6',
      categoriaId,
      membroId: membroA,
    });
    if (!resultado.ok) {
      throw new Error(`criarLancamento deveria ter sucedido, foi recusado: ${resultado.motivo}`);
    }
    return resultado.id;
  }

  async function absorvedores(): Promise<string[]> {
    const membros = await prisma.membro.findMany({
      where: { absorveSobra: true },
      orderBy: { criadoEm: 'asc' },
      select: { id: true },
    });
    return membros.map((m) => m.id);
  }

  it('recusa categoria com nome ja usado em vez de lancar, sem deixar uma segunda linha', async () => {
    const criada = await criarCategoriaOk('veiculo');

    const repetida = await criarCategoria({ nome: criada.nome, cor: '#B33A2B' });

    expect(repetida.ok).toBe(false);
    if (!repetida.ok) expect(repetida.motivo).toBe('NOME_DUPLICADO');
    expect(await prisma.categoria.count({ where: { nome: criada.nome } })).toBe(1);
  });

  it('deixa exatamente um membro absorvendo a sobra depois de cada troca', async () => {
    const paraA = await definirQuemAbsorveSobra(membroA);
    expect(paraA.ok).toBe(true);
    expect(await absorvedores()).toEqual([membroA]);

    const paraB = await definirQuemAbsorveSobra(membroB);
    expect(paraB.ok).toBe(true);
    expect(await absorvedores()).toEqual([membroB]);
  });

  it('arquiva a categoria sem sumir com os lancamentos que a usam', async () => {
    const categoria = await criarCategoriaOk('em uso');
    const lancamentoId = await criarLancamentoOk(categoria.id);

    const resultado = await arquivarCategoria(categoria.id, true);

    expect(resultado.ok).toBe(true);
    if (resultado.ok) expect(resultado.registro.arquivada).toBe(true);

    const lancamento = await prisma.lancamento.findUnique({ where: { id: lancamentoId } });
    expect(lancamento?.categoriaId).toBe(categoria.id);
    expect(lancamento?.deletadoEm).toBeNull();
    expect(await prisma.parcela.count({ where: { lancamentoId } })).toBe(1);
  });

  it('devolve NAO_ENCONTRADO ao editar categoria que nao existe, sem cria-la', async () => {
    const resultado = await editarCategoria('categoria-que-nao-existe', {
      nome: `${PREFIXO} fantasma`,
      cor: '#7A7A7A',
    });

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.motivo).toBe('NAO_ENCONTRADO');
    expect(await prisma.categoria.count({ where: { nome: `${PREFIXO} fantasma` } })).toBe(0);
  });

  it('mantem quem absorve a sobra quando o membro alvo nao existe, porque a transacao desfaz o updateMany', async () => {
    await prisma.membro.updateMany({ data: { absorveSobra: false } });
    await prisma.membro.update({ where: { id: membroA }, data: { absorveSobra: true } });

    const resultado = await definirQuemAbsorveSobra('membro-que-nao-existe');

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.motivo).toBe('NAO_ENCONTRADO');
    expect(await absorvedores()).toEqual([membroA]);
  });

  describe('terceiros', () => {
    it('cria com o nome aparado e a chave', async () => {
      const resultado = await criarTerceiro({ nome: '  Fulana   de Tal ' });

      expect(resultado.ok).toBe(true);
      if (!resultado.ok) return;
      expect(resultado.registro.nome).toBe('Fulana de Tal');
      expect(resultado.registro.chave).toBe('fulana de tal');
    });

    it('recusa nome repetido pela chave', async () => {
      await criarTerceiro({ nome: 'Fulana' });

      expect(await criarTerceiro({ nome: 'FULÁNA' })).toEqual({ ok: false, motivo: 'NOME_DUPLICADO' });
    });

    it('deixa renomear para outra grafia do mesmo nome', async () => {
      const criado = await criarTerceiro({ nome: 'fulana' });
      if (!criado.ok) throw new Error('criacao recusada');

      const resultado = await editarTerceiro(criado.registro.id, { nome: 'Fulána' });

      expect(resultado.ok).toBe(true);
      if (!resultado.ok) return;
      expect(resultado.registro.nome).toBe('Fulána');
      expect(resultado.registro.chave).toBe('fulana');
    });

    it('recusa renomear para o nome de outro terceiro', async () => {
      await criarTerceiro({ nome: 'Fulana' });
      const outro = await criarTerceiro({ nome: 'Beltrana' });
      if (!outro.ok) throw new Error('criacao recusada');

      expect(await editarTerceiro(outro.registro.id, { nome: 'fulana' })).toEqual({
        ok: false,
        motivo: 'NOME_DUPLICADO',
      });
    });

    it('arquiva e desarquiva', async () => {
      const criado = await criarTerceiro({ nome: 'Fulana' });
      if (!criado.ok) throw new Error('criacao recusada');

      const arquivado = await arquivarTerceiro(criado.registro.id, true);
      expect(arquivado.ok && arquivado.registro.arquivado).toBe(true);

      const devolvido = await arquivarTerceiro(criado.registro.id, false);
      expect(devolvido.ok && devolvido.registro.arquivado).toBe(false);
    });

    it('renomear muda o nome na grade, sem reescrever o texto antigo', async () => {
      const resultado = await criarLancamento({
        descricao: 'presente',
        valorCentavos: 5000,
        origemValor: 'POR_PARCELA',
        dataCompra: '2026-08-01',
        numeroParcelas: 1,
        escopo: 'PESSOAL',
        contaId: 'conta-c6',
        categoriaId: (await prisma.categoria.findFirstOrThrow()).id,
        membroId: membroA,
        ehReembolso: true,
        terceiroNome: 'Fulana',
      });
      if (!resultado.ok) throw new Error('criacao recusada');
      const lancamento = await prisma.lancamento.findUniqueOrThrow({ where: { id: resultado.id } });
      if (!lancamento.terceiroId) throw new Error('lancamento sem terceiro');

      expect((await editarTerceiro(lancamento.terceiroId, { nome: 'Fulana de Tal' })).ok).toBe(true);

      const competencia = (await prisma.parcela.findFirstOrThrow({ where: { lancamentoId: resultado.id } }))
        .competencia;
      const linha = (await carregarLinhasDaGrade(competencia)).find((l) => l.lancamentoId === resultado.id);
      expect(linha?.terceiroNome).toBe('Fulana de Tal');
      expect((await prisma.lancamento.findUniqueOrThrow({ where: { id: resultado.id } })).devedorNome).toBe('Fulana');
    });
  });
});

describe.skipIf(!podeDestruir)('criarConta', () => {
  const criadas: string[] = [];

  afterEach(async () => {
    if (criadas.length === 0) return;
    await prisma.conta.deleteMany({ where: { id: { in: criadas } } });
    criadas.length = 0;
  });

  async function criarOk(dados: Parameters<typeof criarConta>[0]): Promise<string> {
    const r = await criarConta(dados);
    if (!r.ok) throw new Error(`criarConta deveria ter sucedido, foi recusado: ${r.motivo}`);
    criadas.push(r.registro.id);
    return r.registro.id;
  }

  it('cria cartao com os dois dias e no fim da ordem', async () => {
    const maiorAntes = (await prisma.conta.aggregate({ _max: { ordem: true } }))._max.ordem ?? 0;

    const id = await criarOk({
      nome: 'Cartao de teste',
      tipo: 'CARTAO',
      cor: '#123456',
      diaFechamento: 4,
      diaVencimento: 10,
    });

    const salva = await prisma.conta.findUniqueOrThrow({ where: { id } });
    expect(salva.tipo).toBe('CARTAO');
    expect(salva.diaFechamento).toBe(4);
    expect(salva.diaVencimento).toBe(10);
    expect(salva.ativa).toBe(true);
    expect(salva.ordem).toBe(maiorAntes + 1);
  });

  it('descarta os dias quando a conta e externa', async () => {
    const id = await criarOk({
      nome: 'Externa de teste',
      tipo: 'EXTERNA',
      cor: '#654321',
      diaFechamento: 4,
      diaVencimento: 10,
    });

    const salva = await prisma.conta.findUniqueOrThrow({ where: { id } });
    expect(salva.tipo).toBe('EXTERNA');
    expect(salva.diaFechamento).toBeNull();
    expect(salva.diaVencimento).toBeNull();
  });

  it('aceita duas contas com o mesmo nome', async () => {
    await criarOk({ nome: 'Mesmo nome', tipo: 'EXTERNA', cor: '#111111', diaFechamento: null, diaVencimento: null });
    const segunda = await criarConta({ nome: 'Mesmo nome', tipo: 'EXTERNA', cor: '#222222', diaFechamento: null, diaVencimento: null });

    expect(segunda.ok).toBe(true);
    if (segunda.ok) criadas.push(segunda.registro.id);
  });
});
