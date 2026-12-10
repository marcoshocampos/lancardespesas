import { describe, expect, it } from 'vitest';
import { agruparPorTerceiro } from './a-receber';

const linha = (
  terceiroId: string | null,
  terceiroNome: string | null,
  valorCentavos: number,
  recebido = false,
) => ({ terceiroId, terceiroNome, valorCentavos, recebido });

describe('agruparPorTerceiro', () => {
  it('faz um grupo por terceiro, em ordem alfabetica', () => {
    const grupos = agruparPorTerceiro([
      linha('t2', 'Fulana', 1000),
      linha('t1', 'Beltrana', 700),
      linha('t2', 'Fulana', 500),
    ]);

    expect(grupos.map((g) => g.terceiroNome)).toEqual(['Beltrana', 'Fulana']);
    expect(grupos[1]?.linhas).toHaveLength(2);
  });

  it('soma o total e o que esta em aberto de cada grupo', () => {
    const [grupo] = agruparPorTerceiro([
      linha('t1', 'Fulana', 15000),
      linha('t1', 'Fulana', 7000, true),
      linha('t1', 'Fulana', 23000),
    ]);

    expect(grupo?.totalCentavos).toBe(45000);
    expect(grupo?.abertoCentavos).toBe(38000);
  });

  it('grupo todo devolvido fica com aberto zero e o total inteiro', () => {
    const [grupo] = agruparPorTerceiro([linha('t1', 'Fulana', 1500, true), linha('t1', 'Fulana', 500, true)]);

    expect(grupo?.abertoCentavos).toBe(0);
    expect(grupo?.totalCentavos).toBe(2000);
  });

  it('poe o grupo sem terceiro por ultimo', () => {
    const grupos = agruparPorTerceiro([linha(null, null, 300), linha('t1', 'Fulana', 100)]);

    expect(grupos.map((g) => g.terceiroId)).toEqual(['t1', null]);
    expect(grupos[1]?.terceiroNome).toBeNull();
    expect(grupos[1]?.totalCentavos).toBe(300);
  });

  it('ordena sem diferenca de acento nem de caixa', () => {
    const grupos = agruparPorTerceiro([linha('t1', 'beltrana', 1), linha('t2', 'Ágata', 1)]);

    expect(grupos.map((g) => g.terceiroNome)).toEqual(['Ágata', 'beltrana']);
  });

  it('mantem a ordem de chegada das linhas dentro do grupo', () => {
    const primeira = linha('t1', 'Fulana', 1);
    const segunda = linha('t1', 'Fulana', 2);

    const grupos = agruparPorTerceiro([primeira, linha('t2', 'Beltrana', 9), segunda]);

    expect(grupos[1]?.linhas).toEqual([primeira, segunda]);
  });

  it('mes sem reembolso da lista vazia', () => {
    expect(agruparPorTerceiro([])).toEqual([]);
  });
});
