export type Centavos = number;

const FORA_DO_FORMATO = /[^\d,.-]/g;

export function reaisParaCentavos(texto: string): Centavos {
  const limpo = texto
    .trim()
    .replace(/[−–]/g, '-')
    .replace(FORA_DO_FORMATO, '');
  if (limpo === '' || limpo === '-') throw new Error(`Valor invalido: ${texto}`);

  const negativo = limpo.startsWith('-');
  const semSinal = negativo ? limpo.slice(1) : limpo;

  const partes = semSinal.split(',');
  if (partes.length > 2) throw new Error(`Valor invalido: ${texto}`);
  const [bruto = '', decimal = ''] = partes;

  let inteira: string;
  if (partes.length === 2) {
    inteira = bruto.replace(/\./g, '');
  } else if (bruto.includes('.')) {
    throw new Error('Valor ambiguo: use virgula para os centavos, como 100,00');
  } else {
    inteira = bruto;
  }

  if (inteira === '' || !/^\d+$/.test(inteira)) throw new Error(`Valor invalido: ${texto}`);
  if (decimal !== '' && !/^\d{1,2}$/.test(decimal)) throw new Error(`Valor invalido: ${texto}`);

  const centavos = Number(inteira) * 100 + Number(decimal.padEnd(2, '0'));
  return negativo ? -centavos : centavos;
}

export function formatarBRL(valor: Centavos): string {
  const negativo = valor < 0;
  const absoluto = Math.abs(valor);
  const inteira = Math.trunc(absoluto / 100).toLocaleString('pt-BR');
  const decimal = String(absoluto % 100).padStart(2, '0');
  return `${negativo ? '-' : ''}R$ ${inteira},${decimal}`;
}

export const MAXIMO_DE_DIGITOS = 9;

export function formatarValorDoCampo(valor: Centavos): string {
  return formatarBRL(valor).replace('R$ ', '');
}

export function normalizarDigitacao(texto: string, permitirNegativo: boolean): string {
  const digitos = texto.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAXIMO_DE_DIGITOS);
  const negativo = permitirNegativo && (texto.match(/-/g)?.length ?? 0) % 2 === 1;
  if (digitos === '') return negativo ? '-' : '';
  const centavos = Number(digitos);
  return formatarValorDoCampo(negativo ? -centavos : centavos);
}

export function lerColagem(texto: string, permitirNegativo: boolean): string | null {
  let centavos: Centavos;
  try {
    centavos = reaisParaCentavos(texto);
  } catch {
    return null;
  }
  if (centavos < 0 && !permitirNegativo) return null;
  if (Math.abs(centavos) >= 10 ** MAXIMO_DE_DIGITOS) return null;
  return formatarValorDoCampo(centavos);
}
