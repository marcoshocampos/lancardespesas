import { compararCompetencias, type Competencia } from './competencia';
import { reaisParaCentavos, type Centavos } from './money';

export type Busca = {
  palavras: string[];
  centavos: Centavos | null;
};

export type CandidatoDaBusca = {
  descricao: string;
  terceiroNome: string | null;
  parcelas: readonly { valorCentavos: number; cancelada: boolean }[];
};

const FORMA_DE_VALOR = /^(?:r\$\s*)?-?\s*\d[\d.,]*$/i;

export function normalizarTexto(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR');
}

export function interpretarBusca(termo: string): Busca | null {
  const limpo = termo.trim();
  if (limpo === '') return null;

  const palavras = normalizarTexto(limpo)
    .split(/\s+/)
    .filter((palavra) => palavra !== '');
  return { palavras, centavos: lerValor(limpo) };
}

function lerValor(termo: string): Centavos | null {
  if (!FORMA_DE_VALOR.test(termo)) return null;
  try {
    return reaisParaCentavos(termo);
  } catch {
    return null;
  }
}

export function correspondeABusca(busca: Busca, candidato: CandidatoDaBusca): boolean {
  return casaPorTexto(busca, candidato) || casaPorValor(busca, candidato);
}

function casaPorTexto(busca: Busca, candidato: CandidatoDaBusca): boolean {
  const texto = normalizarTexto(`${candidato.descricao} ${candidato.terceiroNome ?? ''}`);
  return busca.palavras.every((palavra) => texto.includes(palavra));
}

function casaPorValor(busca: Busca, candidato: CandidatoDaBusca): boolean {
  if (busca.centavos === null) return false;
  const alvo = Math.abs(busca.centavos);

  const pelaParcela = candidato.parcelas.some(
    (p) => !p.cancelada && Math.abs(p.valorCentavos) === alvo,
  );
  if (pelaParcela) return true;

  const total = candidato.parcelas.reduce((soma, p) => soma + p.valorCentavos, 0);
  return Math.abs(total) === alvo;
}

export function competenciaDeDestino(
  competenciasAtivas: readonly Competencia[],
  origem: Competencia,
): Competencia | null {
  if (competenciasAtivas.includes(origem)) return origem;
  return [...competenciasAtivas].sort(compararCompetencias)[0] ?? null;
}
