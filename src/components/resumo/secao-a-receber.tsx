'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { agruparPorTerceiro, type GrupoDoTerceiro } from '@/domain/a-receber';
import { formatarBRL } from '@/domain/money';
import { acaoMarcarReembolso } from '@/server/actions/lancamento';
import type { LinhaAReceber } from '@/server/repositorios/resumo';

export function SecaoAReceber({ linhas }: { linhas: LinhaAReceber[] }) {
  if (linhas.length === 0) return null;

  const total = linhas.reduce((acc, l) => acc + l.valorCentavos, 0);
  const aberto = linhas.filter((l) => !l.recebido).reduce((acc, l) => acc + l.valorCentavos, 0);

  return (
    <section
      aria-label="A receber de terceiros"
      className="mt-4 rounded-caixa border border-borda bg-superficie px-5 py-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-sm font-medium text-tinta">A receber de terceiros</h2>
        <p className="text-xs text-tinta-fraca">
          <ValorEmAberto aberto={aberto} total={total} />
        </p>
      </div>

      <div className="mt-3 space-y-4">
        {agruparPorTerceiro(linhas).map((grupo) => (
          <GrupoAReceber key={grupo.terceiroId ?? 'sem-terceiro'} grupo={grupo} />
        ))}
      </div>
    </section>
  );
}

function ValorEmAberto({ aberto, total }: { aberto: number; total: number }) {
  return aberto === total ? (
    <>
      <span className="tabular-nums">{formatarBRL(total)}</span> em aberto
    </>
  ) : (
    <>
      <span className="tabular-nums">{formatarBRL(aberto)}</span> em aberto, de{' '}
      <span className="tabular-nums">{formatarBRL(total)}</span>
    </>
  );
}

function chaveDoItem(linha: LinhaAReceber): string {
  return `${linha.lancamentoId}-${linha.numero}-${linha.parteId ?? 'inteira'}`;
}

function GrupoAReceber({ grupo }: { grupo: GrupoDoTerceiro<LinhaAReceber> }) {
  const idTitulo = `a-receber-de-${grupo.terceiroId ?? 'sem-terceiro'}`;

  return (
    <section aria-labelledby={idTitulo}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-borda-suave pb-1.5">
        <h3 id={idTitulo} className="text-sm font-medium text-tinta">
          {grupo.terceiroNome ?? 'Sem terceiro'}
        </h3>
        <p className="text-xs text-tinta-fraca">
          <ValorEmAberto aberto={grupo.abertoCentavos} total={grupo.totalCentavos} />
        </p>
      </div>

      <ul className="divide-y divide-borda-suave">
        {grupo.linhas.map((linha) => (
          <ItemAReceber key={chaveDoItem(linha)} linha={linha} />
        ))}
      </ul>
    </section>
  );
}

function ItemAReceber({ linha }: { linha: LinhaAReceber }) {
  // Otimista: sem isso o controle fica parado e a pessoa clica de novo, mandando a marca contraria.
  const [recebido, setRecebido] = useState(linha.recebido);
  const [pendente, iniciar] = useTransition();

  const idRotulo = `a-receber-${chaveDoItem(linha)}`;
  const dono = linha.escopo === 'CONJUNTO' ? 'Conjunto' : (linha.membroNome ?? 'sem pessoa');

  function alternar(proximo: boolean) {
    setRecebido(proximo);
    iniciar(async () => {
      try {
        const resultado = await acaoMarcarReembolso({
          id: linha.lancamentoId,
          versao: linha.versao,
          numero: linha.numero,
          recebido: proximo,
          ...(linha.parteId !== null ? { parteId: linha.parteId } : {}),
        });
        if (!resultado.ok) {
          setRecebido(!proximo);
          toast.error(
            resultado.motivo === 'CONFLITO'
              ? 'Alguém mexeu neste lançamento. Recarregue a página.'
              : 'Não foi possível marcar.',
          );
        }
      } catch {
        setRecebido(!proximo);
        toast.error('Não foi possível marcar.');
      }
    });
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
      <div className="min-w-0">
        <p id={idRotulo} className={`truncate text-sm ${recebido ? 'text-tinta-fraca' : 'text-tinta'}`}>
          {linha.descricao}
          {linha.numeroParcelas > 1 && (
            <span className="ml-1.5 text-xs text-tinta-fraca tabular-nums">
              {linha.numero}/{linha.numeroParcelas}
            </span>
          )}
        </p>
        <p className="mt-0.5 text-xs text-tinta-fraca">
          pago por {dono} no {linha.contaNome}
          {linha.parteId !== null && (
            <>
              {' '}
              · parte de <span className="tabular-nums">{formatarBRL(linha.parcelaValorCentavos)}</span>
            </>
          )}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <span className={`text-sm tabular-nums ${recebido ? 'text-tinta-fraca line-through' : 'text-tinta'}`}>
          {formatarBRL(linha.valorCentavos)}
        </span>
        <span className="flex items-center gap-2">
          <span className="text-xs text-tinta-fraca">Recebido</span>
          <Switch
            checked={recebido}
            onCheckedChange={alternar}
            disabled={pendente}
            aria-labelledby={idRotulo}
          />
        </span>
      </div>
    </li>
  );
}
