'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { competenciaBaseDaFatura } from '@/domain/competencia';
import { MAXIMO_DE_PARCELAS } from '@/domain/divisao';
import { MAXIMO_DE_PARTES } from '@/domain/partes';
import { MAXIMO_DO_NOME_DO_TERCEIRO } from '@/domain/terceiro';
import { auth } from '../auth';
import {
  type EntradaLancamento,
  criarLancamento,
  editarLancamento,
  excluirLancamento,
  marcarPago,
  marcarReembolso,
  restaurarLancamento,
} from '../repositorios/lancamento';

const esquemaParte = z.discriminatedUnion('destino', [
  z.object({ destino: z.literal('MEMBRO'), membroId: z.string().min(1), valorCentavos: z.number().int() }),
  z.object({ destino: z.literal('CONJUNTO'), valorCentavos: z.number().int() }),
  z.object({
    destino: z.literal('TERCEIRO'),
    terceiroNome: z.string().trim().max(MAXIMO_DO_NOME_DO_TERCEIRO),
    valorCentavos: z.number().int(),
  }),
]);

const esquema = z
  .object({
    descricao: z.string().trim().min(1, 'Descrição obrigatória').max(120),
    valorCentavos: z.number().int('Valor deve ser inteiro em centavos'),
    origemValor: z.enum(['POR_PARCELA', 'TOTAL']),
    dataCompra: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve ser AAAA-MM-DD'),
    numeroParcelas: z.number().int().min(1).max(MAXIMO_DE_PARCELAS),
    escopo: z.enum(['PESSOAL', 'CONJUNTO']),
    contaId: z.string().min(1),
    categoriaId: z.string().min(1),
    membroId: z.string().optional(),
    ehReembolso: z.boolean().optional(),
    terceiroNome: z.string().trim().max(MAXIMO_DO_NOME_DO_TERCEIRO).optional(),
    partes: z.array(esquemaParte).max(MAXIMO_DE_PARTES).optional(),
    fatura: z.string().regex(/^\d{4}-\d{2}$/).optional(),
    parcelaInicial: z.number().int().min(1).max(MAXIMO_DE_PARCELAS).optional(),
  })
  .refine((d) => (d.parcelaInicial ?? 1) <= d.numeroParcelas, {
    message: 'A parcela inicial passa do número de parcelas',
    path: ['parcelaInicial'],
  });

const esquemaAlcance = z.enum(['SO_ESTA', 'ESTA_E_SEGUINTES', 'TODAS']);
const esquemaNumero = z.number().int().min(1).max(MAXIMO_DE_PARCELAS);

function paraEntrada(dados: z.infer<typeof esquema>, numero: number): EntradaLancamento {
  const { fatura, ...resto } = dados;
  return fatura ? { ...resto, competenciaManual: competenciaBaseDaFatura(fatura, numero) } : resto;
}

async function exigirSessao() {
  const sessao = await auth();
  if (!sessao?.user) throw new Error('Não autenticado');
  return sessao;
}

export async function acaoCriarLancamento(dados: unknown) {
  await exigirSessao();
  const lido = esquema.parse(dados);
  const resultado = await criarLancamento(paraEntrada(lido, lido.parcelaInicial ?? 1));
  revalidatePath('/despesas');
  return resultado;
}

export async function acaoEditarLancamento(
  id: string,
  versao: number,
  dados: unknown,
  alcance: unknown = 'TODAS',
  numero?: unknown,
) {
  await exigirSessao();
  const lido = esquema.parse(dados);
  const qual = esquemaAlcance.parse(alcance);
  const k = numero === undefined ? undefined : esquemaNumero.parse(numero);
  const resultado = await editarLancamento(id, versao, paraEntrada(lido, k ?? 1), qual, k);
  revalidatePath('/despesas');
  return resultado;
}

export async function acaoExcluirLancamento(
  id: string,
  versao: number,
  alcance: unknown = 'TODAS',
  numero?: unknown,
) {
  await exigirSessao();
  const qual = esquemaAlcance.parse(alcance);
  const k = numero === undefined ? undefined : esquemaNumero.parse(numero);
  const resultado = await excluirLancamento(id, versao, qual, k);
  revalidatePath('/despesas');
  return resultado;
}

const esquemaReembolso = z.object({
  id: z.string().min(1),
  versao: z.number().int().min(1),
  numero: z.number().int().min(1),
  recebido: z.boolean(),
  parteId: z.string().min(1).optional(),
});

export async function acaoMarcarReembolso(dados: unknown) {
  await exigirSessao();
  const { id, versao, numero, recebido, parteId } = esquemaReembolso.parse(dados);
  const resultado = await marcarReembolso(id, versao, numero, recebido, parteId);
  if (resultado.ok) {
    revalidatePath('/resumo');
    revalidatePath('/despesas');
  }
  return resultado;
}

const esquemaPago = z.object({
  id: z.string().min(1),
  versao: z.number().int().min(1),
  numero: z.number().int().min(1),
  pago: z.boolean(),
});

export async function acaoMarcarPago(dados: unknown) {
  await exigirSessao();
  const { id, versao, numero, pago } = esquemaPago.parse(dados);
  const resultado = await marcarPago(id, versao, numero, pago);
  if (resultado.ok) revalidatePath('/despesas');
  return resultado;
}

export async function acaoRestaurarLancamento(id: string, versao: number) {
  await exigirSessao();
  const resultado = await restaurarLancamento(id, versao);
  if (resultado.ok) {
    revalidatePath('/despesas');
    revalidatePath('/resumo');
    revalidatePath('/lixeira');
  }
  return resultado;
}
