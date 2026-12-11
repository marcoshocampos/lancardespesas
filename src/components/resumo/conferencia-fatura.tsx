'use client';

import { useState, useTransition, type FormEvent } from 'react';
import type { StatusFatura } from '@prisma/client';
import { toast } from 'sonner';
import { SeloConferencia } from '@/components/resumo/selo-conferencia';
import { TravaFatura } from '@/components/resumo/trava-fatura';
import { Button } from '@/components/ui/button';
import { CampoValor } from '@/components/ui/campo-valor';
import { Label } from '@/components/ui/label';
import { conferir } from '@/domain/conferencia';
import { reaisParaCentavos } from '@/domain/money';
import { acaoRegistrarValorReal } from '@/server/actions/fatura';

type Props = {
  contaId: string;
  competencia: string;
  nome: string;
  somado: number;
  valorReal: number | null;
  status: StatusFatura;
};

function textoDoEstado(status: StatusFatura): string {
  // switch sem default de proposito: enum novo vira erro de tipo aqui.
  switch (status) {
    case 'ABERTA':
      return 'Fatura aberta.';
    case 'CONFERIDA':
      return 'Fatura conferida.';
    case 'TRAVADA':
      return 'Fatura travada: o valor do extrato não pode mais ser alterado.';
  }
}

export function ConferenciaFatura({
  contaId,
  competencia,
  nome,
  somado,
  valorReal,
  status,
}: Props) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const conferencia = conferir(somado, valorReal);
  const travada = status === 'TRAVADA';

  const idCampo = `extrato-${contaId}`;
  const idEstado = `estado-fatura-${contaId}`;

  // onSubmit com preventDefault, nunca action={}: o React 19 reseta o campo e apaga o extrato na recusa.
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);

    setErro(null);

    let valorCentavos: number;
    try {
      valorCentavos = reaisParaCentavos(String(dados.get('valorReal') ?? ''));
    } catch {
      setErro('Valor inválido. Use o formato 1.234,56.');
      return;
    }

    iniciar(async () => {
      try {
        const resultado = await acaoRegistrarValorReal({ contaId, competencia, valorCentavos });
        if (!resultado.ok) {
          setErro('Essa fatura está travada. Destrave para registrar um novo valor do extrato.');
          return;
        }
        toast.success(`Valor do extrato de ${nome} registrado`);
      } catch (e) {
        setErro(e instanceof Error ? e.message : 'Não foi possível salvar.');
      }
    });
  }

  return (
    <section
      aria-label={`Conferência da fatura ${nome}`}
      className="rounded-caixa border border-borda bg-superficie px-5 py-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-medium text-tinta">{nome}</h2>
            <SeloConferencia situacao={conferencia.situacao} diferenca={conferencia.diferenca} />
          </div>
          <p id={idEstado} className="mt-1 text-xs text-tinta-fraca">
            {textoDoEstado(status)}
          </p>
        </div>

        <form onSubmit={enviar} className="flex items-end gap-2">
          <div className="space-y-1.5">
            <Label htmlFor={idCampo} className="text-xs font-normal text-tinta-fraca">
              Valor do extrato
            </Label>
            {/* A key forca o CampoValor a reler o valor gravado: ele so le o inicial na montagem. */}
            <CampoValor
              key={valorReal ?? 'vazio'}
              id={idCampo}
              name="valorReal"
              permitirNegativo
              valorInicial={valorReal}
              disabled={travada}
              aria-describedby={idEstado}
              className="w-32"
            />
          </div>
          <Button type="submit" disabled={travada || pendente}>
            {pendente ? 'Salvando…' : 'Conferir'}
          </Button>
        </form>

        {/* Fora do form de proposito: travar e gesto proprio, com confirmacao. */}
        <TravaFatura
          contaId={contaId}
          competencia={competencia}
          nome={nome}
          travada={travada}
          temExtrato={valorReal !== null}
        />
      </div>

      {erro && (
        <p role="alert" className="mt-3 text-sm text-negativo">
          {erro}
        </p>
      )}
    </section>
  );
}
