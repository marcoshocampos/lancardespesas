'use client';

import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { FatiaDeCategoria } from '@/domain/graficos';
import { formatarBRL } from '@/domain/money';
import { CaixaDaDica, SemDado } from './pecas';

export function GraficoCategorias({ fatias }: { fatias: FatiaDeCategoria[] }) {
  if (fatias.length === 0) {
    return <SemDado>Nenhum gasto do casal neste mês.</SemDado>;
  }

  // Altura por item, nao fixa: senao doze categorias dividem o espaco de tres e as barras viram fios.
  const altura = Math.max(150, fatias.length * 32 + 16);

  return (
    <div style={{ height: altura }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={fatias} layout="vertical" margin={{ top: 0, right: 72, bottom: 0, left: 0 }}>
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="nome"
            width={104}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: 'var(--color-tinta-fraca)' }}
          />
          <Tooltip
            cursor={{ fill: 'var(--color-realce)' }}
            content={({ active, payload }) => {
              const fatia = active ? (payload?.[0]?.payload as FatiaDeCategoria | undefined) : undefined;
              if (!fatia) return null;
              return (
                <CaixaDaDica
                  titulo={fatia.nome}
                  itens={[{ nome: 'Gasto no mês', valorCentavos: fatia.valorCentavos, cor: fatia.cor }]}
                />
              );
            }}
          />
          <Bar dataKey="valorCentavos" radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={false}>
            {fatias.map((f) => (
              <Cell key={f.nome} fill={f.cor} />
            ))}
            <LabelList
              dataKey="valorCentavos"
              position="right"
              formatter={(v: unknown) => (typeof v === 'number' ? formatarBRL(v) : '')}
              className="fill-tinta-fraca"
              fontSize={11}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
