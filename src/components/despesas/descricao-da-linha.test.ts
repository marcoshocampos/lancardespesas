import { describe, expect, it } from 'vitest';
import { descricaoDaLinha } from './descricao-da-linha';

describe('descricaoDaLinha', () => {
  it('poe o nome do terceiro depois da descricao', () => {
    expect(descricaoDaLinha({ descricao: 'presente 03/10', ehReembolso: true, devedorNome: 'Fulana' })).toBe(
      'presente 03/10 - Fulana',
    );
  });

  it('tira os espacos em volta do nome', () => {
    expect(descricaoDaLinha({ descricao: 'presente 03/10', ehReembolso: true, devedorNome: '  Fulana  ' })).toBe(
      'presente 03/10 - Fulana',
    );
  });

  it('fica so com a descricao quando o terceiro nao tem nome', () => {
    expect(descricaoDaLinha({ descricao: 'farmacia', ehReembolso: true, devedorNome: null })).toBe('farmacia');
    expect(descricaoDaLinha({ descricao: 'farmacia', ehReembolso: true, devedorNome: '   ' })).toBe('farmacia');
  });

  it('ignora um nome que sobrou num lancamento que nao e de terceiro', () => {
    expect(descricaoDaLinha({ descricao: 'presente', ehReembolso: false, devedorNome: 'Fulana' })).toBe('presente');
  });
});
