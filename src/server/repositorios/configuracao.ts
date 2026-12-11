import { Prisma, type Categoria, type Conta, type Membro, type Terceiro } from '@prisma/client';
import { chaveDoTerceiro, nomeDoTerceiro } from '@/domain/terceiro';
import { prisma } from '../db';

type Recusa = { ok: false; motivo: 'NOME_DUPLICADO' | 'NAO_ENCONTRADO' };
type Sucesso<T> = { ok: true; registro: T };
export type ResultadoConfiguracao<T> = Sucesso<T> | Recusa;

function traduzirErroDoPrisma(erro: unknown): Recusa {
  if (erro instanceof Prisma.PrismaClientKnownRequestError) {
    // A colisao e capturada, nunca pre-checada: um findUnique antes do create abre corrida.
    if (erro.code === 'P2002') return { ok: false, motivo: 'NOME_DUPLICADO' };
    if (erro.code === 'P2025') return { ok: false, motivo: 'NAO_ENCONTRADO' };
  }
  throw erro;
}

async function gravar<T>(operacao: () => PromiseLike<T>): Promise<ResultadoConfiguracao<T>> {
  try {
    return { ok: true, registro: await operacao() };
  } catch (erro) {
    return traduzirErroDoPrisma(erro);
  }
}

export async function criarCategoria(dados: {
  nome: string;
  cor: string;
}): Promise<ResultadoConfiguracao<Categoria>> {
  return gravar(() => prisma.categoria.create({ data: { nome: dados.nome, cor: dados.cor } }));
}

export async function editarCategoria(
  id: string,
  dados: { nome: string; cor: string },
): Promise<ResultadoConfiguracao<Categoria>> {
  return gravar(() =>
    prisma.categoria.update({ where: { id }, data: { nome: dados.nome, cor: dados.cor } }),
  );
}

export async function arquivarCategoria(
  id: string,
  arquivada: boolean,
): Promise<ResultadoConfiguracao<Categoria>> {
  return gravar(() => prisma.categoria.update({ where: { id }, data: { arquivada } }));
}

export async function criarTerceiro(dados: { nome: string }): Promise<ResultadoConfiguracao<Terceiro>> {
  const nome = nomeDoTerceiro(dados.nome);
  return gravar(() => prisma.terceiro.create({ data: { nome, chave: chaveDoTerceiro(nome) } }));
}

export async function editarTerceiro(
  id: string,
  dados: { nome: string },
): Promise<ResultadoConfiguracao<Terceiro>> {
  const nome = nomeDoTerceiro(dados.nome);
  return gravar(() => prisma.terceiro.update({ where: { id }, data: { nome, chave: chaveDoTerceiro(nome) } }));
}

export async function arquivarTerceiro(
  id: string,
  arquivado: boolean,
): Promise<ResultadoConfiguracao<Terceiro>> {
  return gravar(() => prisma.terceiro.update({ where: { id }, data: { arquivado } }));
}

// tipo e ordem ficam de fora: trocar o tipo de conta com fatura e migracao, nao edicao.
export async function editarConta(
  id: string,
  dados: {
    nome: string;
    cor: string;
    diaFechamento: number | null;
    diaVencimento: number | null;
    ativa: boolean;
  },
): Promise<ResultadoConfiguracao<Conta>> {
  return gravar(() =>
    prisma.conta.update({
      where: { id },
      data: {
        nome: dados.nome,
        cor: dados.cor,
        diaFechamento: dados.diaFechamento,
        diaVencimento: dados.diaVencimento,
        ativa: dados.ativa,
      },
    }),
  );
}

export async function editarMembro(
  id: string,
  dados: { nome: string; cor: string },
): Promise<ResultadoConfiguracao<Membro>> {
  return gravar(() =>
    prisma.membro.update({ where: { id }, data: { nome: dados.nome, cor: dados.cor } }),
  );
}

export async function definirQuemAbsorveSobra(
  membroId: string,
): Promise<ResultadoConfiguracao<Membro>> {
  return gravar(async () => {
    // Na transacao: sem ela, uma falha entre as duas gravacoes deixa zero ou dois membros absorvendo a sobra.
    const [, membro] = await prisma.$transaction([
      prisma.membro.updateMany({
        where: { NOT: { id: membroId } },
        data: { absorveSobra: false },
      }),
      prisma.membro.update({ where: { id: membroId }, data: { absorveSobra: true } }),
    ]);
    return membro;
  });
}

export async function criarConta(dados: {
  nome: string;
  tipo: 'CARTAO' | 'EXTERNA';
  cor: string;
  diaFechamento: number | null;
  diaVencimento: number | null;
}): Promise<ResultadoConfiguracao<Conta>> {
  return gravar(async () => {
    const ultima = await prisma.conta.aggregate({ _max: { ordem: true } });
    return prisma.conta.create({
      data: {
        nome: dados.nome,
        tipo: dados.tipo,
        cor: dados.cor,
        // Externa nunca guarda dia de fechamento ou vencimento.
        diaFechamento: dados.tipo === 'CARTAO' ? dados.diaFechamento : null,
        diaVencimento: dados.tipo === 'CARTAO' ? dados.diaVencimento : null,
        ordem: (ultima._max.ordem ?? 0) + 1,
      },
    });
  });
}
