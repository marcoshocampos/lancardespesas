import { describe, expect, it } from 'vitest';
import {
  alternarConferido,
  chaveDoArmazenamento,
  chaveDoConferido,
  lerConferidos,
  serializarConferidos,
} from './conferidos';

describe('chaves', () => {
  it('marca pelo lancamento e pelo numero da parcela, e nao pelo id da parcela', () => {
    expect(chaveDoConferido('lanc1', 3)).toBe('lanc1:3');
  });

  it('guarda uma lista por competencia', () => {
    expect(chaveDoArmazenamento('2026-12')).toBe('lancardespesas:conferidos:2026-12');
  });
});

describe('lerConferidos', () => {
  it('le a lista gravada', () => {
    expect([...lerConferidos('["a:1","b:2"]')]).toEqual(['a:1', 'b:2']);
  });

  it('trata ausencia e lixo como nenhuma marca', () => {
    expect(lerConferidos(null).size).toBe(0);
    expect(lerConferidos('nao e json').size).toBe(0);
    expect(lerConferidos('{"a":1}').size).toBe(0);
  });

  it('descarta o que nao for texto dentro da lista', () => {
    expect([...lerConferidos('["a:1",2,null]')]).toEqual(['a:1']);
  });
});

describe('alternarConferido', () => {
  it('marca o que nao estava marcado, e desmarca o que estava', () => {
    const marcado = alternarConferido(new Set(), 'a:1');
    expect(marcado.has('a:1')).toBe(true);
    expect(alternarConferido(marcado, 'a:1').has('a:1')).toBe(false);
  });

  it('nao muda a lista recebida', () => {
    const original = new Set(['a:1']);
    alternarConferido(original, 'b:2');
    expect([...original]).toEqual(['a:1']);
  });
});

describe('serializarConferidos', () => {
  it('grava em ordem, e volta igual pela leitura', () => {
    const texto = serializarConferidos(new Set(['b:2', 'a:1']));
    expect(texto).toBe('["a:1","b:2"]');
    expect([...lerConferidos(texto)]).toEqual(['a:1', 'b:2']);
  });
});
