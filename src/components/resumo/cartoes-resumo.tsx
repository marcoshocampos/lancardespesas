import { SeloConferencia } from '@/components/resumo/selo-conferencia';
import { conferir } from '@/domain/conferencia';
import { formatarBRL } from '@/domain/money';
import { COLUNA_TOTAL, type ResumoMes } from '@/domain/totais';

type Membro = { id: string; nome: string; cor: string };
type ContaCartao = { id: string; nome: string };

type Props = {
  resumo: ResumoMes;
  membros: Membro[];
  contasCartao: ContaCartao[];
  valoresReaisPorConta: Record<string, number | null>;
};

const CLASSE_CARTAO = 'rounded-caixa border border-borda bg-superficie px-5 py-4';

function CartaoMembro({ membro, resumo }: { membro: Membro; resumo: ResumoMes }) {
  const total = resumo.totalComReembolso[membro.id]?.[COLUNA_TOTAL] ?? 0;
  const proprio = resumo.pessoal[membro.id]?.[COLUNA_TOTAL] ?? 0;
  const metade = resumo.metade[membro.id]?.[COLUNA_TOTAL] ?? 0;
  const aReceber = resumo.reembolso[membro.id]?.[COLUNA_TOTAL] ?? 0;

  return (
    <div className={CLASSE_CARTAO}>
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-6 w-1 shrink-0 rounded-full"
          style={{ backgroundColor: membro.cor }}
        />
        <span className="text-sm font-medium text-tinta-fraca">{membro.nome}</span>
      </div>
      <p className="mt-2 text-right text-2xl font-semibold tabular-nums text-tinta">
        {formatarBRL(total)}
      </p>
      <p className="mt-1 text-right text-xs text-tinta-fraca">
        {formatarBRL(proprio)} próprio + {formatarBRL(metade)} da metade
        {aReceber !== 0 ? <> + {formatarBRL(aReceber)} a receber</> : null}
      </p>
    </div>
  );
}

function CartaoFatura({
  conta,
  somado,
  valorReal,
}: {
  conta: ContaCartao;
  somado: number;
  valorReal: number | null;
}) {
  const resultado = conferir(somado, valorReal);

  return (
    <div className={CLASSE_CARTAO}>
      <span className="text-sm font-medium text-tinta-fraca">Fatura {conta.nome}</span>
      <p className="mt-2 text-right text-2xl font-semibold tabular-nums text-tinta">
        {formatarBRL(somado)}
      </p>
      <div className="mt-1 flex justify-end">
        <SeloConferencia situacao={resultado.situacao} diferenca={resultado.diferenca} />
      </div>
    </div>
  );
}

export function CartoesResumo({ resumo, membros, contasCartao, valoresReaisPorConta }: Props) {
  return (
    <section aria-label="Totais do mês" className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
      {membros.map((membro) => (
        <CartaoMembro key={membro.id} membro={membro} resumo={resumo} />
      ))}
      {contasCartao.map((conta) => (
        <CartaoFatura
          key={conta.id}
          conta={conta}
          somado={resumo.somado[conta.id] ?? 0}
          valorReal={valoresReaisPorConta[conta.id] ?? null}
        />
      ))}
    </section>
  );
}
