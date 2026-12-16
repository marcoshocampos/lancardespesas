import { describe, expect, it } from 'vitest';
import { montarCobranca, type ItemDaCobranca } from './cobranca';

const item = (campos: Partial<ItemDaCobranca> = {}): ItemDaCobranca => ({
  dataCompra: '2026-12-03',
  descricao: 'Presente de aniversário',
  valorCentavos: 15000,
  numero: 1,
  numeroParcelas: 1,
  parcelaValorCentavos: 15000,
  parteId: null,
  recebido: false,
  ...campos,
});

describe('montarCobranca', () => {
  it('monta a mensagem inteira, com a formatacao do WhatsApp', () => {
    const texto = montarCobranca('Fulana', [
      item({
        dataCompra: '2026-11-20',
        descricao: 'Cinema',
        valorCentavos: 7000,
        parcelaValorCentavos: 7000,
        numero: 2,
        numeroParcelas: 3,
      }),
      item(),
      item({
        dataCompra: '2026-12-13',
        descricao: 'Jantar',
        valorCentavos: 10000,
        parcelaValorCentavos: 30000,
        parteId: 'p1',
      }),
    ]);

    expect(texto).toBe(
      [
        'Oi, Fulana! Tudo bem?',
        'Segue o que ficou em aberto:',
        '',
        '• 20/11 · Cinema (parcela 2/3) — R$ 70,00',
        '• 03/12 · Presente de aniversário — R$ 150,00',
        '• 13/12 · Jantar (sua parte de R$ 300,00) — R$ 100,00',
        '',
        '*Total: R$ 320,00*',
        '',
        'Obrigado!',
      ].join('\n'),
    );
  });

  it('deixa de fora o item recebido, e o total e so o dos em aberto', () => {
    const texto = montarCobranca('Fulana', [
      item(),
      item({ descricao: 'Cinema', valorCentavos: 7000, recebido: true }),
    ]);

    expect(texto).not.toContain('Cinema');
    expect(texto).toContain('*Total: R$ 150,00*');
  });

  it('sem item em aberto, nao ha mensagem', () => {
    expect(montarCobranca('Fulana', [item({ recebido: true })])).toBeNull();
    expect(montarCobranca('Fulana', [])).toBeNull();
  });

  it('compra a vista sem parte vai sem parenteses', () => {
    expect(montarCobranca('Fulana', [item()])).toContain('• 03/12 · Presente de aniversário — R$ 150,00\n');
  });

  it('parcelado e parte juntos ficam no mesmo parenteses', () => {
    const texto = montarCobranca('Fulana', [
      item({
        descricao: 'Jantar',
        numero: 2,
        numeroParcelas: 3,
        valorCentavos: 10000,
        parcelaValorCentavos: 30000,
        parteId: 'p1',
      }),
    ]);

    expect(texto).toContain('• 03/12 · Jantar (parcela 2/3, sua parte de R$ 300,00) — R$ 100,00\n');
  });

  it('com um item so, o total aparece mesmo assim', () => {
    expect(montarCobranca('Fulana', [item()])).toContain('*Total: R$ 150,00*');
  });

  it('a data sai como DD/MM, sem o ano', () => {
    expect(montarCobranca('Fulana', [item({ dataCompra: '2025-01-09' })])).toContain('• 09/01 · ');
  });

  it('mantem a ordem recebida, sem reordenar', () => {
    const texto = montarCobranca('Fulana', [
      item({ dataCompra: '2026-12-13', descricao: 'Jantar' }),
      item({ dataCompra: '2026-11-20', descricao: 'Cinema' }),
    ]);

    expect(texto?.indexOf('Jantar')).toBeLessThan(texto?.indexOf('Cinema') ?? -1);
  });
});
