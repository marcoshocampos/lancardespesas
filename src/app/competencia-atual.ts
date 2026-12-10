import { competenciaDeDataISO, type Competencia } from '@/domain/competencia';
import type { DataISO } from '@/domain/data';

/**
 * Data de hoje, no fuso America/Sao_Paulo — nunca no fuso do runtime.
 *
 * Na Vercel o runtime roda em UTC: usar `new Date()` direto faz as telas virarem o dia
 * (e o mes) entre 21h e meia-noite no horario de Brasilia. `Intl.DateTimeFormat('sv-SE',
 * { timeZone })` ja formata a data corrigida como "AAAA-MM-DD", que e o formato de DataISO.
 *
 * Fica fora de src/domain/ de proposito: e a unica peca que toca o relogio, e por isso
 * nao pode ser funcao pura nem tem teste automatizado.
 */
export function dataDeHoje(): DataISO {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

/** Competencia do "hoje", no mesmo fuso — ver `dataDeHoje`. */
export function competenciaAtual(): Competencia {
  return competenciaDeDataISO(dataDeHoje());
}
