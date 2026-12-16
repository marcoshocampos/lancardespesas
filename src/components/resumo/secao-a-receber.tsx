'use client';

import { useState, useTransition } from 'react';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { agruparPorTerceiro, type GrupoDoTerceiro } from '@/domain/a-receber';
import { montarCobranca } from '@/domain/cobranca';
import { formatarBRL } from '@/domain/money';
import { acaoMarcarReembolso } from '@/server/actions/lancamento';
import type { LinhaAReceber } from '@/server/repositorios/resumo';

type Sincronia = {
  versaoDe: (linha: LinhaAReceber) => number;
  irmaoEmAndamento: (linha: LinhaAReceber) => boolean;
  comecou: (lancamentoId: string) => void;
  terminou: (lancamentoId: string, versao: number | null) => void;
};

export function SecaoAReceber({ linhas }: { linhas: LinhaAReceber[] }) {
  // As partes de uma compra dividem a versao: sem isto, o segundo toque rapido manda a versao velha.
  const [emAndamento, setEmAndamento] = useState<ReadonlyMap<string, number>>(new Map());
  const [versoes, setVersoes] = useState<ReadonlyMap<string, number>>(new Map());

  if (linhas.length === 0) return null;

  const sincronia: Sincronia = {
    versaoDe: (linha) => Math.max(linha.versao, versoes.get(linha.lancamentoId) ?? 0),
    irmaoEmAndamento: (linha) => (emAndamento.get(linha.lancamentoId) ?? 0) > 0,
    comecou: (lancamentoId) =>
      setEmAndamento((atual) => new Map(atual).set(lancamentoId, (atual.get(lancamentoId) ?? 0) + 1)),
    terminou: (lancamentoId, versao) => {
      setEmAndamento((atual) => new Map(atual).set(lancamentoId, Math.max(0, (atual.get(lancamentoId) ?? 0) - 1)));
      if (versao !== null) {
        setVersoes((atual) => new Map(atual).set(lancamentoId, Math.max(versao, atual.get(lancamentoId) ?? 0)));
      }
    },
  };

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
          <GrupoAReceber key={grupo.terceiroId ?? 'sem-terceiro'} grupo={grupo} sincronia={sincronia} />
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

async function copiarCobranca(texto: string, terceiroNome: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(texto);
    toast.success(`Cobrança de ${terceiroNome} copiada.`);
  } catch {
    toast.error('Não foi possível copiar.');
  }
}

function GrupoAReceber({ grupo, sincronia }: { grupo: GrupoDoTerceiro<LinhaAReceber>; sincronia: Sincronia }) {
  const idTitulo = `a-receber-de-${grupo.terceiroId ?? 'sem-terceiro'}`;
  const terceiroNome = grupo.terceiroNome;
  const cobranca = terceiroNome === null ? null : montarCobranca(terceiroNome, grupo.linhas);

  return (
    <section aria-labelledby={idTitulo}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-borda-suave pb-1.5">
        <h3 id={idTitulo} className="text-sm font-medium text-tinta">
          {terceiroNome ?? 'Sem terceiro'}
        </h3>
        <div className="flex items-center gap-3">
          <p className="text-xs text-tinta-fraca">
            <ValorEmAberto aberto={grupo.abertoCentavos} total={grupo.totalCentavos} />
          </p>
          {cobranca !== null && terceiroNome !== null && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="-my-0.5"
              onClick={() => copiarCobranca(cobranca, terceiroNome)}
              aria-label={`Copiar cobrança de ${terceiroNome}`}
            >
              <Copy aria-hidden="true" />
              Copiar cobrança
            </Button>
          )}
        </div>
      </div>

      <ul className="divide-y divide-borda-suave">
        {grupo.linhas.map((linha) => (
          <ItemAReceber key={chaveDoItem(linha)} linha={linha} sincronia={sincronia} />
        ))}
      </ul>
    </section>
  );
}

function ItemAReceber({ linha, sincronia }: { linha: LinhaAReceber; sincronia: Sincronia }) {
  // Otimista: sem isso o controle fica parado e a pessoa clica de novo, mandando a marca contraria.
  const [recebido, setRecebido] = useState(linha.recebido);
  const [pendente, iniciar] = useTransition();

  const bloqueado = pendente || sincronia.irmaoEmAndamento(linha);
  const idRotulo = `a-receber-${chaveDoItem(linha)}`;
  const dono = linha.escopo === 'CONJUNTO' ? 'Conjunto' : (linha.membroNome ?? 'sem pessoa');

  function alternar(proximo: boolean) {
    setRecebido(proximo);
    sincronia.comecou(linha.lancamentoId);
    iniciar(async () => {
      let versaoNova: number | null = null;
      try {
        const resultado = await acaoMarcarReembolso({
          id: linha.lancamentoId,
          versao: sincronia.versaoDe(linha),
          numero: linha.numero,
          recebido: proximo,
          ...(linha.parteId !== null ? { parteId: linha.parteId } : {}),
        });
        if (resultado.ok) {
          versaoNova = resultado.versao;
        } else {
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
      } finally {
        sincronia.terminou(linha.lancamentoId, versaoNova);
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
            disabled={bloqueado}
            aria-labelledby={idRotulo}
          />
        </span>
      </div>
    </li>
  );
}
