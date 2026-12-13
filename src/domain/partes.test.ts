import { describe, expect, it } from 'vitest';
import { agruparPorTerceiro } from './a-receber';
import { correspondeABusca, interpretarBusca } from './busca';
import { formatarBRL } from './money';
import {
  descreverSoma,
  desdobrarParcela,
  escalarPartes,
  fatiasDaParcela,
  itensDoResumo,
  nomesDosTerceiros,
  problemaDasPartes,
  validarPartes,
  valorDoCasal,
  type ParteDigitada,
  type QuemAdiantou,
} from './partes';
import { COLUNA_TOTAL, calcularResumo } from './totais';

const A = 'membro-a';
const B = 'membro-b';
const C6 = 'conta-c6';
const PESOS = [
  { membroId: A, percentual: 50 },
  { membroId: B, percentual: 50 },
];
const PAGO_POR_A: QuemAdiantou = { escopo: 'PESSOAL', membroId: A };

const conjunto = (valorCentavos: number): ParteDigitada => ({ destino: 'CONJUNTO', valorCentavos });
const deMembro = (membroId: string, valorCentavos: number): ParteDigitada => ({
  destino: 'MEMBRO',
  membroId,
  valorCentavos,
});
const deTerceiro = (terceiroNome: string, valorCentavos: number): ParteDigitada => ({
  destino: 'TERCEIRO',
  terceiroNome,
  valorCentavos,
});

describe('fatiasDaParcela', () => {
  it('a vista, as fatias sao os proprios valores das partes', () => {
    expect(fatiasDaParcela(30000, [10000, 10000, 10000])).toEqual([10000, 10000, 10000]);
  });

  it('divide na proporcao e da a sobra de centavos a primeira parte', () => {
    expect(fatiasDaParcela(10000, [10000, 10000, 10000])).toEqual([3334, 3333, 3333]);
  });

  it('divide 70/30', () => {
    expect(fatiasDaParcela(10000, [21000, 9000])).toEqual([7000, 3000]);
  });

  it('soma sempre exatamente a parcela', () => {
    const casos: [number, number[]][] = [
      [10001, [7000, 3000]],
      [1, [1, 1, 1]],
      [99999, [1, 2, 3, 4]],
      [12345, [100, 200, 300, 400, 500]],
    ];
    for (const [parcela, valores] of casos) {
      expect(fatiasDaParcela(parcela, valores).reduce((a, b) => a + b, 0)).toBe(parcela);
    }
  });

  it('usa a proporcao sobre a soma das partes, e nao sobre o valor da compra', () => {
    expect(fatiasDaParcela(12000, [5000, 5000])).toEqual([6000, 6000]);
  });

  it('mantem o sinal de uma parcela negativa', () => {
    expect(fatiasDaParcela(-10000, [10000, 10000, 10000])).toEqual([-3334, -3333, -3333]);
  });

  it('nao perde centavo em valor grande', () => {
    expect(fatiasDaParcela(9_000_000_000_000, [3_000_000_000_000, 6_000_000_000_000])).toEqual([
      3_000_000_000_000, 6_000_000_000_000,
    ]);
  });

  it('recusa partes sem valor', () => {
    expect(() => fatiasDaParcela(100, [])).toThrow();
    expect(() => fatiasDaParcela(100, [0, 0])).toThrow();
  });
});

describe('escalarPartes', () => {
  it('leva as partes a um valor novo na mesma proporcao, sem mexer no destino', () => {
    const escaladas = escalarPartes([conjunto(5000), deTerceiro('Fulana', 5000)], 12001);
    expect(escaladas).toEqual([conjunto(6001), deTerceiro('Fulana', 6000)]);
  });
});

describe('descreverSoma', () => {
  it('diz quanto falta', () => {
    expect(descreverSoma(20000, 30000)).toBe(
      `${formatarBRL(20000)} de ${formatarBRL(30000)} — faltam ${formatarBRL(10000)}`,
    );
  });

  it('diz quanto passou', () => {
    expect(descreverSoma(32000, 30000)).toBe(
      `${formatarBRL(32000)} de ${formatarBRL(30000)} — passou ${formatarBRL(2000)}`,
    );
  });

  it('so a soma quando fecha', () => {
    expect(descreverSoma(30000, 30000)).toBe(`${formatarBRL(30000)} de ${formatarBRL(30000)}`);
  });
});

describe('validarPartes', () => {
  it('aceita a conta do jantar: voces, Fulana e Beltrana', () => {
    const partes = [conjunto(10000), deTerceiro('Fulana', 10000), deTerceiro('Beltrana', 10000)];
    expect(validarPartes(partes, 30000, PAGO_POR_A)).toBeNull();
  });

  it('aceita 70/30 entre voces', () => {
    const partes = [deMembro(A, 21000), deMembro(B, 9000)];
    expect(validarPartes(partes, 30000, { escopo: 'CONJUNTO', membroId: null })).toBeNull();
  });

  it('recusa menos de duas partes', () => {
    expect(validarPartes([conjunto(30000)], 30000, PAGO_POR_A)).toBe('Divida em pelo menos duas partes.');
  });

  it('recusa estorno dividido', () => {
    const partes = [conjunto(-15000), deTerceiro('Fulana', -15000)];
    expect(validarPartes(partes, -30000, PAGO_POR_A)).toBe(
      'Estorno não se divide: a compra dividida tem valor maior que zero.',
    );
  });

  it('recusa parte sem valor', () => {
    expect(validarPartes([conjunto(30000), deTerceiro('Fulana', 0)], 30000, PAGO_POR_A)).toBe(
      'Toda parte precisa de um valor maior que zero.',
    );
  });

  it('recusa parte de terceiro sem nome', () => {
    expect(validarPartes([conjunto(15000), deTerceiro('   ', 15000)], 30000, PAGO_POR_A)).toBe(
      'Diga quem vai devolver cada parte de terceiro.',
    );
  });

  it('recusa destino repetido: membro, Conjunto e terceiro pela chave', () => {
    const repetido = 'Cada destino aparece numa parte só: junte as partes repetidas.';
    expect(validarPartes([deMembro(A, 15000), deMembro(A, 15000)], 30000, PAGO_POR_A)).toBe(repetido);
    expect(validarPartes([conjunto(15000), conjunto(15000)], 30000, PAGO_POR_A)).toBe(repetido);
    expect(
      validarPartes([deTerceiro('Fulana', 15000), deTerceiro(' fulána ', 15000)], 30000, PAGO_POR_A),
    ).toBe(repetido);
  });

  it('recusa parte de terceiro sem quem adiantou', () => {
    const partes = [conjunto(15000), deTerceiro('Fulana', 15000)];
    expect(validarPartes(partes, 30000, { escopo: 'PESSOAL', membroId: null })).toBe(
      'Diga quem adiantou o dinheiro.',
    );
  });

  it('sem parte de terceiro, quem adiantou nao importa', () => {
    const partes = [deMembro(A, 15000), deMembro(B, 15000)];
    expect(validarPartes(partes, 30000, { escopo: 'PESSOAL', membroId: null })).toBeNull();
  });

  it('recusa soma que nao fecha com o valor da compra, dizendo quanto falta', () => {
    const partes = [conjunto(10000), deTerceiro('Fulana', 10000)];
    expect(validarPartes(partes, 30000, PAGO_POR_A)).toBe(
      `As partes não fecham com o valor da compra: ${descreverSoma(20000, 30000)}.`,
    );
  });

  it('problemaDasPartes diz o que impede salvar, sem olhar a soma', () => {
    const partes = [conjunto(10000), deTerceiro('Fulana', 10000)];
    expect(problemaDasPartes(partes, 30000, PAGO_POR_A)).toBeNull();
    expect(problemaDasPartes([conjunto(10000)], 30000, PAGO_POR_A)).toBe('Divida em pelo menos duas partes.');
  });
});

describe('desdobrarParcela', () => {
  const partes = [
    { destino: 'MEMBRO' as const, membroId: A, valorCentavos: 10000 },
    { destino: 'CONJUNTO' as const, membroId: null, valorCentavos: 10000 },
    { destino: 'TERCEIRO' as const, membroId: null, valorCentavos: 10000 },
  ];

  it('cada parte vira um item com a fatia e o destino', () => {
    const itens = desdobrarParcela(10000, partes, { escopo: 'PESSOAL', membroId: B });
    expect(
      itens.map((i) => ({ valorCentavos: i.valorCentavos, escopo: i.escopo, membroId: i.membroId, ehReembolso: i.ehReembolso })),
    ).toEqual([
      { valorCentavos: 3334, escopo: 'PESSOAL', membroId: A, ehReembolso: false },
      { valorCentavos: 3333, escopo: 'CONJUNTO', membroId: null, ehReembolso: false },
      { valorCentavos: 3333, escopo: 'PESSOAL', membroId: B, ehReembolso: true },
    ]);
    expect(itens.map((i) => i.parte)).toEqual(partes);
  });

  it('a parte de terceiro adiantada pelo Conjunto fica no Conjunto', () => {
    const [, , terceiro] = desdobrarParcela(10000, partes, { escopo: 'CONJUNTO', membroId: null });
    expect(terceiro).toMatchObject({ escopo: 'CONJUNTO', membroId: null, ehReembolso: true });
  });

  it('recusa parte de membro sem membro', () => {
    const quebrada = [
      { destino: 'MEMBRO' as const, membroId: null, valorCentavos: 100 },
      { destino: 'CONJUNTO' as const, membroId: null, valorCentavos: 100 },
    ];
    expect(() => desdobrarParcela(200, quebrada, PAGO_POR_A)).toThrow('Parte de membro sem membro');
  });
});

describe('itensDoResumo', () => {
  it('a compra sem divisao entra como um item, como antes', () => {
    const itens = itensDoResumo(
      { contaId: C6, escopo: 'PESSOAL', membroId: A, ehReembolso: false, pesos: [], partes: [] },
      2500,
    );
    expect(itens).toEqual([{ contaId: C6, escopo: 'PESSOAL', membroId: A, valorCentavos: 2500, ehReembolso: false }]);
  });

  it('a matriz de um mes com compra dividida fecha, e o somado e a soma dos totais com reembolso', () => {
    const jantar = itensDoResumo(
      {
        contaId: C6,
        escopo: 'PESSOAL',
        membroId: A,
        ehReembolso: false,
        pesos: PESOS,
        partes: [
          { destino: 'CONJUNTO', membroId: null, valorCentavos: 10000 },
          { destino: 'TERCEIRO', membroId: null, valorCentavos: 10000 },
          { destino: 'TERCEIRO', membroId: null, valorCentavos: 10000 },
        ],
      },
      30000,
    );
    const doB = itensDoResumo(
      { contaId: C6, escopo: 'PESSOAL', membroId: B, ehReembolso: false, pesos: [], partes: [] },
      5000,
    );

    const resumo = calcularResumo([...jantar, ...doB], [A, B], [C6]);

    expect(resumo.somado[C6]).toBe(35000);
    expect(resumo.conjunto[C6]).toBe(10000);
    expect(resumo.reembolso[A]?.[C6]).toBe(20000);
    expect(resumo.totalGeral[A]?.[C6]).toBe(5000);
    expect(resumo.totalGeral[B]?.[C6]).toBe(10000);
    const totais = [A, B].reduce((soma, m) => soma + (resumo.totalComReembolso[m]?.[COLUNA_TOTAL] ?? 0), 0);
    expect(totais).toBe(resumo.somado[COLUNA_TOTAL]);
  });

  it('rateia o Conjunto de uma parte, com a sobra para o primeiro peso', () => {
    const [doConjunto] = itensDoResumo(
      {
        contaId: C6,
        escopo: 'CONJUNTO',
        membroId: null,
        ehReembolso: false,
        pesos: PESOS,
        partes: [
          { destino: 'CONJUNTO', membroId: null, valorCentavos: 10000 },
          { destino: 'MEMBRO', membroId: B, valorCentavos: 10000 },
        ],
      },
      10001,
    );
    expect(doConjunto?.valorCentavos).toBe(5001);
    expect(doConjunto?.cotas).toEqual([
      { membroId: A, valorCentavos: 2501 },
      { membroId: B, valorCentavos: 2500 },
    ]);
  });
});

describe('valorDoCasal', () => {
  it('deixa as partes de terceiros fora', () => {
    const partes = [
      { destino: 'CONJUNTO' as const, membroId: null, valorCentavos: 10000 },
      { destino: 'TERCEIRO' as const, membroId: null, valorCentavos: 10000 },
      { destino: 'MEMBRO' as const, membroId: A, valorCentavos: 10000 },
    ];
    expect(valorDoCasal(10000, partes)).toBe(3334 + 3333);
  });

  it('da zero quando todas as partes sao de terceiros', () => {
    const partes = [
      { destino: 'TERCEIRO' as const, membroId: null, valorCentavos: 5000 },
      { destino: 'TERCEIRO' as const, membroId: null, valorCentavos: 5000 },
    ];
    expect(valorDoCasal(10000, partes)).toBe(0);
  });
});

describe('nomesDosTerceiros', () => {
  it('junta os nomes como se fala', () => {
    expect(nomesDosTerceiros([])).toBeNull();
    expect(nomesDosTerceiros(['Fulana'])).toBe('Fulana');
    expect(nomesDosTerceiros(['Fulana', 'Beltrana'])).toBe('Fulana e Beltrana');
    expect(nomesDosTerceiros(['Fulana', 'Beltrana', 'Ciclana'])).toBe('Fulana, Beltrana e Ciclana');
  });

  it('a busca casa pelo nome de qualquer terceiro da compra', () => {
    const busca = interpretarBusca('beltrana');
    if (!busca) throw new Error('busca vazia');
    const candidato = {
      descricao: 'jantar',
      terceiroNome: nomesDosTerceiros(['Fulana', 'Beltrana']),
      parcelas: [{ valorCentavos: 30000, cancelada: false }],
    };
    expect(correspondeABusca(busca, candidato)).toBe(true);
  });
});

describe('A receber por parte', () => {
  it('cada parte de terceiro vai para o grupo do seu terceiro, com a fatia', () => {
    const partes = [
      { destino: 'CONJUNTO' as const, membroId: null, terceiroId: null, terceiroNome: null, valorCentavos: 10000 },
      { destino: 'TERCEIRO' as const, membroId: null, terceiroId: 't-f', terceiroNome: 'Fulana', valorCentavos: 10000 },
      { destino: 'TERCEIRO' as const, membroId: null, terceiroId: 't-b', terceiroNome: 'Beltrana', valorCentavos: 10000 },
    ];
    const linhas = desdobrarParcela(10000, partes, PAGO_POR_A)
      .filter((item) => item.ehReembolso)
      .map((item) => ({
        terceiroId: item.parte.terceiroId,
        terceiroNome: item.parte.terceiroNome,
        valorCentavos: item.valorCentavos,
        recebido: false,
      }));

    const grupos = agruparPorTerceiro(linhas);

    expect(grupos.map((g) => [g.terceiroNome, g.totalCentavos])).toEqual([
      ['Beltrana', 3333],
      ['Fulana', 3333],
    ]);
  });
});
