import { describe, expect, it } from 'vitest';
import { formatarValorDoCampo } from '@/domain/money';
import {
  centavosDoTexto,
  lerLinhas,
  linhasDaDivisao,
  partesDaDivisao,
  quemAdiantouDe,
  somaDasLinhas,
  temTerceiro,
  type LinhaDaParte,
} from './partes-do-painel';

const linha = (destino: string, valorTexto: string, terceiroNome = ''): LinhaDaParte => ({
  chave: `${destino}-${valorTexto}`,
  destino,
  terceiroNome,
  valorTexto,
});

const DIVISAO = {
  escopo: 'PESSOAL' as const,
  membroId: 'membro-a',
  partes: [
    { id: 'p1', destino: 'MEMBRO' as const, membroId: 'membro-b', terceiroId: null, terceiroNome: null, valorCentavos: 10000 },
    { id: 'p2', destino: 'CONJUNTO' as const, membroId: null, terceiroId: null, terceiroNome: null, valorCentavos: 10000 },
    { id: 'p3', destino: 'TERCEIRO' as const, membroId: null, terceiroId: 't1', terceiroNome: 'Fulana', valorCentavos: 10000 },
  ],
};

describe('centavosDoTexto', () => {
  it('le o texto do campo de valor, e vazio e nulo', () => {
    expect(centavosDoTexto('1.234,56')).toBe(123456);
    expect(centavosDoTexto('')).toBeNull();
    expect(centavosDoTexto('abc')).toBeNull();
  });
});

describe('linhasDaDivisao', () => {
  it('abre as partes gravadas na ordem, com o destino como o seletor espera', () => {
    expect(linhasDaDivisao(DIVISAO)).toEqual([
      { chave: 'p1', destino: 'membro-b', terceiroNome: '', valorTexto: formatarValorDoCampo(10000) },
      { chave: 'p2', destino: 'CONJUNTO', terceiroNome: '', valorTexto: formatarValorDoCampo(10000) },
      { chave: 'p3', destino: 'TERCEIRO', terceiroNome: 'Fulana', valorTexto: formatarValorDoCampo(10000) },
    ]);
  });
});

describe('partesDaDivisao', () => {
  it('devolve as partes gravadas como o servidor as recebe', () => {
    expect(partesDaDivisao(DIVISAO)).toEqual([
      { destino: 'MEMBRO', membroId: 'membro-b', valorCentavos: 10000 },
      { destino: 'CONJUNTO', valorCentavos: 10000 },
      { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 10000 },
    ]);
  });
});

describe('quemAdiantouDe', () => {
  it('le o valor do seletor', () => {
    expect(quemAdiantouDe('CONJUNTO')).toEqual({ escopo: 'CONJUNTO', membroId: null });
    expect(quemAdiantouDe('membro-a')).toEqual({ escopo: 'PESSOAL', membroId: 'membro-a' });
  });
});

describe('lerLinhas', () => {
  it('converte cada linha na parte que o servidor recebe', () => {
    expect(lerLinhas([linha('membro-a', '100,00'), linha('CONJUNTO', '50,00'), linha('TERCEIRO', '25,00', ' Fulana ')])).toEqual({
      ok: true,
      partes: [
        { destino: 'MEMBRO', membroId: 'membro-a', valorCentavos: 10000 },
        { destino: 'CONJUNTO', valorCentavos: 5000 },
        { destino: 'TERCEIRO', terceiroNome: 'Fulana', valorCentavos: 2500 },
      ],
    });
  });

  it('valor vazio vira zero, que a validacao recusa com a frase dela', () => {
    expect(lerLinhas([linha('CONJUNTO', '')])).toEqual({ ok: true, partes: [{ destino: 'CONJUNTO', valorCentavos: 0 }] });
  });

  it('recusa linha sem destino', () => {
    expect(lerLinhas([linha('CONJUNTO', '10,00'), linha('', '10,00')])).toEqual({
      ok: false,
      erro: 'Escolha para quem é cada parte.',
    });
  });
});

describe('somaDasLinhas e temTerceiro', () => {
  it('soma os valores digitados, ignorando os vazios', () => {
    expect(somaDasLinhas([linha('CONJUNTO', '100,00'), linha('', ''), linha('TERCEIRO', '0,50')])).toBe(10050);
  });

  it('diz se alguma linha e de terceiro', () => {
    expect(temTerceiro([linha('CONJUNTO', '1,00')])).toBe(false);
    expect(temTerceiro([linha('CONJUNTO', '1,00'), linha('TERCEIRO', '1,00')])).toBe(true);
  });
});
