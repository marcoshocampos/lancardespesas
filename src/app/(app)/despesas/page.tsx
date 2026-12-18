import { cookies } from 'next/headers';
import { FaixaCompetencia } from '@/components/casco/faixa-competencia';
import { BarraBusca } from '@/components/despesas/barra-busca';
import { FaixaRecorrentes } from '@/components/despesas/faixa-recorrentes';
import { GradeLancamentos } from '@/components/despesas/grade-lancamentos';
import { ResultadosBusca } from '@/components/despesas/resultados-busca';
import { COOKIE_SECOES_MINIMIZADAS, lerSecoesMinimizadas } from '@/components/despesas/secoes-minimizadas';
import { COOKIE_MODO_CONFERENCIA, lerModoConferencia } from '@/components/despesas/modo-conferencia';
import { COLUNA_TOTAL, calcularResumo } from '@/domain/totais';
import { prisma } from '@/server/db';
import { buscarLancamentos } from '@/server/repositorios/busca';
import { carregarTravadasAoRedor } from '@/server/repositorios/fatura';
import { carregarRecorrentesPendentes } from '@/server/repositorios/recorrente';
import { carregarLinhasDaGrade, carregarParcelasDaCompetencia } from '@/server/repositorios/resumo';
import { competenciaAtual, dataDeHoje } from '@/app/competencia-atual';

type Props = {
  searchParams: Promise<{ competencia?: string; conta?: string; q?: string; destaque?: string }>;
};

export default async function Despesas({ searchParams }: Props) {
  const { competencia = competenciaAtual(), conta, q, destaque } = await searchParams;
  const cookieStore = await cookies();
  const minimizadas = lerSecoesMinimizadas(cookieStore.get(COOKIE_SECOES_MINIMIZADAS)?.value);
  const modoConferencia = lerModoConferencia(cookieStore.get(COOKIE_MODO_CONFERENCIA)?.value);
  const termo = q?.trim() ?? '';
  const buscando = termo !== '';

  const [todasAsContas, categorias, membros, linhas, parcelas, recorrentesPendentes, resultadoBusca, travadas, terceiros] =
    await Promise.all([
      // Sem filtro de ativa: conta desativada com parcela no mes sumiria do resumo, e o mes nao abriria.
      prisma.conta.findMany({ orderBy: { ordem: 'asc' } }),
      // Sem filtro de arquivada: a cor na grade e o modo editar precisam da categoria arquivada.
      prisma.categoria.findMany({ orderBy: { nome: 'asc' } }),
      prisma.membro.findMany({ where: { ativo: true }, orderBy: { criadoEm: 'asc' } }),
      buscando ? Promise.resolve([]) : carregarLinhasDaGrade(competencia, conta),
      carregarParcelasDaCompetencia(competencia),
      buscando ? Promise.resolve([]) : carregarRecorrentesPendentes(competencia),
      buscando ? buscarLancamentos(termo, competencia) : Promise.resolve(null),
      buscando ? Promise.resolve([]) : carregarTravadasAoRedor(competencia),
      buscando
        ? Promise.resolve([])
        : prisma.terceiro.findMany({ orderBy: { nome: 'asc' }, select: { id: true, nome: true, arquivado: true } }),
    ]);

  const comParcelaNoMes = new Set(parcelas.map((p) => p.contaId));
  const contasDoMes = todasAsContas.filter((c) => c.ativa || comParcelaNoMes.has(c.id));
  const contasAtivas = todasAsContas.filter((c) => c.ativa);

  const membroIds = membros.map((m) => m.id);
  const resumo = calcularResumo(
    parcelas,
    membroIds,
    contasDoMes.map((c) => c.id),
  );

  const totais = {
    membros: membros.map((m) => ({
      membroId: m.id,
      nome: m.nome,
      cor: m.cor,
      centavos: resumo.totalComReembolso[m.id]?.[COLUNA_TOTAL] ?? 0,
    })),
    faturas: contasDoMes
      .filter((c) => c.tipo === 'CARTAO')
      .map((c) => ({ contaId: c.id, nome: c.nome, centavos: resumo.somado[c.id] ?? 0 })),
  };

  return (
    <div className="mx-auto max-w-5xl p-6">
      <FaixaCompetencia
        competencia={competencia}
        rota="/despesas"
        conta={conta}
        totais={totais}
        filtroAtivo={Boolean(conta)}
      />

      <h1 className="mt-4 text-xl font-semibold">Despesas</h1>

      <BarraBusca competencia={competencia} conta={conta} termo={termo} />

      {resultadoBusca ? (
        <ResultadosBusca resultado={resultadoBusca} termo={termo} />
      ) : (
        <>
          <FaixaRecorrentes pendentes={recorrentesPendentes} competencia={competencia} />

          <GradeLancamentos
            linhas={linhas}
            competencia={competencia}
            contasDoMes={contasDoMes}
            contasAtivas={contasAtivas}
            categorias={categorias}
            terceiros={terceiros}
            membros={membros}
            travadas={travadas}
            contaSelecionada={conta}
            destaque={destaque}
            hoje={dataDeHoje()}
            minimizadasIniciais={minimizadas}
            modoConferenciaInicial={modoConferencia}
          />
        </>
      )}
    </div>
  );
}
