import { Badge } from '@/components/ui/badge';
import type { SituacaoConferencia } from '@/domain/conferencia';
import { formatarBRL } from '@/domain/money';

function selo(
  situacao: SituacaoConferencia,
  diferenca: number | null,
): { texto: string; classe: string } {
  switch (situacao) {
    case 'BATE':
      return { texto: 'bate com o extrato', classe: 'bg-positivo-fundo text-positivo' };
    case 'FALTA_LANCAR':
      return {
        texto: `falta lançar ${formatarBRL(diferenca ?? 0)}`,
        classe: 'bg-atencao-fundo text-atencao',
      };
    case 'SOBRA_LANCAMENTO':
      return {
        texto: `${formatarBRL(Math.abs(diferenca ?? 0))} a mais que o extrato`,
        classe: 'bg-atencao-fundo text-atencao',
      };
    case 'SEM_EXTRATO':
      return { texto: 'aguardando o extrato', classe: 'bg-realce text-tinta-fraca' };
  }
}

export function SeloConferencia({
  situacao,
  diferenca,
}: {
  situacao: SituacaoConferencia;
  diferenca: number | null;
}) {
  const { texto, classe } = selo(situacao, diferenca);

  return (
    <Badge variant="secondary" className={classe}>
      {texto}
    </Badge>
  );
}
