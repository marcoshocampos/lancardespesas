'use server';

import type { Categoria, Conta, Membro, Terceiro, TipoConta } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { MAXIMO_DO_NOME_DO_TERCEIRO } from '@/domain/terceiro';
import { auth } from '../auth';
import { prisma } from '../db';
import {
  arquivarCategoria,
  arquivarTerceiro,
  criarCategoria,
  criarTerceiro,
  definirQuemAbsorveSobra,
  editarCategoria,
  editarConta,
  editarMembro,
  editarTerceiro,
  type ResultadoConfiguracao,
  criarConta,
} from '../repositorios/configuracao';

const identificador = z.string().min(1, 'Identificador obrigatório');
const booleano = z.boolean();
const cor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use uma cor no formato #RRGGBB');
const nome = z
  .string()
  .trim()
  .min(1, 'Nome obrigatório')
  .max(40, 'Nome com no máximo 40 caracteres');
const diaDoMes = z.number().int().min(1).max(31).nullable();

const esquemaNomeECor = z.object({ nome, cor });

const esquemaTerceiro = z.object({
  nome: z
    .string()
    .trim()
    .min(1, 'Nome obrigatório')
    .max(MAXIMO_DO_NOME_DO_TERCEIRO, `Nome com no máximo ${MAXIMO_DO_NOME_DO_TERCEIRO} caracteres`),
});

const esquemaContaBase = z.object({
  nome,
  cor,
  diaFechamento: diaDoMes,
  diaVencimento: diaDoMes,
  ativa: booleano,
});

async function exigirSessao() {
  const sessao = await auth();
  if (!sessao?.user) throw new Error('Não autenticado');
  return sessao;
}

function revalidarTelasQueMostramConfiguracao(): void {
  revalidatePath('/despesas');
  revalidatePath('/resumo');
  revalidatePath('/configuracoes');
}

function comRevalidacao<T>(resultado: ResultadoConfiguracao<T>): ResultadoConfiguracao<T> {
  if (resultado.ok) revalidarTelasQueMostramConfiguracao();
  return resultado;
}

const CAMPOS_DE_CARTAO = ['diaFechamento', 'diaVencimento'] as const;

export type CampoDeCartao = (typeof CAMPOS_DE_CARTAO)[number];

const ROTULO_DO_CAMPO: Record<CampoDeCartao, string> = {
  diaFechamento: 'dia de fechamento',
  diaVencimento: 'dia de vencimento',
};

export type RecusaDiasDeCartao = {
  ok: false;
  motivo: 'CARTAO_SEM_DIAS';
  campos: CampoDeCartao[];
  mensagem: string;
};

export type ResultadoEdicaoConta = ResultadoConfiguracao<Conta> | RecusaDiasDeCartao;

function mensagemDeCartaoSemDias(campos: CampoDeCartao[]): string {
  const faltando = campos.map((campo) => ROTULO_DO_CAMPO[campo]).join(' e do ');
  return `Conta de cartão precisa do ${faltando}.`;
}

function esquemaDeConta(tipo: TipoConta) {
  return esquemaContaBase.superRefine((dados, ctx) => {
    if (tipo !== 'CARTAO') return;
    for (const campo of CAMPOS_DE_CARTAO) {
      if (dados[campo] === null) {
        ctx.addIssue({ code: 'custom', path: [campo], message: mensagemDeCartaoSemDias([campo]) });
      }
    }
  });
}

function camposDeCartaoFaltando(erro: z.ZodError): CampoDeCartao[] {
  const faltando: CampoDeCartao[] = [];
  for (const problema of erro.issues) {
    if (problema.code !== 'custom' || problema.path.length !== 1) continue;
    const alvo = problema.path[0];
    if (typeof alvo !== 'string') continue;
    const campo = CAMPOS_DE_CARTAO.find((candidato) => candidato === alvo);
    if (campo) faltando.push(campo);
  }
  return faltando;
}

export async function acaoEditarConta(id: string, dados: unknown): Promise<ResultadoEdicaoConta> {
  await exigirSessao();
  const alvo = identificador.parse(id);

  const conta = await prisma.conta.findUnique({ where: { id: alvo }, select: { tipo: true } });
  if (conta === null) return { ok: false, motivo: 'NAO_ENCONTRADO' };

  // O tipo vem do banco, nunca do payload.
  const analise = esquemaDeConta(conta.tipo).safeParse(dados);
  if (!analise.success) {
    const faltando = camposDeCartaoFaltando(analise.error);
    if (faltando.length !== analise.error.issues.length) throw analise.error;
    return {
      ok: false,
      motivo: 'CARTAO_SEM_DIAS',
      campos: faltando,
      mensagem: mensagemDeCartaoSemDias(faltando),
    };
  }

  return comRevalidacao(await editarConta(alvo, analise.data));
}

export async function acaoCriarCategoria(
  dados: unknown,
): Promise<ResultadoConfiguracao<Categoria>> {
  await exigirSessao();
  const entrada = esquemaNomeECor.parse(dados);
  return comRevalidacao(await criarCategoria(entrada));
}

export async function acaoEditarCategoria(
  id: string,
  dados: unknown,
): Promise<ResultadoConfiguracao<Categoria>> {
  await exigirSessao();
  const alvo = identificador.parse(id);
  const entrada = esquemaNomeECor.parse(dados);
  return comRevalidacao(await editarCategoria(alvo, entrada));
}

export async function acaoArquivarCategoria(
  id: string,
  arquivada: boolean,
): Promise<ResultadoConfiguracao<Categoria>> {
  await exigirSessao();
  const alvo = identificador.parse(id);
  return comRevalidacao(await arquivarCategoria(alvo, booleano.parse(arquivada)));
}

export async function acaoCriarTerceiro(dados: unknown): Promise<ResultadoConfiguracao<Terceiro>> {
  await exigirSessao();
  const entrada = esquemaTerceiro.parse(dados);
  return comRevalidacao(await criarTerceiro(entrada));
}

export async function acaoEditarTerceiro(
  id: string,
  dados: unknown,
): Promise<ResultadoConfiguracao<Terceiro>> {
  await exigirSessao();
  const alvo = identificador.parse(id);
  const entrada = esquemaTerceiro.parse(dados);
  return comRevalidacao(await editarTerceiro(alvo, entrada));
}

export async function acaoArquivarTerceiro(
  id: string,
  arquivado: boolean,
): Promise<ResultadoConfiguracao<Terceiro>> {
  await exigirSessao();
  const alvo = identificador.parse(id);
  return comRevalidacao(await arquivarTerceiro(alvo, booleano.parse(arquivado)));
}

export async function acaoEditarMembro(
  id: string,
  dados: unknown,
): Promise<ResultadoConfiguracao<Membro>> {
  await exigirSessao();
  const alvo = identificador.parse(id);
  const entrada = esquemaNomeECor.parse(dados);
  return comRevalidacao(await editarMembro(alvo, entrada));
}

export async function acaoDefinirQuemAbsorveSobra(
  membroId: string,
): Promise<ResultadoConfiguracao<Membro>> {
  await exigirSessao();
  const alvo = identificador.parse(membroId);
  return comRevalidacao(await definirQuemAbsorveSobra(alvo));
}

const esquemaCriacaoDeConta = esquemaContaBase
  .omit({ ativa: true })
  .extend({ tipo: z.enum(['CARTAO', 'EXTERNA']) });

export async function acaoCriarConta(dados: unknown): Promise<ResultadoEdicaoConta> {
  await exigirSessao();

  const tipagem = esquemaCriacaoDeConta.safeParse(dados);
  if (!tipagem.success) throw tipagem.error;

  const analise = esquemaDeConta(tipagem.data.tipo).safeParse({ ...tipagem.data, ativa: true });
  if (!analise.success) {
    const faltando = camposDeCartaoFaltando(analise.error);
    if (faltando.length !== analise.error.issues.length) throw analise.error;
    return {
      ok: false,
      motivo: 'CARTAO_SEM_DIAS',
      campos: faltando,
      mensagem: mensagemDeCartaoSemDias(faltando),
    };
  }

  const resultado = await criarConta({
    nome: analise.data.nome,
    tipo: tipagem.data.tipo,
    cor: analise.data.cor,
    diaFechamento: analise.data.diaFechamento,
    diaVencimento: analise.data.diaVencimento,
  });
  if (resultado.ok) revalidatePath('/configuracoes');
  return resultado;
}
