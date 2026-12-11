import { competenciaDeDataISO, type Competencia } from '@/domain/competencia';
import type { DataISO } from '@/domain/data';

// Fora de src/domain de proposito: e a unica peca que toca o relogio.
export function dataDeHoje(): DataISO {
  // Fuso de Sao Paulo, nunca o do runtime: a Vercel roda em UTC e vira o dia as 21h.
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

export function competenciaAtual(): Competencia {
  return competenciaDeDataISO(dataDeHoje());
}
