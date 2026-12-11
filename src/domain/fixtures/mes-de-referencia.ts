// Numeros inventados: o repositorio e publico e nao recebe dado financeiro real.
import type { ParcelaResumo } from '../totais';

export const NARDY = 'membro-nardy';
export const NICK = 'membro-nick';
export const C6 = 'conta-c6';
export const EXTERNA = 'conta-externa';

function pessoal(contaId: string, membroId: string, valorCentavos: number): ParcelaResumo {
  return { contaId, escopo: 'PESSOAL', membroId, valorCentavos };
}

function conjunto(contaId: string, valorCentavos: number): ParcelaResumo {
  const cotaNardy = Math.trunc(valorCentavos / 2);
  const cotaNick = valorCentavos - cotaNardy;
  return {
    contaId,
    escopo: 'CONJUNTO',
    valorCentavos,
    cotas: [
      { membroId: NARDY, valorCentavos: cotaNardy },
      { membroId: NICK, valorCentavos: cotaNick },
    ],
  };
}

export const PARCELAS_DO_MES: ParcelaResumo[] = [
  pessoal(C6, NARDY, 10000),
  pessoal(C6, NARDY, 25050),
  pessoal(C6, NARDY, 7325),

  pessoal(C6, NICK, 30000),
  pessoal(C6, NICK, 15075),
  pessoal(C6, NICK, 5000),

  // Conjunto de valor impar de proposito: e o que faz a sobra de centavos aparecer.
  conjunto(C6, 10101),

  pessoal(EXTERNA, NICK, 8000),
];
