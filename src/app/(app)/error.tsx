'use client';

import { TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
  retry: () => void;
};

export default function ErroDoApp({ error, retry }: Props) {
  return (
    <div className="mx-auto max-w-2xl p-6">
      <div
        role="alert"
        className="flex items-start gap-3 rounded-caixa border border-negativo/20 bg-negativo-fundo p-6"
      >
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-negativo" />

        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-negativo">
            Não foi possível montar esta tela
          </h1>

          {/* Nao afirma dado incoerente: esta fronteira pega qualquer erro, ate um tropeco do Neon. */}
          <p className="mt-2 text-sm text-tinta">
            O erro ficou registrado no servidor. Se foi coisa passageira — uma conexão que caiu no
            meio, por exemplo —, tentar de novo resolve.
          </p>

          <p className="mt-2 text-sm text-tinta">
            Se repetir, não adianta insistir: aí é dado que precisa ser olhado.
          </p>

          {error.digest && (
            <p className="mt-3 text-xs text-tinta-fraca">
              Ocorrência no log: <span className="font-mono">{error.digest}</span>
            </p>
          )}

          {/* retry, e nao reset: reset remonta sem nova busca e nunca recupera erro de Server Component. */}
          <Button type="button" className="mt-4" onClick={retry}>
            Tentar de novo
          </Button>
        </div>
      </div>
    </div>
  );
}
