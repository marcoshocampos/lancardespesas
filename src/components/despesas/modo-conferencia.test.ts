import { describe, expect, it } from 'vitest';
import { COOKIE_MODO_CONFERENCIA, MODO_CONFERENCIA_LIGADO, lerModoConferencia } from './modo-conferencia';

describe('constantes', () => {
  it('nomeia o cookie e o valor ligado', () => {
    expect(COOKIE_MODO_CONFERENCIA).toBe('modo-conferencia');
    expect(MODO_CONFERENCIA_LIGADO).toBe('1');
  });
});

describe('lerModoConferencia', () => {
  it('le 1 como ligado', () => {
    expect(lerModoConferencia('1')).toBe(true);
  });

  it('le ausencia e vazio como desligado', () => {
    expect(lerModoConferencia(undefined)).toBe(false);
    expect(lerModoConferencia(null)).toBe(false);
    expect(lerModoConferencia('')).toBe(false);
  });

  it('le qualquer outro valor como desligado', () => {
    expect(lerModoConferencia('0')).toBe(false);
    expect(lerModoConferencia('true')).toBe(false);
    expect(lerModoConferencia('11')).toBe(false);
    expect(lerModoConferencia(' 1')).toBe(false);
  });
});
