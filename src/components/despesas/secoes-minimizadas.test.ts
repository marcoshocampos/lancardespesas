import { describe, expect, it } from 'vitest';
import {
  CHAVE_CONJUNTO,
  COOKIE_SECOES_MINIMIZADAS,
  definirMinimizada,
  lerSecoesMinimizadas,
  serializarSecoesMinimizadas,
  valorDoCookie,
} from './secoes-minimizadas';
import { COOKIE_MODO_CONFERENCIA } from './modo-conferencia';

describe('constantes', () => {
  it('nomeia o cookie e a secao do conjunto', () => {
    expect(COOKIE_SECOES_MINIMIZADAS).toBe('secoes-minimizadas');
    expect(CHAVE_CONJUNTO).toBe('CONJUNTO');
  });
});

describe('lerSecoesMinimizadas', () => {
  it('le as chaves separadas por ponto', () => {
    expect(lerSecoesMinimizadas('cm1abc.CONJUNTO')).toEqual(['cm1abc', 'CONJUNTO']);
  });

  it('trata ausencia e vazio como nenhuma secao', () => {
    expect(lerSecoesMinimizadas(undefined)).toEqual([]);
    expect(lerSecoesMinimizadas(null)).toEqual([]);
    expect(lerSecoesMinimizadas('')).toEqual([]);
  });

  it('descarta pedaco malformado e repetido', () => {
    expect(lerSecoesMinimizadas('cm1abc..<script>.cm1abc.CONJUNTO')).toEqual(['cm1abc', 'CONJUNTO']);
    expect(lerSecoesMinimizadas('%%%')).toEqual([]);
  });

  it('nao confere se a chave existe: chave de membro que sumiu so nunca casa com secao', () => {
    expect(lerSecoesMinimizadas('membroQueSumiu')).toEqual(['membroQueSumiu']);
  });
});

describe('definirMinimizada', () => {
  it('minimiza e abre sem mexer nas outras', () => {
    const atuais = new Set(['a']);
    expect([...definirMinimizada(atuais, 'b', true)].sort()).toEqual(['a', 'b']);
    expect([...definirMinimizada(atuais, 'a', false)]).toEqual([]);
  });

  it('nao altera o conjunto recebido', () => {
    const atuais = new Set(['a']);
    definirMinimizada(atuais, 'b', true);
    expect([...atuais]).toEqual(['a']);
  });

  it('minimizar o que ja esta minimizado nao duplica', () => {
    expect([...definirMinimizada(new Set(['a']), 'a', true)]).toEqual(['a']);
  });
});

describe('serializarSecoesMinimizadas', () => {
  it('junta por ponto, em ordem, para o mesmo conjunto dar o mesmo cookie', () => {
    expect(serializarSecoesMinimizadas(new Set(['CONJUNTO', 'cm1abc']))).toBe('CONJUNTO.cm1abc');
  });

  it('volta pelo leitor', () => {
    const chaves = new Set(['cm1abc', 'CONJUNTO']);
    expect(new Set(lerSecoesMinimizadas(serializarSecoesMinimizadas(chaves)))).toEqual(chaves);
  });
});

describe('valorDoCookie', () => {
  it('acha o valor do cookie entre os outros', () => {
    expect(valorDoCookie('tema=escuro; secoes-minimizadas=cm1abc.CONJUNTO; outro=1', COOKIE_SECOES_MINIMIZADAS)).toBe(
      'cm1abc.CONJUNTO',
    );
  });

  it('acha o cookie quando e o primeiro e quando e o ultimo', () => {
    expect(valorDoCookie('secoes-minimizadas=a; tema=claro', COOKIE_SECOES_MINIMIZADAS)).toBe('a');
    expect(valorDoCookie('tema=claro; secoes-minimizadas=a', COOKIE_SECOES_MINIMIZADAS)).toBe('a');
  });

  it('devolve vazio quando o cookie nao existe', () => {
    expect(valorDoCookie('', COOKIE_SECOES_MINIMIZADAS)).toBe('');
    expect(valorDoCookie('tema=escuro', COOKIE_SECOES_MINIMIZADAS)).toBe('');
  });

  it('nao confunde com um cookie de nome parecido', () => {
    expect(valorDoCookie('outras-secoes-minimizadas=x; secoes-minimizadas-2=y', COOKIE_SECOES_MINIMIZADAS)).toBe('');
  });

  it('acha cada cookie pelo seu nome, com os dois gravados', () => {
    const cookies = 'secoes-minimizadas=CONJUNTO; modo-conferencia=1';
    expect(valorDoCookie(cookies, COOKIE_SECOES_MINIMIZADAS)).toBe('CONJUNTO');
    expect(valorDoCookie(cookies, COOKIE_MODO_CONFERENCIA)).toBe('1');
  });
});
