/** Dinheiro sempre em centavos, inteiro. Nunca use float para valor. */
export type Centavos = number;

const FORA_DO_FORMATO = /[^\d,.-]/g;

/**
 * Converte texto no formato brasileiro ("1.025,51", "R$ 65", "-100,00") em centavos.
 *
 * A virgula, quando presente, e sempre o decimal — e os pontos, se houver, sao
 * separador de milhar ("1.025,51"). Sem virgula, um ponto e ambiguo ("1.234" e mil
 * duzentos e trinta e quatro, ou um e vinte e tres?) e por isso e recusado em vez de
 * adivinhado: um ponto de decimal digitado por habito (teclado numerico, valor colado
 * de extrato) nao pode virar silenciosamente um valor 100x maior.
 */
export function reaisParaCentavos(texto: string): Centavos {
  // O extrato cola o menos como U+2212 ou o travessao U+2013; sem esta troca o
  // FORA_DO_FORMATO os descartaria e o valor viraria positivo em silencio.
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
    // Tem virgula: ela e o decimal, entao qualquer ponto na parte inteira e milhar.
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

/** Formata centavos como moeda brasileira: 102551 vira "R$ 1.025,51". */
export function formatarBRL(valor: Centavos): string {
  const negativo = valor < 0;
  const absoluto = Math.abs(valor);
  const inteira = Math.trunc(absoluto / 100).toLocaleString('pt-BR');
  const decimal = String(absoluto % 100).padStart(2, '0');
  return `${negativo ? '-' : ''}R$ ${inteira},${decimal}`;
}

/** Maximo de digitos do campo de valor: R$ 9.999.999,99. */
export const MAXIMO_DE_DIGITOS = 9;

/** O texto que o campo de valor mostra, sem o "R$ ": 102551 vira "1.025,51"; -5000, "-50,00". */
export function formatarValorDoCampo(valor: Centavos): string {
  return formatarBRL(valor).replace('R$ ', '');
}

/**
 * Reescreve o texto do campo de valor como num app de banco: os digitos entram
 * pela direita, preenchendo os centavos ("5000" vira "50,00").
 *
 * O valor sai dos DIGITOS do texto inteiro, e nao da tecla apertada: digitar no
 * fim, apagar, editar no meio e o teclado do celular caem todos na mesma regra.
 * Virgula, ponto e qualquer outro caractere sao ignorados. Zeros a esquerda nao
 * contam, e o que passar de MAXIMO_DE_DIGITOS fica de fora.
 *
 * O sinal e a paridade dos "-": um inverte, dois desfazem. Sem nenhum digito, o
 * campo fica vazio (o `required` do formulario continua barrando o envio), ou so
 * com o "-", esperando os digitos de um estorno.
 */
export function normalizarDigitacao(texto: string, permitirNegativo: boolean): string {
  const digitos = texto.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAXIMO_DE_DIGITOS);
  const negativo = permitirNegativo && (texto.match(/-/g)?.length ?? 0) % 2 === 1;
  if (digitos === '') return negativo ? '-' : '';
  const centavos = Number(digitos);
  return formatarValorDoCampo(negativo ? -centavos : centavos);
}

/**
 * O texto colado no campo de valor, ja no formato do campo — ou `null` para
 * recusar a colagem e deixar o campo como estava.
 *
 * Colar NAO segue a regra dos digitos: "R$ 65" viraria 0,65. Passa pelo leitor
 * de sempre, `reaisParaCentavos`, e herda a recusa dele para o ambiguo ("1.234"),
 * pela mesma razao: um ponto de decimal colado de extrato nao pode virar, em
 * silencio, um valor cem vezes maior ou menor. Recusa tambem o negativo onde ele
 * nao vale e o que passa do limite de digitos do campo.
 */
export function lerColagem(texto: string, permitirNegativo: boolean): string | null {
  let centavos: Centavos;
  try {
    centavos = reaisParaCentavos(texto);
  } catch {
    return null;
  }
  if (centavos < 0 && !permitirNegativo) return null;
  // Comparacao numerica: String() escreve 1e21 em diante em notacao exponencial.
  if (Math.abs(centavos) >= 10 ** MAXIMO_DE_DIGITOS) return null;
  return formatarValorDoCampo(centavos);
}
