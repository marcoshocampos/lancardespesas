import { describe, expect, it } from 'vitest';
import { formatarBRL, formatarValorDoCampo, lerColagem, normalizarDigitacao, reaisParaCentavos } from './money';

describe('reaisParaCentavos', () => {
  it('converte o formato brasileiro com milhar e decimal', () => {
    expect(reaisParaCentavos('1.025,51')).toBe(102551);
    expect(reaisParaCentavos('432,10')).toBe(43210);
    expect(reaisParaCentavos('88,00')).toBe(8800);
  });

  it('aceita valor sem centavos', () => {
    expect(reaisParaCentavos('65')).toBe(6500);
    expect(reaisParaCentavos('65,0')).toBe(6500);
  });

  it('aceita prefixo de moeda e espaco', () => {
    expect(reaisParaCentavos('R$ 474,25')).toBe(47425);
  });

  it('aceita valor negativo, usado em estorno', () => {
    expect(reaisParaCentavos('-100,00')).toBe(-10000);
  });

  it('recusa texto que nao e valor', () => {
    expect(() => reaisParaCentavos('abc')).toThrow('Valor invalido');
    expect(() => reaisParaCentavos('')).toThrow('Valor invalido');
  });

  it('recusa ponto sem virgula em vez de adivinhar se e milhar ou decimal', () => {
    expect(() => reaisParaCentavos('129.54')).toThrow('Valor ambiguo');
    expect(() => reaisParaCentavos('2560.62')).toThrow('Valor ambiguo');
    expect(() => reaisParaCentavos('.50')).toThrow('Valor ambiguo');
    expect(() => reaisParaCentavos('1.234')).toThrow('Valor ambiguo');
  });

  it('recusa mais de uma virgula', () => {
    expect(() => reaisParaCentavos('12,3,4')).toThrow('Valor invalido');
  });
});

describe('formatarBRL', () => {
  it('formata com milhar e duas casas', () => {
    expect(formatarBRL(102551)).toBe('R$ 1.025,51');
    expect(formatarBRL(6500)).toBe('R$ 65,00');
    expect(formatarBRL(0)).toBe('R$ 0,00');
  });

  it('formata negativo com o sinal antes da moeda', () => {
    expect(formatarBRL(-10000)).toBe('-R$ 100,00');
  });

  it('sobrevive a ida e volta', () => {
    expect(reaisParaCentavos(formatarBRL(47425))).toBe(47425);
  });
});

describe('formatarValorDoCampo', () => {
  it('formata como o campo mostra, sem o simbolo da moeda', () => {
    expect(formatarValorDoCampo(102551)).toBe('1.025,51');
    expect(formatarValorDoCampo(-5000)).toBe('-50,00');
    expect(formatarValorDoCampo(0)).toBe('0,00');
  });
});

describe('normalizarDigitacao', () => {
  // Cada linha e o texto que o campo tem DEPOIS da tecla, e o que ele passa a mostrar.
  it('preenche os centavos pela direita, como app de banco', () => {
    expect(normalizarDigitacao('1', false)).toBe('0,01');
    expect(normalizarDigitacao('0,012', false)).toBe('0,12');
    expect(normalizarDigitacao('0,123', false)).toBe('1,23');
    expect(normalizarDigitacao('1,234', false)).toBe('12,34');
    expect(normalizarDigitacao('12,345', false)).toBe('123,45');
    expect(normalizarDigitacao('123,456', false)).toBe('1.234,56');
  });

  it('chega a 50,00 digitando 5 0 0 0', () => {
    expect(normalizarDigitacao('5', false)).toBe('0,05');
    expect(normalizarDigitacao('0,050', false)).toBe('0,50');
    expect(normalizarDigitacao('0,500', false)).toBe('5,00');
    expect(normalizarDigitacao('5,000', false)).toBe('50,00');
  });

  it('apaga o ultimo digito com o Backspace', () => {
    expect(normalizarDigitacao('50,0', false)).toBe('5,00');
  });

  it('deixa o campo vazio quando nao sobra digito', () => {
    expect(normalizarDigitacao('', false)).toBe('');
    expect(normalizarDigitacao('0,0', false)).toBe('');
    expect(normalizarDigitacao('0', false)).toBe('');
  });

  it('ignora virgula, ponto e letras digitados', () => {
    expect(normalizarDigitacao('50,00,', false)).toBe('50,00');
    expect(normalizarDigitacao('0,05.', false)).toBe('0,05');
    expect(normalizarDigitacao('0,05a', false)).toBe('0,05');
  });

  it('ignora digitos alem do limite de nove', () => {
    expect(normalizarDigitacao('9.999.999,991', false)).toBe('9.999.999,99');
  });

  it('inverte o sinal com um "-" e desfaz com dois, quando aceita negativo', () => {
    expect(normalizarDigitacao('50,00-', true)).toBe('-50,00');
    expect(normalizarDigitacao('-50,00-', true)).toBe('50,00');
    expect(normalizarDigitacao('50,00', true)).toBe('50,00');
  });

  it('guarda o "-" sozinho, esperando os digitos de um estorno', () => {
    expect(normalizarDigitacao('-', true)).toBe('-');
    expect(normalizarDigitacao('-5', true)).toBe('-0,05');
    expect(normalizarDigitacao('-0,0', true)).toBe('-');
  });

  it('ignora o "-" quando o campo nao aceita negativo', () => {
    expect(normalizarDigitacao('50,00-', false)).toBe('50,00');
    expect(normalizarDigitacao('-', false)).toBe('');
  });
});

describe('lerColagem', () => {
  it('le o valor colado pelo leitor de sempre, e nao pela regra dos digitos', () => {
    expect(lerColagem('1.025,51', false)).toBe('1.025,51');
    expect(lerColagem('R$ 65', false)).toBe('65,00');
    expect(lerColagem('-100,00', true)).toBe('-100,00');
  });

  it('recusa o que o leitor recusa, como o ponto ambiguo', () => {
    expect(lerColagem('1.234', true)).toBeNull();
    expect(lerColagem('abc', true)).toBeNull();
  });

  it('recusa negativo onde ele nao vale', () => {
    expect(lerColagem('-100,00', false)).toBeNull();
  });

  it('recusa o que passa do limite de digitos do campo', () => {
    expect(lerColagem('10.000.000,00', true)).toBeNull();
    expect(lerColagem('9.999.999,99', true)).toBe('9.999.999,99');
  });

  it('trata o menos unicode colado de extrato como o sinal negativo', () => {
    expect(lerColagem('−100,00', true)).toBe('-100,00');
    expect(lerColagem('−100,00', false)).toBeNull();
  });

  it('recusa numero enorme que o JavaScript escreve em notacao exponencial', () => {
    expect(lerColagem('99999999999999999999', true)).toBeNull();
  });
});

describe('reaisParaCentavos com sinal unicode', () => {
  it('aceita o sinal de menos U+2212 e o travessao U+2013 como "-"', () => {
    expect(reaisParaCentavos('−100,00')).toBe(-10000);
    expect(reaisParaCentavos('–100,00')).toBe(-10000);
  });
});
