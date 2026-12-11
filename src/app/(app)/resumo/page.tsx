import { FaixaCompetencia } from '@/components/casco/faixa-competencia';
import { CartoesResumo } from '@/components/resumo/cartoes-resumo';
import { ConferenciaFatura } from '@/components/resumo/conferencia-fatura';
import { MatrizResumo } from '@/components/resumo/matriz-resumo';
import { SecaoAReceber } from '@/components/resumo/secao-a-receber';
import { calcularResumo } from '@/domain/totais';
import { prisma } from '@/server/db';
import { carregarFatura } from '@/server/repositorios/fatura';
import {
  carregarParcelasDaCompetencia,
  carregarReembolsosDaCompetencia,
} from '@/server/repositorios/resumo';
import { competenciaAtual } from '@/app/competencia-atual';

type Props = { searchParams: Promise<{ competencia?: string }> };

export default async function Resumo({ searchParams }: Props) {
  const { competencia = competenciaAtual() } = await searchParams;

  const [membros, todasAsContas, parcelas, aReceber] = await Promise.all([
    prisma.membro.findMany({ where: { ativo: true }, orderBy: { criadoEm: 'asc' } }),
    prisma.conta.findMany({ orderBy: { ordem: 'asc' } }),
    carregarParcelasDaCompetencia(competencia),
    carregarReembolsosDaCompetencia(competencia),
  ]);

  const membroIds = membros.map((m) => m.id);

  const comParcelaNoMes = new Set(parcelas.map((p) => p.contaId));
  const contasDoMes = todasAsContas.filter((c) => c.ativa || comParcelaNoMes.has(c.id));

  const resumo = calcularResumo(parcelas, membroIds, contasDoMes.map((c) => c.id));

  // Inclui cartao aposentado com parcela no mes: senao a matriz mostra o Somado sem a conferencia.
  const contasCartao = contasDoMes.filter((c) => c.tipo === 'CARTAO');
  const faturasPorConta = Object.fromEntries(
    await Promise.all(
      contasCartao.map(async (c) => [c.id, await carregarFatura(c.id, competencia)] as const),
    ),
  );

  const valoresReaisPorConta = Object.fromEntries(
    contasCartao.map((c) => [c.id, faturasPorConta[c.id]?.valorRealCentavos ?? null] as const),
  );

  return (
    <div className="mx-auto max-w-4xl p-6">
      <FaixaCompetencia competencia={competencia} rota="/resumo" />

      <h1 className="mt-4 mb-4 text-xl font-semibold">Resumo</h1>
      <CartoesResumo
        resumo={resumo}
        membros={membros}
        contasCartao={contasCartao}
        valoresReaisPorConta={valoresReaisPorConta}
      />
      <MatrizResumo
        resumo={resumo}
        competencia={competencia}
        membros={membros}
        nomesDeConta={Object.fromEntries(contasDoMes.map((c) => [c.id, c.nome]))}
      />
      <SecaoAReceber linhas={aReceber} />

      <div className="mt-4 space-y-3">
        {contasCartao.map((c) => (
          <ConferenciaFatura
            key={c.id}
            contaId={c.id}
            competencia={competencia}
            nome={c.nome}
            somado={resumo.somado[c.id] ?? 0}
            valorReal={faturasPorConta[c.id]?.valorRealCentavos ?? null}
            status={faturasPorConta[c.id]?.status ?? 'ABERTA'}
          />
        ))}
      </div>
    </div>
  );
}
