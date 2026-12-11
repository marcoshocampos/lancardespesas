import { avancarCompetencia, competenciaDeCartao, competenciaDeContaExterna } from '@/domain/competencia';
import {
  colunasDaFaixa,
  faixaDoLancamento,
  faixaEscrita,
  limitesDeParcelas,
  planejarDivisao,
  type Alcance,
  type LimitesDeParcelas,
} from '@/domain/divisao';
import { gerarParcelas, type Faixa, type ParcelaGerada } from '@/domain/parcelamento';
import { pesosMeioAMeio } from '@/domain/rateio';
import { nomeDoTerceiro } from '@/domain/terceiro';
import { acharTrava, type ParcelaAlvo, type Trava } from '@/domain/trava';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { acharTerceiro, resolverTerceiro } from './terceiro';

// Todo helper recebe o cliente, nunca o prisma global: e o que deixa as gravacoes numa transacao so.
type ClienteBanco = Prisma.TransactionClient;

export type EntradaLancamento = {
  descricao: string;
  valorCentavos: number;
  origemValor: 'POR_PARCELA' | 'TOTAL';
  dataCompra: string;
  numeroParcelas: number;
  escopo: 'PESSOAL' | 'CONJUNTO';
  contaId: string;
  categoriaId: string;
  membroId?: string | undefined;
  competenciaManual?: string | undefined;
  parcelaInicial?: number | undefined;
  ehReembolso?: boolean | undefined;
  terceiroNome?: string | undefined;
  // Vao no mesmo create do lancamento: num update separado, um segundo clique geraria a recorrente de novo.
  recorrenteId?: string | undefined;
  competenciaRecorrente?: string | undefined;
};

export type RecusaTravada = { ok: false; motivo: 'FATURA_TRAVADA'; travada: Trava };

export type ResultadoGravacao =
  | { ok: true }
  | RecusaTravada
  | { ok: false; motivo: 'CONFLITO'; atual?: unknown };

export type RecusaTotal = { ok: false; motivo: 'TOTAL_INVALIDO' } & LimitesDeParcelas;

export type ResultadoEdicao = ResultadoGravacao | RecusaTotal;

export type ResultadoCriacao = { ok: true; id: string } | RecusaTravada;

// devedorNome ainda e gravado para a volta ao deploy anterior; o codigo nao le mais.
type TerceiroResolvido = { terceiroId: string | null; devedorNome: string | null };

const SEM_TERCEIRO: TerceiroResolvido = { terceiroId: null, devedorNome: null };

function terceiroDoOriginal(original: { terceiroId: string | null; devedorNome: string | null }): TerceiroResolvido {
  return { terceiroId: original.terceiroId, devedorNome: original.devedorNome };
}

function camposDeReembolso(ehReembolso: boolean, terceiro: TerceiroResolvido) {
  if (!ehReembolso) return { statusReembolso: null, ...SEM_TERCEIRO };
  return { statusReembolso: 'PENDENTE' as const, ...terceiro };
}

// Escreve no banco: so chame depois das recusas, senao a fatura travada deixa terceiro orfao.
async function terceiroDaEntrada(db: ClienteBanco, entrada: EntradaLancamento): Promise<TerceiroResolvido> {
  if (!entrada.ehReembolso) return SEM_TERCEIRO;
  const nome = nomeDoTerceiro(entrada.terceiroNome ?? '');
  if (nome === '') throw new Error('Reembolso sem terceiro: diga quem vai devolver.');
  const terceiro = await resolverTerceiro(db, nome);
  return { terceiroId: terceiro.id, devedorNome: terceiro.nome };
}

async function terceiroPrevisto(db: ClienteBanco, entrada: EntradaLancamento): Promise<TerceiroResolvido | null> {
  if (!entrada.ehReembolso) return SEM_TERCEIRO;
  const achado = await acharTerceiro(db, entrada.terceiroNome ?? '');
  return achado ? { terceiroId: achado.id, devedorNome: achado.nome } : null;
}

async function competenciaBaseDe(db: ClienteBanco, entrada: EntradaLancamento): Promise<string> {
  if (entrada.competenciaManual) return entrada.competenciaManual;

  const conta = await db.conta.findUniqueOrThrow({ where: { id: entrada.contaId } });
  if (conta.tipo === 'CARTAO') {
    if (conta.diaFechamento === null) {
      throw new Error(`Conta de cartao sem dia de fechamento: ${conta.nome}`);
    }
    return competenciaDeCartao(entrada.dataCompra, conta.diaFechamento);
  }
  return competenciaDeContaExterna(entrada.dataCompra);
}

function camposGravaveis(entrada: EntradaLancamento, terceiro: TerceiroResolvido) {
  return {
    descricao: entrada.descricao,
    valorCentavos: entrada.valorCentavos,
    origemValor: entrada.origemValor,
    dataCompra: entrada.dataCompra,
    numeroParcelas: entrada.numeroParcelas,
    escopo: entrada.escopo,
    contaId: entrada.contaId,
    categoriaId: entrada.categoriaId,
    membroId: entrada.escopo === 'PESSOAL' ? (entrada.membroId ?? null) : null,
    ...camposDeReembolso(entrada.ehReembolso === true, terceiro),
  };
}

function paraParcelamento(entrada: EntradaLancamento, competenciaBase: string) {
  return {
    valorCentavos: entrada.valorCentavos,
    origem: entrada.origemValor,
    numeroParcelas: entrada.numeroParcelas,
    competenciaBase,
  };
}

// Dentro da transacao: fora dela, a outra pessoa trava a fatura entre a conferencia e a escrita.
async function travaEntre(
  db: ClienteBanco,
  contaId: string,
  numeroParcelas: number,
  parcelas: readonly ParcelaAlvo[],
): Promise<Trava | null> {
  if (parcelas.length === 0) return null;

  const travadas = await db.fatura.findMany({
    where: {
      status: 'TRAVADA',
      contaId,
      competencia: { in: [...new Set(parcelas.map((p) => p.competencia))] },
    },
    select: { competencia: true, conta: { select: { nome: true } } },
  });
  const achada = acharTrava(parcelas, new Set(travadas.map((f) => f.competencia)));
  if (!achada) return null;

  return {
    numero: achada.numero,
    competencia: achada.competencia,
    numeroParcelas,
    contaNome: travadas.find((f) => f.competencia === achada.competencia)?.conta.nome ?? contaId,
  };
}

function recusa(travada: Trava): RecusaTravada {
  return { ok: false, motivo: 'FATURA_TRAVADA', travada };
}

async function conflito(db: ClienteBanco, id: string): Promise<ResultadoGravacao> {
  const atual = await db.lancamento.findUnique({ where: { id } });
  return { ok: false, motivo: 'CONFLITO', atual };
}

function lerOriginal(db: ClienteBanco, id: string) {
  return db.lancamento.findUnique({
    where: { id },
    include: { parcelas: { orderBy: { numero: 'asc' } }, rateios: true },
  });
}

type Marcas = { cancelados: ReadonlySet<number>; recebidos: ReadonlySet<number> };

const SEM_MARCAS: Marcas = { cancelados: new Set(), recebidos: new Set() };

function marcasDe(
  linhas: readonly { numero: number; cancelada: boolean; reembolsoRecebido: boolean }[],
): Marcas {
  return {
    cancelados: new Set(linhas.filter((l) => l.cancelada).map((l) => l.numero)),
    recebidos: new Set(linhas.filter((l) => l.reembolsoRecebido).map((l) => l.numero)),
  };
}

async function gravarParcelas(
  db: ClienteBanco,
  lancamentoId: string,
  parcelas: readonly ParcelaGerada[],
  ehReembolso: boolean,
  marcas: Marcas,
): Promise<void> {
  await db.parcela.createMany({
    data: parcelas.map((p) => ({
      ...p,
      lancamentoId,
      cancelada: marcas.cancelados.has(p.numero),
      reembolsoRecebido: ehReembolso && marcas.recebidos.has(p.numero),
    })),
  });
}

async function gravarRateio(
  db: ClienteBanco,
  lancamentoId: string,
  escopo: 'PESSOAL' | 'CONJUNTO',
): Promise<void> {
  if (escopo !== 'CONJUNTO') return;
  const membros = await db.membro.findMany({
    where: { ativo: true },
    orderBy: { criadoEm: 'asc' },
    select: { id: true },
  });
  const pesos = pesosMeioAMeio(membros.map((m) => m.id));
  await db.rateio.createMany({
    data: pesos.map((p) => ({ lancamentoId, membroId: p.membroId, percentual: p.percentual })),
  });
}

type Original = NonNullable<Awaited<ReturnType<typeof lerOriginal>>>;

function dentro(faixa: Faixa, numero: number): boolean {
  return numero >= faixa.inicial && numero <= faixa.final;
}

async function separar(
  db: ClienteBanco,
  original: Original,
  faixa: Faixa,
  deletadoEm: Date | null,
): Promise<string> {
  // Sem recorrenteId nem competenciaRecorrente: o par e unico, e copia-lo derruba a transacao.
  const pedaco = await db.lancamento.create({
    data: {
      descricao: original.descricao,
      valorCentavos: original.valorCentavos,
      origemValor: original.origemValor,
      dataCompra: original.dataCompra,
      numeroParcelas: original.numeroParcelas,
      escopo: original.escopo,
      meioPagamento: original.meioPagamento,
      devedorNome: original.devedorNome,
      terceiroId: original.terceiroId,
      statusReembolso: original.statusReembolso,
      contaId: original.contaId,
      categoriaId: original.categoriaId,
      membroId: original.membroId,
      deletadoEm,
      ...colunasDaFaixa(faixa, original.numeroParcelas),
    },
  });
  await db.parcela.updateMany({
    where: { lancamentoId: original.id, numero: { gte: faixa.inicial, lte: faixa.final } },
    data: { lancamentoId: pedaco.id },
  });
  if (original.rateios.length > 0) {
    await db.rateio.createMany({
      data: original.rateios.map((r) => ({
        lancamentoId: pedaco.id,
        membroId: r.membroId,
        percentual: r.percentual,
      })),
    });
  }
  return pedaco.id;
}

type LinhaComparavel = { numero: number; valorCentavos: number; competencia: string };

function semMudanca(
  original: Original,
  efetiva: EntradaLancamento,
  terceiro: TerceiroResolvido,
  alcance: Faixa,
  faixaNova: Faixa,
  saem: readonly LinhaComparavel[],
  entram: readonly LinhaComparavel[],
): boolean {
  if (faixaNova.inicial !== alcance.inicial || faixaNova.final !== alcance.final) return false;

  const campos = camposGravaveis(efetiva, terceiro);
  const chaves = (Object.keys(campos) as (keyof typeof campos)[]).filter((chave) => chave !== 'devedorNome');
  if (!chaves.every((chave) => campos[chave] === original[chave])) return false;

  return (
    saem.length === entram.length &&
    saem.every((linha, i) => {
      const nova = entram[i];
      return (
        nova !== undefined &&
        nova.numero === linha.numero &&
        nova.valorCentavos === linha.valorCentavos &&
        nova.competencia === linha.competencia
      );
    })
  );
}

function soOValor(original: Original, numero: number, valorCentavos: number): EntradaLancamento {
  const linha = original.parcelas.find((p) => p.numero === numero);
  if (!linha) throw new Error(`Lancamento ${original.id} nao tem parcela ${numero}`);
  return {
    descricao: original.descricao,
    valorCentavos,
    origemValor: original.origemValor,
    dataCompra: original.dataCompra,
    numeroParcelas: original.numeroParcelas,
    escopo: original.escopo,
    contaId: original.contaId,
    categoriaId: original.categoriaId,
    membroId: original.membroId ?? undefined,
    ehReembolso: original.statusReembolso !== null,
    competenciaManual: avancarCompetencia(linha.competencia, -(numero - 1)),
  };
}

export async function criarLancamento(entrada: EntradaLancamento): Promise<ResultadoCriacao> {
  return prisma.$transaction(async (tx) => {
    const competenciaBase = await competenciaBaseDe(tx, entrada);
    const faixa: Faixa = { inicial: entrada.parcelaInicial ?? 1, final: entrada.numeroParcelas };
    const parcelas = gerarParcelas(paraParcelamento(entrada, competenciaBase), faixa);

    const travada = await travaEntre(tx, entrada.contaId, entrada.numeroParcelas, parcelas);
    if (travada) return recusa(travada);

    const terceiro = await terceiroDaEntrada(tx, entrada);

    const lancamento = await tx.lancamento.create({
      data: {
        ...camposGravaveis(entrada, terceiro),
        ...colunasDaFaixa(faixa, entrada.numeroParcelas),
        ...(entrada.recorrenteId && entrada.competenciaRecorrente
          ? {
              recorrenteId: entrada.recorrenteId,
              competenciaRecorrente: entrada.competenciaRecorrente,
            }
          : {}),
      },
    });

    await gravarParcelas(tx, lancamento.id, parcelas, entrada.ehReembolso === true, SEM_MARCAS);
    await gravarRateio(tx, lancamento.id, entrada.escopo);
    return { ok: true, id: lancamento.id };
  });
}

export async function editarLancamento(
  id: string,
  versao: number,
  entrada: EntradaLancamento,
  alcance: Alcance = 'TODAS',
  numero?: number,
): Promise<ResultadoEdicao> {
  return prisma.$transaction(async (tx): Promise<ResultadoEdicao> => {
    const original = await lerOriginal(tx, id);
    if (!original || original.deletadoEm !== null || original.versao !== versao) {
      return conflito(tx, id);
    }

    const faixa = faixaDoLancamento(original);
    const k = numero ?? faixa.inicial;
    const plano = planejarDivisao(faixa, k, alcance);
    if (plano.tipo === 'DIVIDIR' && original.origemValor === 'TOTAL') {
      throw new Error('Lancamento com valor total so se edita inteiro');
    }

    const soEsta = alcance === 'SO_ESTA';
    const efetiva = soEsta ? soOValor(original, k, entrada.valorCentavos) : entrada;
    const faixaNova = faixaEscrita(plano.alcance, original.numeroParcelas, efetiva.numeroParcelas);
    if (!faixaNova) {
      return {
        ok: false,
        motivo: 'TOTAL_INVALIDO',
        ...limitesDeParcelas(plano.alcance, original.numeroParcelas),
      };
    }
    const competenciaBase = await competenciaBaseDe(tx, efetiva);
    const saem = original.parcelas.filter((p) => dentro(plano.alcance, p.numero));
    const entram = gerarParcelas(paraParcelamento(efetiva, competenciaBase), faixaNova);

    const previsto = soEsta
      ? terceiroDoOriginal(original)
      : plano.tipo === 'DIVIDIR'
        ? await terceiroPrevisto(tx, efetiva)
        : null;
    if (
      plano.tipo === 'DIVIDIR' &&
      previsto !== null &&
      semMudanca(original, efetiva, previsto, plano.alcance, faixaNova, saem, entram)
    ) {
      return { ok: true };
    }

    const travada =
      (await travaEntre(tx, original.contaId, original.numeroParcelas, saem)) ??
      (await travaEntre(tx, efetiva.contaId, efetiva.numeroParcelas, entram));
    if (travada) return recusa(travada);

    const terceiro = soEsta ? terceiroDoOriginal(original) : await terceiroDaEntrada(tx, efetiva);

    const alteradas = await tx.lancamento.updateMany({
      where: { id, versao, deletadoEm: null },
      data:
        plano.tipo === 'NO_LUGAR'
          ? {
              ...camposGravaveis(efetiva, terceiro),
              ...colunasDaFaixa(faixaNova, efetiva.numeroParcelas),
              versao: { increment: 1 },
            }
          : {
              ...colunasDaFaixa(plano.original, original.numeroParcelas),
              versao: { increment: 1 },
            },
    });
    if (alteradas.count === 0) return conflito(tx, id);

    const marcas = marcasDe(saem);
    await tx.parcela.deleteMany({
      where: { lancamentoId: id, numero: { gte: plano.alcance.inicial, lte: plano.alcance.final } },
    });

    if (plano.tipo === 'NO_LUGAR') {
      await gravarParcelas(tx, id, entram, efetiva.ehReembolso === true, marcas);
      await tx.rateio.deleteMany({ where: { lancamentoId: id } });
      await gravarRateio(tx, id, efetiva.escopo);
      return { ok: true };
    }

    if (plano.depois) await separar(tx, original, plano.depois, null);

    const novo = await tx.lancamento.create({
      data: { ...camposGravaveis(efetiva, terceiro), ...colunasDaFaixa(faixaNova, efetiva.numeroParcelas) },
    });
    await gravarParcelas(tx, novo.id, entram, efetiva.ehReembolso === true, marcas);
    await gravarRateio(tx, novo.id, efetiva.escopo);
    return { ok: true };
  });
}

export async function excluirLancamento(
  id: string,
  versao: number,
  alcance: Alcance = 'TODAS',
  numero?: number,
): Promise<ResultadoGravacao> {
  return prisma.$transaction(async (tx) => {
    const original = await lerOriginal(tx, id);
    if (!original || original.deletadoEm !== null || original.versao !== versao) {
      return conflito(tx, id);
    }

    const faixa = faixaDoLancamento(original);
    const plano = planejarDivisao(faixa, numero ?? faixa.inicial, alcance);
    const saem = original.parcelas.filter((p) => dentro(plano.alcance, p.numero));

    const travada = await travaEntre(tx, original.contaId, original.numeroParcelas, saem);
    if (travada) return recusa(travada);

    const agora = new Date();
    const alteradas = await tx.lancamento.updateMany({
      where: { id, versao, deletadoEm: null },
      data:
        plano.tipo === 'NO_LUGAR'
          ? { deletadoEm: agora, versao: { increment: 1 } }
          : { ...colunasDaFaixa(plano.original, original.numeroParcelas), versao: { increment: 1 } },
    });
    if (alteradas.count === 0) return conflito(tx, id);

    if (plano.tipo === 'DIVIDIR') {
      if (plano.depois) await separar(tx, original, plano.depois, null);
      await separar(tx, original, plano.alcance, agora);
    }
    return { ok: true };
  });
}

export async function marcarReembolso(
  id: string,
  versao: number,
  numero: number,
  recebido: boolean,
): Promise<ResultadoGravacao | { ok: false; motivo: 'NAO_E_REEMBOLSO' }> {
  return prisma.$transaction(async (tx) => {
    const atual = await tx.lancamento.findUnique({
      where: { id },
      select: { statusReembolso: true },
    });
    if (atual && atual.statusReembolso === null) {
      return { ok: false, motivo: 'NAO_E_REEMBOLSO' } as const;
    }

    const alteradas = await tx.lancamento.updateMany({
      where: { id, versao, deletadoEm: null, statusReembolso: { not: null } },
      data: { versao: { increment: 1 } },
    });
    if (alteradas.count === 0) {
      const encontrado = await tx.lancamento.findUnique({ where: { id } });
      return { ok: false, motivo: 'CONFLITO', atual: encontrado } as const;
    }

    const marcadas = await tx.parcela.updateMany({
      where: { lancamentoId: id, numero },
      data: { reembolsoRecebido: recebido },
    });
    if (marcadas.count === 0) {
      throw new Error(`Lancamento ${id} nao tem parcela ${numero}`);
    }
    return { ok: true } as const;
  });
}

export async function restaurarLancamento(
  id: string,
  versao: number,
): Promise<ResultadoGravacao> {
  return prisma.$transaction(async (tx) => {
    const original = await lerOriginal(tx, id);
    if (original) {
      // Dentro da transacao: fora dela, a outra pessoa trava a fatura entre a conferencia e a escrita.
      const travada = await travaEntre(tx, original.contaId, original.numeroParcelas, original.parcelas);
      if (travada) return recusa(travada);
    }

    const alteradas = await tx.lancamento.updateMany({
      where: { id, versao, deletadoEm: { not: null } },
      data: { deletadoEm: null, versao: { increment: 1 } },
    });

    if (alteradas.count === 0) return conflito(tx, id);
    return { ok: true };
  });
}
