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
import {
  escalarPartes,
  validarPartes,
  type DestinoDaParte,
  type ParteDigitada,
  type QuemAdiantou,
} from '@/domain/partes';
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
  partes?: ParteDigitada[] | undefined;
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

type ParteResolvida = {
  destino: DestinoDaParte;
  valorCentavos: number;
  membroId: string | null;
  terceiroId: string | null;
};

type Destinos = { terceiroId: string | null; partes: ParteResolvida[] };

const SEM_DESTINOS: Destinos = { terceiroId: null, partes: [] };

function dividida(entrada: EntradaLancamento): boolean {
  return (entrada.partes?.length ?? 0) > 0;
}

function quemAdiantou(entrada: EntradaLancamento): QuemAdiantou {
  return {
    escopo: entrada.escopo,
    membroId: entrada.escopo === 'PESSOAL' ? (entrada.membroId ?? null) : null,
  };
}

function exigirPartesValidas(entrada: EntradaLancamento): void {
  if (!dividida(entrada)) return;
  if (entrada.recorrenteId) throw new Error('Recorrente nao gera compra dividida.');
  const problema = validarPartes(entrada.partes ?? [], entrada.valorCentavos, quemAdiantou(entrada));
  if (problema) throw new Error(problema);
}

function parteSemTerceiro(parte: Exclude<ParteDigitada, { destino: 'TERCEIRO' }>): ParteResolvida {
  return {
    destino: parte.destino,
    valorCentavos: parte.valorCentavos,
    membroId: parte.destino === 'MEMBRO' ? parte.membroId : null,
    terceiroId: null,
  };
}

function camposDeReembolso(ehReembolso: boolean, terceiroId: string | null) {
  if (!ehReembolso) return { statusReembolso: null, terceiroId: null };
  return { statusReembolso: 'PENDENTE' as const, terceiroId };
}

// Escreve no banco: so chame depois das recusas, senao a fatura travada deixa terceiro orfao.
async function destinosDaEntrada(db: ClienteBanco, entrada: EntradaLancamento): Promise<Destinos> {
  if (dividida(entrada)) {
    const partes: ParteResolvida[] = [];
    for (const parte of entrada.partes ?? []) {
      partes.push(
        parte.destino === 'TERCEIRO'
          ? {
              destino: 'TERCEIRO',
              valorCentavos: parte.valorCentavos,
              membroId: null,
              terceiroId: (await resolverTerceiro(db, nomeDoTerceiro(parte.terceiroNome))).id,
            }
          : parteSemTerceiro(parte),
      );
    }
    return { terceiroId: null, partes };
  }
  if (!entrada.ehReembolso) return SEM_DESTINOS;
  const nome = nomeDoTerceiro(entrada.terceiroNome ?? '');
  if (nome === '') throw new Error('Reembolso sem terceiro: diga quem vai devolver.');
  return { terceiroId: (await resolverTerceiro(db, nome)).id, partes: [] };
}

// Procura sem criar: null quando algum terceiro digitado ainda nao existe, e a gravacao mudaria algo.
async function destinosPrevistos(db: ClienteBanco, entrada: EntradaLancamento): Promise<Destinos | null> {
  if (dividida(entrada)) {
    const partes: ParteResolvida[] = [];
    for (const parte of entrada.partes ?? []) {
      if (parte.destino !== 'TERCEIRO') {
        partes.push(parteSemTerceiro(parte));
        continue;
      }
      const achado = await acharTerceiro(db, parte.terceiroNome);
      if (!achado) return null;
      partes.push({ destino: 'TERCEIRO', valorCentavos: parte.valorCentavos, membroId: null, terceiroId: achado.id });
    }
    return { terceiroId: null, partes };
  }
  if (!entrada.ehReembolso) return SEM_DESTINOS;
  const achado = await acharTerceiro(db, entrada.terceiroNome ?? '');
  return achado ? { terceiroId: achado.id, partes: [] } : null;
}

// So esta nao resolve nome: terceiro e partes sao os do original, so com os valores escalados.
function destinosDoOriginal(original: Original, efetiva: EntradaLancamento): Destinos {
  const valores = (efetiva.partes ?? []).map((p) => p.valorCentavos);
  return {
    terceiroId: original.terceiroId,
    partes: original.partes.map((p, i) => ({
      destino: p.destino,
      valorCentavos: valores[i] ?? p.valorCentavos,
      membroId: p.membroId,
      terceiroId: p.terceiroId,
    })),
  };
}

function precisaDeRateio(escopo: 'PESSOAL' | 'CONJUNTO', destinos: Destinos): boolean {
  return escopo === 'CONJUNTO' || destinos.partes.some((p) => p.destino === 'CONJUNTO');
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

function camposGravaveis(entrada: EntradaLancamento, destinos: Destinos) {
  const ehDividida = dividida(entrada);
  const soDoCasal = ehDividida && !destinos.partes.some((p) => p.destino === 'TERCEIRO');
  const escopo: 'PESSOAL' | 'CONJUNTO' = soDoCasal ? 'CONJUNTO' : entrada.escopo;
  return {
    descricao: entrada.descricao,
    valorCentavos: entrada.valorCentavos,
    origemValor: entrada.origemValor,
    dataCompra: entrada.dataCompra,
    numeroParcelas: entrada.numeroParcelas,
    escopo,
    contaId: entrada.contaId,
    categoriaId: entrada.categoriaId,
    membroId: escopo === 'PESSOAL' ? (entrada.membroId ?? null) : null,
    ...camposDeReembolso(entrada.ehReembolso === true && !ehDividida, destinos.terceiroId),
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

async function conflito(db: ClienteBanco, id: string): Promise<{ ok: false; motivo: 'CONFLITO'; atual: unknown }> {
  const atual = await db.lancamento.findUnique({ where: { id } });
  return { ok: false, motivo: 'CONFLITO', atual };
}

function lerOriginal(db: ClienteBanco, id: string) {
  return db.lancamento.findUnique({
    where: { id },
    include: {
      parcelas: { orderBy: { numero: 'asc' } },
      rateios: true,
      partes: {
        orderBy: { ordem: 'asc' },
        include: { terceiro: { select: { nome: true } }, recebidas: { select: { numero: true } } },
      },
    },
  });
}

type Marcas = {
  cancelados: ReadonlySet<number>;
  recebidos: ReadonlySet<number>;
  pagos: ReadonlySet<number>;
  // So o mapa por terceiro: o recebido so volta na parte, ou no reembolso inteiro, do mesmo terceiro.
  recebidosPorTerceiro: ReadonlyMap<string, ReadonlySet<number>>;
};

const SEM_MARCAS: Marcas = {
  cancelados: new Set(),
  recebidos: new Set(),
  pagos: new Set(),
  recebidosPorTerceiro: new Map(),
};

function marcasDe(original: Original, saem: Original['parcelas'], contaExterna: boolean): Marcas {
  const numeros = new Set(saem.map((l) => l.numero));
  const recebidos = new Set(saem.filter((l) => l.reembolsoRecebido).map((l) => l.numero));
  const recebidosPorTerceiro = new Map<string, ReadonlySet<number>>();
  if (original.terceiroId !== null) recebidosPorTerceiro.set(original.terceiroId, recebidos);
  for (const parte of original.partes) {
    if (parte.terceiroId === null) continue;
    const daParte = parte.recebidas.map((r) => r.numero).filter((n) => numeros.has(n));
    recebidosPorTerceiro.set(parte.terceiroId, new Set(daParte));
  }
  return {
    cancelados: new Set(saem.filter((l) => l.cancelada).map((l) => l.numero)),
    recebidos,
    pagos: contaExterna ? new Set(saem.filter((l) => l.pago).map((l) => l.numero)) : new Set(),
    recebidosPorTerceiro,
  };
}

function recebeu(marcas: Marcas, terceiroId: string | null, numero: number): boolean {
  return terceiroId !== null && marcas.recebidosPorTerceiro.get(terceiroId)?.has(numero) === true;
}

async function gravarParcelas(
  db: ClienteBanco,
  lancamentoId: string,
  parcelas: readonly ParcelaGerada[],
  reembolso: { statusReembolso: 'PENDENTE' | null; terceiroId: string | null },
  marcas: Marcas,
): Promise<void> {
  const inteiro = reembolso.statusReembolso !== null;
  await db.parcela.createMany({
    data: parcelas.map((p) => ({
      ...p,
      lancamentoId,
      cancelada: marcas.cancelados.has(p.numero),
      pago: marcas.pagos.has(p.numero),
      // O reembolso que segue inteiro guarda o recebido mesmo trocando o terceiro, como antes das partes.
      reembolsoRecebido:
        inteiro && (marcas.recebidos.has(p.numero) || recebeu(marcas, reembolso.terceiroId, p.numero)),
    })),
  });
}

async function gravarRateio(db: ClienteBanco, lancamentoId: string, precisa: boolean): Promise<void> {
  if (!precisa) return;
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

async function gravarPartes(
  db: ClienteBanco,
  lancamentoId: string,
  partes: readonly ParteResolvida[],
  marcas: Marcas,
  parcelas: readonly ParcelaGerada[],
): Promise<void> {
  if (partes.length === 0) return;
  const gravadas = await db.parteDoLancamento.createManyAndReturn({
    data: partes.map((parte, ordem) => ({ lancamentoId, ordem, ...parte })),
    select: { id: true, terceiroId: true },
  });
  const recebidas = gravadas.flatMap((parte) =>
    parcelas
      .filter((p) => recebeu(marcas, parte.terceiroId, p.numero))
      .map((p) => ({ parteId: parte.id, numero: p.numero })),
  );
  if (recebidas.length > 0) await db.parteRecebida.createMany({ data: recebidas });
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
  for (const parte of original.partes) {
    const copia = await db.parteDoLancamento.create({
      data: {
        lancamentoId: pedaco.id,
        ordem: parte.ordem,
        valorCentavos: parte.valorCentavos,
        destino: parte.destino,
        membroId: parte.membroId,
        terceiroId: parte.terceiroId,
      },
      select: { id: true },
    });
    await db.parteRecebida.updateMany({
      where: { parteId: parte.id, numero: { gte: faixa.inicial, lte: faixa.final } },
      data: { parteId: copia.id },
    });
  }
  return pedaco.id;
}

type LinhaComparavel = { numero: number; valorCentavos: number; competencia: string };

function mesmasPartes(gravadas: readonly ParteResolvida[], novas: readonly ParteResolvida[]): boolean {
  return (
    gravadas.length === novas.length &&
    gravadas.every((g, i) => {
      const n = novas[i];
      return (
        n !== undefined &&
        n.destino === g.destino &&
        n.valorCentavos === g.valorCentavos &&
        n.membroId === g.membroId &&
        n.terceiroId === g.terceiroId
      );
    })
  );
}

function semMudanca(
  original: Original,
  efetiva: EntradaLancamento,
  destinos: Destinos,
  alcance: Faixa,
  faixaNova: Faixa,
  saem: readonly LinhaComparavel[],
  entram: readonly LinhaComparavel[],
): boolean {
  if (faixaNova.inicial !== alcance.inicial || faixaNova.final !== alcance.final) return false;

  const campos = camposGravaveis(efetiva, destinos);
  const chaves = Object.keys(campos) as (keyof typeof campos)[];
  if (!chaves.every((chave) => campos[chave] === original[chave])) return false;
  if (!mesmasPartes(original.partes, destinos.partes)) return false;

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

function digitadaDoOriginal(parte: Original['partes'][number]): ParteDigitada {
  if (parte.destino === 'TERCEIRO') {
    return { destino: 'TERCEIRO', terceiroNome: parte.terceiro?.nome ?? '', valorCentavos: parte.valorCentavos };
  }
  if (parte.destino === 'MEMBRO') {
    return { destino: 'MEMBRO', membroId: parte.membroId ?? '', valorCentavos: parte.valorCentavos };
  }
  return { destino: 'CONJUNTO', valorCentavos: parte.valorCentavos };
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
    ...(original.partes.length > 0
      ? { partes: escalarPartes(original.partes.map(digitadaDoOriginal), valorCentavos) }
      : {}),
  };
}

export async function criarLancamento(entrada: EntradaLancamento): Promise<ResultadoCriacao> {
  return prisma.$transaction(async (tx) => {
    exigirPartesValidas(entrada);
    const competenciaBase = await competenciaBaseDe(tx, entrada);
    const faixa: Faixa = { inicial: entrada.parcelaInicial ?? 1, final: entrada.numeroParcelas };
    const parcelas = gerarParcelas(paraParcelamento(entrada, competenciaBase), faixa);

    const travada = await travaEntre(tx, entrada.contaId, entrada.numeroParcelas, parcelas);
    if (travada) return recusa(travada);

    const destinos = await destinosDaEntrada(tx, entrada);
    const campos = camposGravaveis(entrada, destinos);

    const lancamento = await tx.lancamento.create({
      data: {
        ...campos,
        ...colunasDaFaixa(faixa, entrada.numeroParcelas),
        ...(entrada.recorrenteId && entrada.competenciaRecorrente
          ? {
              recorrenteId: entrada.recorrenteId,
              competenciaRecorrente: entrada.competenciaRecorrente,
            }
          : {}),
      },
    });

    await gravarParcelas(tx, lancamento.id, parcelas, campos, SEM_MARCAS);
    await gravarPartes(tx, lancamento.id, destinos.partes, SEM_MARCAS, parcelas);
    await gravarRateio(tx, lancamento.id, precisaDeRateio(campos.escopo, destinos));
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
    exigirPartesValidas(efetiva);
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
      ? destinosDoOriginal(original, efetiva)
      : plano.tipo === 'DIVIDIR'
        ? await destinosPrevistos(tx, efetiva)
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

    const destinos = soEsta ? destinosDoOriginal(original, efetiva) : await destinosDaEntrada(tx, efetiva);
    const campos = camposGravaveis(efetiva, destinos);

    const alteradas = await tx.lancamento.updateMany({
      where: { id, versao, deletadoEm: null },
      data:
        plano.tipo === 'NO_LUGAR'
          ? {
              ...campos,
              ...colunasDaFaixa(faixaNova, efetiva.numeroParcelas),
              versao: { increment: 1 },
            }
          : {
              ...colunasDaFaixa(plano.original, original.numeroParcelas),
              versao: { increment: 1 },
            },
    });
    if (alteradas.count === 0) return conflito(tx, id);

    const contaNova = await tx.conta.findUnique({ where: { id: efetiva.contaId }, select: { tipo: true } });
    const marcas = marcasDe(original, saem, contaNova?.tipo === 'EXTERNA');
    await tx.parcela.deleteMany({
      where: { lancamentoId: id, numero: { gte: plano.alcance.inicial, lte: plano.alcance.final } },
    });
    await tx.parteRecebida.deleteMany({
      where: { parte: { lancamentoId: id }, numero: { gte: plano.alcance.inicial, lte: plano.alcance.final } },
    });

    if (plano.tipo === 'NO_LUGAR') {
      await gravarParcelas(tx, id, entram, campos, marcas);
      await tx.parteDoLancamento.deleteMany({ where: { lancamentoId: id } });
      await gravarPartes(tx, id, destinos.partes, marcas, entram);
      await tx.rateio.deleteMany({ where: { lancamentoId: id } });
      await gravarRateio(tx, id, precisaDeRateio(campos.escopo, destinos));
      return { ok: true };
    }

    if (plano.depois) await separar(tx, original, plano.depois, null);

    const novo = await tx.lancamento.create({
      data: { ...campos, ...colunasDaFaixa(faixaNova, efetiva.numeroParcelas) },
    });
    await gravarParcelas(tx, novo.id, entram, campos, marcas);
    await gravarPartes(tx, novo.id, destinos.partes, marcas, entram);
    await gravarRateio(tx, novo.id, precisaDeRateio(campos.escopo, destinos));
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

type ResultadoMarca =
  | { ok: true; versao: number }
  | Exclude<ResultadoGravacao, { ok: true }>
  | { ok: false; motivo: 'NAO_E_REEMBOLSO' };

async function marcarParte(
  tx: ClienteBanco,
  id: string,
  versao: number,
  numero: number,
  recebido: boolean,
  parteId: string,
): Promise<ResultadoMarca> {
  const parte = await tx.parteDoLancamento.findUnique({
    where: { id: parteId },
    select: { lancamentoId: true, destino: true },
  });
  // Parte que sumiu e edicao da outra pessoa: as partes ganham id novo a cada gravacao.
  if (!parte || parte.lancamentoId !== id) return conflito(tx, id);
  if (parte.destino !== 'TERCEIRO') return { ok: false, motivo: 'NAO_E_REEMBOLSO' };

  const alteradas = await tx.lancamento.updateMany({
    where: { id, versao, deletadoEm: null },
    data: { versao: { increment: 1 } },
  });
  if (alteradas.count === 0) return conflito(tx, id);

  if ((await tx.parcela.count({ where: { lancamentoId: id, numero } })) === 0) {
    throw new Error(`Lancamento ${id} nao tem parcela ${numero}`);
  }
  if (recebido) {
    await tx.parteRecebida.upsert({
      where: { parteId_numero: { parteId, numero } },
      create: { parteId, numero },
      update: {},
    });
  } else {
    await tx.parteRecebida.deleteMany({ where: { parteId, numero } });
  }
  return { ok: true, versao: versao + 1 };
}

export async function marcarReembolso(
  id: string,
  versao: number,
  numero: number,
  recebido: boolean,
  parteId?: string,
): Promise<ResultadoMarca> {
  return prisma.$transaction(async (tx): Promise<ResultadoMarca> => {
    if (parteId !== undefined) return marcarParte(tx, id, versao, numero, recebido, parteId);

    const atual = await tx.lancamento.findUnique({
      where: { id },
      select: { statusReembolso: true },
    });
    if (atual && atual.statusReembolso === null) {
      return { ok: false, motivo: 'NAO_E_REEMBOLSO' };
    }

    const alteradas = await tx.lancamento.updateMany({
      where: { id, versao, deletadoEm: null, statusReembolso: { not: null } },
      data: { versao: { increment: 1 } },
    });
    if (alteradas.count === 0) {
      const encontrado = await tx.lancamento.findUnique({ where: { id } });
      return { ok: false, motivo: 'CONFLITO', atual: encontrado };
    }

    const marcadas = await tx.parcela.updateMany({
      where: { lancamentoId: id, numero },
      data: { reembolsoRecebido: recebido },
    });
    if (marcadas.count === 0) {
      throw new Error(`Lancamento ${id} nao tem parcela ${numero}`);
    }
    return { ok: true, versao: versao + 1 };
  });
}

type ResultadoPago =
  | { ok: true; versao: number }
  | { ok: false; motivo: 'CONFLITO'; atual: unknown }
  | { ok: false; motivo: 'NAO_E_EXTERNA' };

export async function marcarPago(
  id: string,
  versao: number,
  numero: number,
  pago: boolean,
): Promise<ResultadoPago> {
  return prisma.$transaction(async (tx): Promise<ResultadoPago> => {
    const atual = await tx.lancamento.findUnique({
      where: { id },
      select: { conta: { select: { tipo: true } } },
    });
    if (atual && atual.conta.tipo !== 'EXTERNA') {
      return { ok: false, motivo: 'NAO_E_EXTERNA' };
    }

    const alteradas = await tx.lancamento.updateMany({
      where: { id, versao, deletadoEm: null },
      data: { versao: { increment: 1 } },
    });
    if (alteradas.count === 0) return conflito(tx, id);

    const marcadas = await tx.parcela.updateMany({
      where: { lancamentoId: id, numero },
      data: { pago },
    });
    if (marcadas.count === 0) {
      throw new Error(`Lancamento ${id} nao tem parcela ${numero}`);
    }
    return { ok: true, versao: versao + 1 };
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
