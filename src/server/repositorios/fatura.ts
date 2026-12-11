import type { Prisma, StatusFatura } from '@prisma/client';
import { conferir } from '@/domain/conferencia';
import { avancarCompetencia } from '@/domain/competencia';
import { diaClampeado } from '@/domain/data';
import { RAIO_DA_FATURA, type FaturaTravada } from '@/domain/trava';
import { prisma } from '../db';

type ClienteBanco = Prisma.TransactionClient;

const PARCELA_VISIVEL = { cancelada: false, lancamento: { deletadoEm: null } };

async function somadoDaConta(
  db: ClienteBanco,
  contaId: string,
  competencia: string,
): Promise<number> {
  const soma = await db.parcela.aggregate({
    where: { competencia, ...PARCELA_VISIVEL, lancamento: { deletadoEm: null, contaId } },
    _sum: { valorCentavos: true },
  });
  return soma._sum.valorCentavos ?? 0;
}

async function statusPeloExtrato(
  db: ClienteBanco,
  contaId: string,
  competencia: string,
  valorRealCentavos: number | null,
): Promise<'ABERTA' | 'CONFERIDA'> {
  if (valorRealCentavos === null) return 'ABERTA';
  const somado = await somadoDaConta(db, contaId, competencia);
  return conferir(somado, valorRealCentavos).situacao === 'BATE' ? 'CONFERIDA' : 'ABERTA';
}

async function auditar(
  db: ClienteBanco,
  faturaId: string,
  acao: 'TRAVAR' | 'DESTRAVAR',
  membroId: string | null,
  diff: Prisma.InputJsonValue,
): Promise<void> {
  await db.auditoria.create({
    data: { tabela: 'Fatura', registroId: faturaId, acao, ...(membroId ? { membroId } : {}), diff },
  });
}

const FORMATO_COMPETENCIA = /^(\d{4})-(\d{2})$/;

function diaNaCompetencia(competencia: string, dia: number): string {
  const casou = FORMATO_COMPETENCIA.exec(competencia);
  if (!casou) throw new Error(`Competencia invalida: ${competencia}`);

  const ano = Number(casou[1]);
  const mes = Number(casou[2]);
  const diaEfetivo = diaClampeado(ano, mes, dia);

  return `${competencia}-${String(diaEfetivo).padStart(2, '0')}`;
}

export type ResultadoRegistroValorReal = { ok: true } | { ok: false; motivo: 'FATURA_TRAVADA' };

export type ResultadoTrava =
  | { ok: true }
  | { ok: false; motivo: 'FATURA_TRAVADA' | 'SEM_EXTRATO' | 'NAO_EXISTE' | 'NAO_ESTAVA_TRAVADA' };

export async function registrarValorReal(
  contaId: string,
  competencia: string,
  valorCentavos: number,
): Promise<ResultadoRegistroValorReal> {
  const conta = await prisma.conta.findUniqueOrThrow({ where: { id: contaId } });
  if (conta.tipo !== 'CARTAO') throw new Error('Conferencia so existe em conta de cartao');
  if (conta.diaFechamento === null || conta.diaVencimento === null) {
    throw new Error(`Conta de cartao sem fechamento ou vencimento: ${conta.nome}`);
  }
  const { diaFechamento, diaVencimento } = conta;

  // O upsert nao olha o status: sem este pre-check, o valor real de fatura travada seria sobrescrito.
  const existente = await prisma.fatura.findUnique({
    where: { contaId_competencia: { contaId, competencia } },
    select: { status: true },
  });
  if (existente?.status === 'TRAVADA') {
    return { ok: false, motivo: 'FATURA_TRAVADA' };
  }

  await prisma.$transaction(async (tx) => {
    // Numero que nao bate tem que desfazer o CONFERIDA, senao a fatura fica conferida exibindo diferenca.
    const status = await statusPeloExtrato(tx, contaId, competencia, valorCentavos);
    await tx.fatura.upsert({
      where: { contaId_competencia: { contaId, competencia } },
      update: { valorRealCentavos: valorCentavos, status },
      create: {
        contaId,
        competencia,
        valorRealCentavos: valorCentavos,
        status,
        dataFechamento: diaNaCompetencia(competencia, diaFechamento),
        dataVencimento: diaNaCompetencia(competencia, diaVencimento),
      },
    });
  });
  return { ok: true };
}

export async function travarFatura(
  contaId: string,
  competencia: string,
  membroId: string | null,
): Promise<ResultadoTrava> {
  return prisma.$transaction(async (tx) => {
    const fatura = await tx.fatura.findUnique({
      where: { contaId_competencia: { contaId, competencia } },
      select: { id: true, status: true, valorRealCentavos: true },
    });
    if (!fatura) return { ok: false, motivo: 'NAO_EXISTE' };
    if (fatura.status === 'TRAVADA') return { ok: false, motivo: 'FATURA_TRAVADA' };
    if (fatura.valorRealCentavos === null) return { ok: false, motivo: 'SEM_EXTRATO' };

    await tx.fatura.update({
      where: { id: fatura.id },
      data: {
        status: 'TRAVADA',
        travadaEm: new Date(),
        ...(membroId ? { travadaPorMembroId: membroId } : {}),
      },
    });
    await auditar(tx, fatura.id, 'TRAVAR', membroId, {
      de: fatura.status,
      para: 'TRAVADA',
      valorRealCentavos: fatura.valorRealCentavos,
    });
    return { ok: true };
  });
}

export async function destravarFatura(
  contaId: string,
  competencia: string,
  membroId: string | null,
): Promise<ResultadoTrava> {
  return prisma.$transaction(async (tx) => {
    const fatura = await tx.fatura.findUnique({
      where: { contaId_competencia: { contaId, competencia } },
      select: { id: true, status: true, valorRealCentavos: true },
    });
    if (!fatura) return { ok: false, motivo: 'NAO_EXISTE' };
    if (fatura.status !== 'TRAVADA') return { ok: false, motivo: 'NAO_ESTAVA_TRAVADA' };

    const status = await statusPeloExtrato(tx, contaId, competencia, fatura.valorRealCentavos);
    await tx.fatura.update({
      where: { id: fatura.id },
      data: { status, travadaEm: null, travadaPorMembroId: null },
    });
    await auditar(tx, fatura.id, 'DESTRAVAR', membroId, {
      de: 'TRAVADA',
      para: status,
      valorRealCentavos: fatura.valorRealCentavos,
    });
    return { ok: true };
  });
}

export async function carregarFatura(
  contaId: string,
  competencia: string,
): Promise<{ valorRealCentavos: number | null; status: StatusFatura } | null> {
  return prisma.fatura.findUnique({
    where: { contaId_competencia: { contaId, competencia } },
    select: { valorRealCentavos: true, status: true },
  });
}

export async function carregarTravadasAoRedor(
  competencia: string,
  raio: number = RAIO_DA_FATURA,
): Promise<FaturaTravada[]> {
  return prisma.fatura.findMany({
    where: {
      status: 'TRAVADA',
      competencia: {
        gte: avancarCompetencia(competencia, -raio),
        lte: avancarCompetencia(competencia, raio),
      },
    },
    select: { contaId: true, competencia: true },
  });
}
