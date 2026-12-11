import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { avancarCompetencia } from '../src/domain/competencia';
import { formatarBRL, reaisParaCentavos } from '../src/domain/money';
import { criarLancamento, type EntradaLancamento } from '../src/server/repositorios/lancamento';
import { prisma } from '../src/server/db';

export type LinhaPlanilha = {
  descricao: string;
  valorCentavos: number;
  parcelaAtual: number;
  totalParcelas: number;
  categoria: string;
};

const ROTULOS_DE_TOTAL = ['total:', 'total geral:', 'fatura:', 'metade:'];
const PARCELA = /^(\d+)\/(\d+)$/;

export function interpretarLinha(colunas: string[]): LinhaPlanilha | null {
  const [descricaoBruta = '', valorBruto = '', parcelaBruta = '', categoria = ''] = colunas;
  const descricao = descricaoBruta.trim();

  if (descricao === '' || valorBruto.trim() === '') return null;
  if (ROTULOS_DE_TOTAL.includes(descricao.toLowerCase())) return null;

  const parcela = parcelaBruta.trim();
  let parcelaAtual = 1;
  let totalParcelas = 1;

  if (parcela !== '') {
    const casou = PARCELA.exec(parcela);
    if (!casou) throw new Error(`Parcela invalida: ${parcela}`);
    parcelaAtual = Number(casou[1]);
    totalParcelas = Number(casou[2]);
  }

  return {
    descricao,
    valorCentavos: reaisParaCentavos(valorBruto),
    parcelaAtual,
    totalParcelas,
    categoria: categoria.trim(),
  };
}

type Bloco = 'Nardy' | 'Nick' | 'Conjunto';
type ContaTipo = 'CARTAO' | 'EXTERNA';

const CATEGORIA_SEM_CATEGORIA = 'Sem categoria';
const COR_CATEGORIA_SEM_CATEGORIA = '#9E9E9E';

const CONTA_TIPO_POR_GRUPO: Record<string, ContaTipo> = { c6: 'CARTAO', outros: 'EXTERNA' };

const DONO_DO_BLOCO_CARTAO: Record<string, Bloco> = { Nardy: 'Nardy', Nick: 'Nick', Conjunto: 'Conjunto' };

const DONO_DO_SUBBLOCO_OUTROS: Record<string, Bloco> = {
  'Nardy > Nick': 'Nardy',
  'Nick > Nardy': 'Nick',
};

function normalizarCabecalhoDeBloco(texto: string): string {
  return semAcento(texto).replace(/\s*>\s*/g, '>');
}

function encontrarDono(mapa: Record<string, Bloco>, cabecalho: string): Bloco | undefined {
  const normalizado = normalizarCabecalhoDeBloco(cabecalho);
  const encontrada = Object.entries(mapa).find(
    ([chave]) => normalizarCabecalhoDeBloco(chave) === normalizado,
  );
  return encontrada?.[1];
}

function semAcento(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

export function dividirLinhaCsv(linha: string): string[] {
  const colunas: string[] = [];
  let atual = '';
  let dentroDeAspas = false;

  for (let i = 0; i < linha.length; i += 1) {
    const caractere = linha[i] ?? '';

    if (dentroDeAspas) {
      if (caractere === '"') {
        if (linha[i + 1] === '"') {
          atual += '"';
          i += 1;
        } else {
          dentroDeAspas = false;
        }
      } else {
        atual += caractere;
      }
      continue;
    }

    if (caractere === '"') {
      dentroDeAspas = true;
    } else if (caractere === ',') {
      colunas.push(atual);
      atual = '';
    } else {
      atual += caractere;
    }
  }
  colunas.push(atual);
  return colunas;
}

function linhaEmBranco(linha: string[]): boolean {
  return linha.every((celula) => celula.trim() === '');
}

function localizarLinhaDeColunas(matriz: string[][]): number {
  const indice = matriz.findIndex((linha) =>
    linha.some((celula) => semAcento(celula.trim()) === 'descricao'),
  );
  if (indice === -1) {
    throw new Error('Nao encontrei a linha de cabecalho de colunas ("Descricao") no CSV.');
  }
  return indice;
}

function localizarLinhaDeBlocos(matriz: string[][], linhaDeColunas: number): number {
  for (let i = linhaDeColunas - 1; i >= 0; i -= 1) {
    const linha = matriz[i];
    if (linha !== undefined && !linhaEmBranco(linha)) return i;
  }
  throw new Error('Nao encontrei a linha de cabecalho de blocos acima da linha de colunas.');
}

function localizarLinhaDeGrupos(matriz: string[][]): number {
  const indice = matriz.findIndex((linha) => !linhaEmBranco(linha));
  if (indice === -1) throw new Error('CSV vazio: nenhuma linha com conteudo.');
  return indice;
}

type Marcador = { coluna: number; texto: string };

function marcadoresDaLinha(linha: string[] | undefined): Marcador[] {
  if (!linha) return [];
  const marcadores: Marcador[] = [];
  linha.forEach((celula, coluna) => {
    const texto = celula.trim();
    if (texto !== '') marcadores.push({ coluna, texto });
  });
  return marcadores;
}

function grupoDoBloco(grupos: Marcador[], colunaDoBloco: number): Marcador | undefined {
  let encontrado: Marcador | undefined;
  for (const grupo of grupos) {
    if (grupo.coluna > colunaDoBloco) break;
    encontrado = grupo;
  }
  return encontrado;
}

function larguraDaMatriz(matriz: string[][]): number {
  return matriz.reduce((maior, linha) => Math.max(maior, linha.length), 0);
}

type CampoBloco = 'descricao' | 'valor' | 'parcela' | 'categoria';
type OffsetsDoBloco = Partial<Record<CampoBloco, number>>;

const CAMPOS_RECONHECIDOS: Record<string, CampoBloco> = {
  descricao: 'descricao',
  valor: 'valor',
  parcela: 'parcela',
  categoria: 'categoria',
};

function offsetsDoBloco(
  linhaDeColunas: string[] | undefined,
  colunaInicio: number,
  colunaFim: number,
): OffsetsDoBloco {
  const offsets: OffsetsDoBloco = {};
  for (let coluna = colunaInicio; coluna < colunaFim; coluna += 1) {
    const texto = semAcento((linhaDeColunas?.[coluna] ?? '').trim());
    const campo = CAMPOS_RECONHECIDOS[texto];
    if (campo) offsets[campo] = coluna;
  }
  return offsets;
}

function celulasDoBloco(linha: string[] | undefined, offsets: OffsetsDoBloco): string[] {
  const celula = (coluna: number | undefined): string =>
    coluna === undefined || linha === undefined ? '' : (linha[coluna] ?? '');
  return [celula(offsets.descricao), celula(offsets.valor), celula(offsets.parcela), celula(offsets.categoria)];
}

function contarLinhasDoBloco(
  matriz: string[][],
  primeiraLinhaDeDados: number,
  offsets: OffsetsDoBloco,
): { quantidade: number; somaCentavos: number } {
  let quantidade = 0;
  let somaCentavos = 0;

  for (let i = primeiraLinhaDeDados; i < matriz.length; i += 1) {
    const celulas = celulasDoBloco(matriz[i], offsets);
    let linha: LinhaPlanilha | null;
    try {
      linha = interpretarLinha(celulas);
    } catch {
      quantidade += 1;
      continue;
    }
    if (!linha) continue;

    quantidade += 1;
    somaCentavos += linha.valorCentavos;
  }

  return { quantidade, somaCentavos };
}

function localizarFatura(matriz: string[][], primeiraLinhaDeDados: number): number | null {
  for (let i = primeiraLinhaDeDados; i < matriz.length; i += 1) {
    const linha = matriz[i];
    if (!linha) continue;
    for (let coluna = 0; coluna < linha.length; coluna += 1) {
      if ((linha[coluna] ?? '').trim().toLowerCase() === 'fatura:') {
        const valorBruto = (linha[coluna + 1] ?? '').trim();
        return valorBruto === '' ? null : reaisParaCentavos(valorBruto);
      }
    }
  }
  return null;
}

export type ItemPlanilha = {
  descricao: string;
  valorCentavos: number;
  parcelaAtual: number;
  totalParcelas: number;
  categoria: string;
  contaTipo: ContaTipo;
  escopo: 'PESSOAL' | 'CONJUNTO';
  dono: 'Nardy' | 'Nick' | null;
};

export type PlanilhaInterpretada = {
  itens: ItemPlanilha[];
  faturaEsperada: number | null;
};

export function interpretarPlanilha(
  conteudoCsv: string,
  donoDoSubBlocoOutros: Record<string, Bloco> = DONO_DO_SUBBLOCO_OUTROS,
): PlanilhaInterpretada {
  const matriz = conteudoCsv.split(/\r?\n/).map(dividirLinhaCsv);

  // As faixas de coluna saem da linha de blocos e da de colunas, nunca de posicao fixa.
  const linhaDeColunas = localizarLinhaDeColunas(matriz);
  const linhaDeBlocos = localizarLinhaDeBlocos(matriz, linhaDeColunas);
  const linhaDeGrupos = localizarLinhaDeGrupos(matriz);
  const primeiraLinhaDeDados = linhaDeColunas + 1;

  const grupos = marcadoresDaLinha(matriz[linhaDeGrupos]);
  const blocos = marcadoresDaLinha(matriz[linhaDeBlocos]);
  const largura = larguraDaMatriz(matriz);

  const faturaEsperada = localizarFatura(matriz, primeiraLinhaDeDados);
  const itens: ItemPlanilha[] = [];

  for (const [indice, bloco] of blocos.entries()) {
    const proximoBloco = blocos[indice + 1];
    const colunaFim = proximoBloco ? proximoBloco.coluna : largura;

    const grupo = grupoDoBloco(grupos, bloco.coluna);
    if (!grupo) {
      throw new Error(
        `Bloco "${bloco.texto}" nao tem grupo (C6/OUTROS) a esquerda na linha de titulos.`,
      );
    }

    const contaTipo = CONTA_TIPO_POR_GRUPO[semAcento(grupo.texto)];
    if (!contaTipo) {
      throw new Error(
        `Grupo desconhecido na linha de titulos: "${grupo.texto}". Os grupos reconhecidos ` +
          'sao C6 e OUTROS.',
      );
    }

    const offsets = offsetsDoBloco(matriz[linhaDeColunas], bloco.coluna, colunaFim);
    if (offsets.descricao === undefined || offsets.valor === undefined) {
      throw new Error(`Bloco "${bloco.texto}" sem coluna Descricao ou Valor reconhecida.`);
    }

    const dono =
      contaTipo === 'CARTAO'
        ? encontrarDono(DONO_DO_BLOCO_CARTAO, bloco.texto)
        : encontrarDono(donoDoSubBlocoOutros, bloco.texto);

    if (!dono) {
      const { quantidade, somaCentavos } = contarLinhasDoBloco(matriz, primeiraLinhaDeDados, offsets);
      if (contaTipo === 'CARTAO') {
        throw new Error(
          `Cabecalho de bloco desconhecido no grupo C6: "${bloco.texto}". ${quantidade} ` +
            `linha(s), soma ${formatarBRL(somaCentavos)}, estao em risco de nao ser ` +
            'importadas. Os nomes reconhecidos sao Nardy, Nick e Conjunto.',
        );
      }
      throw new Error(
        `Cabecalho de sub-bloco desconhecido no bloco Outros: "${bloco.texto}". ${quantidade} ` +
          `linha(s), soma ${formatarBRL(somaCentavos)}, estao em risco de nao ser importadas. ` +
          'Complete o mapa DONO_DO_SUBBLOCO_OUTROS antes de importar.',
      );
    }

    for (let i = primeiraLinhaDeDados; i < matriz.length; i += 1) {
      const linha = interpretarLinha(celulasDoBloco(matriz[i], offsets));
      if (!linha) continue;

      itens.push({
        descricao: linha.descricao,
        valorCentavos: linha.valorCentavos,
        parcelaAtual: linha.parcelaAtual,
        totalParcelas: linha.totalParcelas,
        categoria: linha.categoria === '' ? CATEGORIA_SEM_CATEGORIA : linha.categoria,
        contaTipo,
        escopo: dono === 'Conjunto' ? 'CONJUNTO' : 'PESSOAL',
        dono: dono === 'Conjunto' ? null : dono,
      });
    }
  }

  return { itens, faturaEsperada };
}

export type ResultadoImportacao = {
  totalPorBloco: Record<Bloco, number>;
  totalCartao: number;
  totalExterno: number;
  faturaEsperada: number;
  lancamentosCriados: number;
};

export async function importar(
  caminhoCsv: string,
  competencia: string,
  contaCartaoId: string,
  contaExternaId: string,
  donoDoSubBlocoOutros: Record<string, Bloco> = DONO_DO_SUBBLOCO_OUTROS,
): Promise<ResultadoImportacao> {
  const conteudo = readFileSync(caminhoCsv, 'utf8');
  const { itens, faturaEsperada } = interpretarPlanilha(conteudo, donoDoSubBlocoOutros);

  const membros = await prisma.membro.findMany({ where: { ativo: true } });
  let categorias = await prisma.categoria.findMany();

  function acharMembro(dono: 'Nardy' | 'Nick'): string {
    const achado = membros.find((m) => semAcento(m.nome) === semAcento(dono));
    if (!achado) throw new Error(`Membro nao encontrado para o dono ${dono}`);
    return achado.id;
  }

  async function acharCategoria(nome: string): Promise<string> {
    const achada = categorias.find((c) => semAcento(c.nome) === semAcento(nome));
    if (achada) return achada.id;

    if (semAcento(nome) !== semAcento(CATEGORIA_SEM_CATEGORIA)) {
      throw new Error(`Categoria nao encontrada: ${nome}`);
    }

    const criada = await prisma.categoria.upsert({
      where: { nome: CATEGORIA_SEM_CATEGORIA },
      update: {},
      create: { nome: CATEGORIA_SEM_CATEGORIA, cor: COR_CATEGORIA_SEM_CATEGORIA },
    });
    categorias = [...categorias, criada];
    return criada.id;
  }

  const idsCriados: string[] = [];
  const totalPorBloco: Record<Bloco, number> = { Nardy: 0, Nick: 0, Conjunto: 0 };
  let totalExterno = 0;
  let criados = 0;

  try {
    for (const item of itens) {
      const contaId = item.contaTipo === 'CARTAO' ? contaCartaoId : contaExternaId;
      const competenciaBase = avancarCompetencia(competencia, -(item.parcelaAtual - 1));

      const entrada: EntradaLancamento = {
        descricao: item.descricao,
        valorCentavos: item.valorCentavos,
        origemValor: 'POR_PARCELA',
        dataCompra: `${competenciaBase}-01`,
        numeroParcelas: item.totalParcelas,
        escopo: item.escopo,
        contaId,
        categoriaId: await acharCategoria(item.categoria),
        competenciaManual: competenciaBase,
        ...(item.dono === null ? {} : { membroId: acharMembro(item.dono) }),
      };

      const resultado = await criarLancamento(entrada);
      if (!resultado.ok) {
        throw new Error(`Lancamento recusado (${resultado.motivo}): ${item.descricao}.`);
      }

      idsCriados.push(resultado.id);
      criados += 1;

      if (item.contaTipo === 'EXTERNA') {
        totalExterno += item.valorCentavos;
      } else if (item.escopo === 'CONJUNTO') {
        totalPorBloco.Conjunto += item.valorCentavos;
      } else if (item.dono !== null) {
        totalPorBloco[item.dono] += item.valorCentavos;
      }
    }

    const totalCartao = totalPorBloco.Nardy + totalPorBloco.Nick + totalPorBloco.Conjunto;

    if (faturaEsperada === null) {
      throw new Error('Nao encontrei uma linha FATURA: no CSV para conferir o total do cartao.');
    }
    if (totalCartao !== faturaEsperada) {
      throw new Error(
        `Divergencia no cartao: importado ${formatarBRL(totalCartao)}, planilha ` +
          `${formatarBRL(faturaEsperada)}.`,
      );
    }

    console.log(`Lancamentos criados: ${criados}`);
    console.log('--- Cartao ---');
    console.log(`Nardy: ${formatarBRL(totalPorBloco.Nardy)}`);
    console.log(`Nick: ${formatarBRL(totalPorBloco.Nick)}`);
    console.log(`Conjunto: ${formatarBRL(totalPorBloco.Conjunto)}`);
    console.log(`Total cartao: ${formatarBRL(totalCartao)}`);
    console.log(`Fatura da planilha: ${formatarBRL(faturaEsperada)}`);
    console.log('Conferido: a soma do cartao bate com a fatura da planilha.');
    console.log('--- Fora do cartao (bloco Outros) ---');
    console.log(
      `Total externo: ${formatarBRL(totalExterno)} ` +
        '(confira contra o bloco Outros na planilha; a FATURA nao inclui esse valor)',
    );

    return {
      totalPorBloco,
      totalCartao,
      totalExterno,
      faturaEsperada,
      lancamentosCriados: criados,
    };
  } catch (erro) {
    if (idsCriados.length > 0) {
      const apagados = await prisma.lancamento.deleteMany({ where: { id: { in: idsCriados } } });
      console.error(
        `Falha na importacao: desfeitos ${apagados.count} lancamento(s) criados nesta rodada.`,
      );
    } else {
      console.error('Falha na importacao antes de criar qualquer lancamento; nada para desfazer.');
    }
    throw erro;
  }
}

async function main(): Promise<void> {
  const [, , caminhoCsv, competencia, contaCartaoId, contaExternaId] = process.argv;
  if (!caminhoCsv || !competencia || !contaCartaoId || !contaExternaId) {
    console.error(
      'Uso: npx tsx scripts/importar-planilha.ts ' +
        '<caminho.csv> <competencia AAAA-MM> <contaCartaoId> <contaExternaId>',
    );
    process.exit(1);
  }
  await importar(caminhoCsv, competencia, contaCartaoId, contaExternaId);
}

// So roda quando executado direto pelo tsx, nunca quando o teste importa o modulo.
const executadoDiretamente =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (executadoDiretamente) {
  main()
    .catch((erro) => {
      console.error(erro);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
