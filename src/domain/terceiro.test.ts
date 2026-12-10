import { describe, expect, it } from 'vitest';
import { chaveDoTerceiro, nomeDoTerceiro, situacaoDoNome } from './terceiro';

describe('nomeDoTerceiro', () => {
  it('apara as pontas e reduz os espacos do meio a um', () => {
    expect(nomeDoTerceiro('  Fulana   de  Tal ')).toBe('Fulana de Tal');
  });

  it('mantem maiuscula e acento como digitados', () => {
    expect(nomeDoTerceiro('Fulâna')).toBe('Fulâna');
  });

  it('trata tab e espaco nao separavel como espaco', () => {
    expect(nomeDoTerceiro('Fulana\tde\u00a0Tal')).toBe('Fulana de Tal');
  });
});

describe('chaveDoTerceiro', () => {
  it('ignora caixa, acento e espaco sobrando', () => {
    expect(chaveDoTerceiro('Fulana')).toBe('fulana');
    expect(chaveDoTerceiro('  FULÂNA ')).toBe('fulana');
    expect(chaveDoTerceiro('fulána')).toBe(chaveDoTerceiro('Fulana'));
  });

  it('mantem a separacao entre as palavras', () => {
    expect(chaveDoTerceiro('Fulana  de Tal')).toBe('fulana de tal');
    expect(chaveDoTerceiro('Fulana de Tal')).not.toBe(chaveDoTerceiro('Fulanade Tal'));
  });

  it('tira cedilha e til', () => {
    expect(chaveDoTerceiro('Conceição')).toBe('conceicao');
  });

  it('da vazio para nome so de espacos', () => {
    expect(chaveDoTerceiro('   ')).toBe('');
  });
});

describe('situacaoDoNome', () => {
  const terceiros = [
    { nome: 'Fulana', arquivado: false },
    { nome: 'Beltrana', arquivado: true },
  ];

  it('vazio quando nao ha nome', () => {
    expect(situacaoDoNome('   ', terceiros)).toBe('VAZIO');
  });

  it('cadastrado quando casa pela chave com um terceiro ativo', () => {
    expect(situacaoDoNome(' fulána ', terceiros)).toBe('CADASTRADO');
  });

  it('arquivado quando casa com um terceiro arquivado', () => {
    expect(situacaoDoNome('BELTRANA', terceiros)).toBe('ARQUIVADO');
  });

  it('novo quando nao casa com nenhum', () => {
    expect(situacaoDoNome('Ciclana', terceiros)).toBe('NOVO');
  });
});
