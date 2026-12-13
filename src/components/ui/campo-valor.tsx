'use client';

import { useState, type ClipboardEvent } from 'react';
import { Input } from '@/components/ui/input';
import { formatarValorDoCampo, lerColagem, normalizarDigitacao } from '@/domain/money';

export type CampoValorProps = {
  id: string;
  /** O nome no FormData. O formulario le o texto com `reaisParaCentavos`, como sempre leu. */
  name: string;
  /** Centavos ja gravados, ou `null` para comecar vazio. */
  valorInicial: number | null;
  /** Lancamento (estorno) e conferencia (fatura com saldo credor) aceitam negativo; recorrente nao. */
  permitirNegativo: boolean;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  'aria-describedby'?: string | undefined;
  onMudar?: ((texto: string) => void) | undefined;
};

/**
 * Campo de dinheiro com a virgula de app de banco: os digitos entram pela
 * direita ("5000" mostra "50,00"). A regra e pura e mora em `src/domain/money.ts`
 * (`normalizarDigitacao`, `lerColagem`); aqui so se liga o campo a ela.
 *
 * Controlado, ao contrario dos outros campos dos formularios, porque o texto e
 * reescrito a cada tecla. Isso nao reabre o problema dos campos que voltam ao
 * valor inicial (ver o `onSubmit` de `painel-lancamento.tsx`): o estado e deste
 * componente, e um re-render do pai nao o apaga.
 *
 * Colar substitui o campo inteiro: e um valor de extrato, nao um pedaco dele.
 */
export function CampoValor({ valorInicial, permitirNegativo, className, onMudar, ...campo }: CampoValorProps) {
  const [texto, setTexto] = useState(valorInicial === null ? '' : formatarValorDoCampo(valorInicial));

  function mudar(proximo: string) {
    setTexto(proximo);
    onMudar?.(proximo);
  }

  function colar(evento: ClipboardEvent<HTMLInputElement>) {
    evento.preventDefault();
    const lido = lerColagem(evento.clipboardData.getData('text'), permitirNegativo);
    if (lido !== null) mudar(lido);
  }

  return (
    <Input
      {...campo}
      value={texto}
      onChange={(evento) => mudar(normalizarDigitacao(evento.target.value, permitirNegativo))}
      onPaste={colar}
      inputMode="numeric"
      autoComplete="off"
      placeholder="0,00"
      className={`text-right tabular-nums ${className ?? ''}`}
    />
  );
}
