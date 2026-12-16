import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../db';
import { acharTerceiro, resolverTerceiro } from './terceiro';

// Apaga dado do banco apontado: so roda pelo npm run test:banco, nunca com TESTE_DESTRUTIVO=1 a mao.
const podeDestruir = process.env.TESTE_DESTRUTIVO === '1';

describe.skipIf(!podeDestruir)('terceiro no banco', () => {
  let bancoLiberado = false;

  // Recusa banco com dado real. Roda uma vez, antes da primeira gravacao.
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
  }

  beforeAll(async () => {
    await exigirBancoLivre();
  });

  beforeEach(async () => {
    await limpar();
  });

  afterAll(async () => {
    await limpar();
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
