'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MesDaEvolucao } from '@/domain/graficos';
import { formatarBRL } from '@/domain/money';
import { CaixaDaDica, mesCurto, SemDado } from './pecas';

const COR_NOVAS = 'var(--color-grafico-novas)';
const COR_ANTERIORES = 'var(--color-grafico-anteriores)';

export function GraficoEvolucao({
  meses,
  competenciaAtual,
}: {
  meses: MesDaEvolucao[];
  competenciaAtual: string;
}) {
  if (meses.length === 0) {
    return <SemDado>Ainda não há lançamento nenhum para desenhar.</SemDado>;
  }

  const dados = meses.map((m) => ({ ...m, rotulo: mesCurto(m.competencia) }));
  const rotuloAtual = dados.find((d) => d.competencia === competenciaAtual)?.rotulo;

  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} margin={{ top: 16, right: 8, bottom: 0, left: 8 }}>
          <CartesianGrid vertical={false} stroke="var(--color-borda-suave)" />
          <XAxis
            dataKey="rotulo"
            tickLine={false}
            axisLine={{ stroke: 'var(--color-borda)' }}
            tick={{ fontSize: 11, fill: 'var(--color-tinta-fraca)' }}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={64}
            tick={{ fontSize: 11, fill: 'var(--color-tinta-fraca)' }}
            tickFormatter={(v: number) => formatarBRL(v).replace('R$ ', '')}
          />

          {rotuloAtual && (
            <ReferenceLine
              x={rotuloAtual}
              stroke="var(--color-tinta-apagada)"
              strokeDasharray="3 3"
              label={{
                value: 'mês visto',
                position: 'top',
                fontSize: 10,
                fill: 'var(--color-tinta-apagada)',
              }}
            />
          )}

          <Tooltip
            cursor={{ fill: 'var(--color-realce)' }}
            content={({ active, payload }) => {
              const mes = active ? (payload?.[0]?.payload as (MesDaEvolucao & { rotulo: string }) | undefined) : undefined;
              if (!mes) return null;
              return (
                <CaixaDaDica
                  titulo={mes.rotulo}
                  itens={[
                    { nome: 'Compras novas', valorCentavos: mes.novasCentavos, cor: COR_NOVAS },
                    { nome: 'Parcelas anteriores', valorCentavos: mes.anterioresCentavos, cor: COR_ANTERIORES },
                    { nome: 'Total', valorCentavos: mes.totalCentavos },
                  ]}
                />
              );
            }}
          />

          <Legend
            verticalAlign="bottom"
            align="left"
            height={28}
            iconType="square"
            iconSize={8}
            formatter={(valor) => <span className="text-xs text-tinta-fraca">{valor}</span>}
          />

          <Bar
            dataKey="anterioresCentavos"
            name="Parcelas de compras anteriores"
            stackId="mes"
            fill={COR_ANTERIORES}
            isAnimationActive={false}
          />
          <Bar
            dataKey="novasCentavos"
            name="Compras novas"
            stackId="mes"
            fill={COR_NOVAS}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
