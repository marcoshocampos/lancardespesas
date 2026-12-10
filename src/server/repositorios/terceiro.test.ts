import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { chaveDoTerceiro } from '@/domain/terceiro';
import { prisma } from '../db';
import { criarLancamento, type EntradaLancamento } from './lancamento';
import { acharTerceiro, resolverTerceiro } from './terceiro';

// Este teste GRAVA e APAGA no banco apontado por DATABASE_URL. So roda pelo
// `npm run test:banco`, que aponta para a branch de teste do Neon.
const podeDestruir = process.env.TESTE_DESTRUTIVO === '1';

describe.skipIf(!podeDestruir)('terceiro no banco', () => {
  let bancoLiberado = false;
  let categoriaId: string;
  let membroId: string;

  /** Recusa banco com dado real. Roda uma vez, antes da primeira gravacao. */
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
    // Terceiro nao tem seed: no banco de teste, todo terceiro foi a suite que
    // criou. Depois dos lancamentos, que apontam para eles.
    await prisma.terceiro.deleteMany();
  }

  beforeAll(async () => {
    await exigirBancoLivre();
    categoriaId = (await prisma.categoria.findFirstOrThrow()).id;
    membroId = (await prisma.membro.findFirstOrThrow()).id;
  });

  beforeEach(async () => {
    await limpar();
  });

  afterAll(async () => {
    await limpar();
  });

  const entrada = (): EntradaLancamento => ({
    descricao: 'loja online',
    valorCentavos: 2500,
    origemValor: 'POR_PARCELA',
    dataCompra: '2026-08-01',
    numeroParcelas: 1,
    escopo: 'PESSOAL',
    contaId: 'conta-c6',
    categoriaId,
    membroId,
  });

  /**
   * Um reembolso como o codigo de antes gravava: marca ligada, nome em texto e
   * nenhum terceiro. Cria um lancamento comum e marca por fora, que e o estado
   * que a migration encontra em producao.
   */
  async function reembolsoAntigo(
    devedorNome: string | null,
    extras: { criadoEm?: Date; deletadoEm?: Date; comum?: boolean } = {},
  ): Promise<string> {
    const resultado = await criarLancamento(entrada());
    if (!resultado.ok) throw new Error(`criacao recusada: ${resultado.motivo}`);
    await prisma.lancamento.update({
      where: { id: resultado.id },
      data: {
        devedorNome,
        statusReembolso: extras.comum ? null : 'PENDENTE',
        ...(extras.criadoEm ? { criadoEm: extras.criadoEm } : {}),
        ...(extras.deletadoEm ? { deletadoEm: extras.deletadoEm } : {}),
      },
    });
    return resultado.id;
  }

  async function ligar(): Promise<number> {
    const [linha] = await prisma.$queryRaw<{ ligados: number }[]>`SELECT ligar_terceiros() AS ligados`;
    return linha?.ligados ?? -1;
  }

  const terceiroDe = async (id: string) =>
    (await prisma.lancamento.findUniqueOrThrow({ where: { id }, include: { terceiro: true } })).terceiro;

  describe('chave_terceiro', () => {
    it('da a mesma chave que chaveDoTerceiro', async () => {
      const nomes = [
        'Fulana',
        '  FULÂNA ',
        'Fulana\tde  Tal',
        'Fulana\u00a0de Tal',
        'Conceição',
        'Ciclana-João',
        '   ',
      ];
      for (const nome of nomes) {
        const [linha] = await prisma.$queryRaw<{ chave: string }[]>`SELECT chave_terceiro(${nome}) AS chave`;
        expect(linha?.chave, nome).toBe(chaveDoTerceiro(nome));
      }
    });
  });

  describe('ligar_terceiros', () => {
    it('junta as grafias pela chave e fica com a mais usada', async () => {
      const ids = [
        await reembolsoAntigo('fulana', { criadoEm: new Date('2026-01-01T12:00:00Z') }),
        await reembolsoAntigo('Fulana'),
        await reembolsoAntigo(' Fulana  '),
      ];

      expect(await ligar()).toBe(3);

      const terceiros = await prisma.terceiro.findMany();
      expect(terceiros).toHaveLength(1);
      expect(terceiros[0]?.nome).toBe('Fulana');
      expect(terceiros[0]?.chave).toBe('fulana');
      for (const id of ids) expect((await terceiroDe(id))?.id).toBe(terceiros[0]?.id);
    });

    it('no empate, fica com a grafia do lancamento mais antigo', async () => {
      await reembolsoAntigo('beltrana', { criadoEm: new Date('2026-02-01T12:00:00Z') });
      await reembolsoAntigo('Beltrana', { criadoEm: new Date('2026-01-01T12:00:00Z') });

      await ligar();

      expect((await prisma.terceiro.findFirstOrThrow()).nome).toBe('Beltrana');
    });

    it('liga tambem os da lixeira', async () => {
      const id = await reembolsoAntigo('Fulana', { deletadoEm: new Date() });

      await ligar();

      expect((await terceiroDe(id))?.nome).toBe('Fulana');
    });

    it('reusa o terceiro que ja existe com a chave, sem trocar o nome', async () => {
      const existente = await prisma.terceiro.create({ data: { nome: 'Fulana', chave: 'fulana' } });
      const id = await reembolsoAntigo('FULANA');

      expect(await ligar()).toBe(1);

      expect(await prisma.terceiro.count()).toBe(1);
      expect((await terceiroDe(id))?.id).toBe(existente.id);
      expect((await terceiroDe(id))?.nome).toBe('Fulana');
    });

    it('ignora reembolso sem nome e lancamento comum com nome', async () => {
      const semNome = await reembolsoAntigo(null);
      const soEspacos = await reembolsoAntigo('   ');
      const comum = await reembolsoAntigo('Ciclana', { comum: true });

      expect(await ligar()).toBe(0);

      expect(await prisma.terceiro.count()).toBe(0);
      for (const id of [semNome, soEspacos, comum]) expect(await terceiroDe(id)).toBeNull();
    });

    it('rodar de novo nao liga nada que ja esta ligado', async () => {
      await reembolsoAntigo('Fulana');
      expect(await ligar()).toBe(1);
      expect(await ligar()).toBe(0);
      expect(await prisma.terceiro.count()).toBe(1);
    });
  });

  describe('resolverTerceiro', () => {
    it('cria o terceiro de um nome novo, aparado, com a chave', async () => {
      const terceiro = await prisma.$transaction((tx) => resolverTerceiro(tx, '  Fulana   de Tal '));

      const salvo = await prisma.terceiro.findUniqueOrThrow({ where: { id: terceiro.id } });
      expect(salvo.nome).toBe('Fulana de Tal');
      expect(salvo.chave).toBe('fulana de tal');
      expect(salvo.arquivado).toBe(false);
    });

    it('reusa pela chave, com a grafia de quem nasceu primeiro', async () => {
      const primeiro = await prisma.$transaction((tx) => resolverTerceiro(tx, 'Fulana'));
      const segundo = await prisma.$transaction((tx) => resolverTerceiro(tx, 'fulána'));

      expect(segundo).toEqual(primeiro);
      expect(segundo.nome).toBe('Fulana');
      expect(await prisma.terceiro.count()).toBe(1);
    });

    it('desarquiva o terceiro arquivado que volta a ser usado', async () => {
      const arquivado = await prisma.terceiro.create({
        data: { nome: 'Beltrana', chave: 'beltrana', arquivado: true },
      });

      await prisma.$transaction((tx) => resolverTerceiro(tx, 'Beltrana'));

      expect((await prisma.terceiro.findUniqueOrThrow({ where: { id: arquivado.id } })).arquivado).toBe(false);
    });

    it('duas gravacoes do mesmo nome novo ao mesmo tempo dao um terceiro so', async () => {
      const [a, b] = await Promise.all([
        prisma.$transaction((tx) => resolverTerceiro(tx, 'Ciclana')),
        prisma.$transaction((tx) => resolverTerceiro(tx, 'ciclana')),
      ]);

      expect(a.id).toBe(b.id);
      expect(await prisma.terceiro.count()).toBe(1);
    });

    it('recusa nome vazio', async () => {
      await expect(prisma.$transaction((tx) => resolverTerceiro(tx, '   '))).rejects.toThrow('Terceiro sem nome');
    });
  });

  describe('acharTerceiro', () => {
    it('acha pela chave sem criar, e devolve null para nome novo ou vazio', async () => {
      const existente = await prisma.terceiro.create({ data: { nome: 'Fulana', chave: 'fulana' } });

      expect(await prisma.$transaction((tx) => acharTerceiro(tx, ' FULÁNA '))).toEqual({
        id: existente.id,
        nome: 'Fulana',
      });
      expect(await prisma.$transaction((tx) => acharTerceiro(tx, 'Ciclana'))).toBeNull();
      expect(await prisma.$transaction((tx) => acharTerceiro(tx, '  '))).toBeNull();
      expect(await prisma.terceiro.count()).toBe(1);
    });
  });
});
