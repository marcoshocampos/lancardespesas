'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { auth } from '../auth';
import { membroDaSessao } from '../membro-da-sessao';
import { destravarFatura, registrarValorReal, travarFatura } from '../repositorios/fatura';

const alvoDaFatura = {
  contaId: z.string().min(1),
  competencia: z.string().regex(/^\d{4}-\d{2}$/),
};

const esquema = z.object({ ...alvoDaFatura, valorCentavos: z.number().int() });

export async function acaoRegistrarValorReal(dados: unknown) {
  const sessao = await auth();
  if (!sessao?.user) throw new Error('Não autenticado');

  const { contaId, competencia, valorCentavos } = esquema.parse(dados);
  const resultado = await registrarValorReal(contaId, competencia, valorCentavos);
  if (resultado.ok) revalidatePath('/resumo');
  return resultado;
}

const esquemaTrava = z.object(alvoDaFatura);

export async function acaoTravarFatura(dados: unknown) {
  const sessao = await auth();
  if (!sessao?.user) throw new Error('Não autenticado');

  const { contaId, competencia } = esquemaTrava.parse(dados);
  // O membro vem da sessao, nunca do que o cliente afirma.
  const resultado = await travarFatura(contaId, competencia, await membroDaSessao());
  if (resultado.ok) {
    revalidatePath('/resumo');
    revalidatePath('/despesas');
  }
  return resultado;
}

export async function acaoDestravarFatura(dados: unknown) {
  const sessao = await auth();
  if (!sessao?.user) throw new Error('Não autenticado');

  const { contaId, competencia } = esquemaTrava.parse(dados);
  // O membro vem da sessao, nunca do que o cliente afirma.
  const resultado = await destravarFatura(contaId, competencia, await membroDaSessao());
  if (resultado.ok) {
    revalidatePath('/resumo');
    revalidatePath('/despesas');
  }
  return resultado;
}
