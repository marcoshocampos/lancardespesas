// Tudo inventado: nada financeiro de verdade sai do .env e do banco de producao.
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ParteDigitada } from '../src/domain/partes';
import { prisma } from '../src/server/db';
import { criarLancamento, type EntradaLancamento } from '../src/server/repositorios/lancamento';
import { acharTerceiro } from '../src/server/repositorios/terceiro';

const ARQUIVO_IDS = join(import.meta.dirname, '.dados-ficticios-ids.json');

const C6 = 'conta-c6';
const EXTERNA = 'conta-externa';

type Semente = Omit<EntradaLancamento, 'contaId' | 'categoriaId' | 'membroId' | 'partes'> & {
  conta: string;
  categoria: string;
  dono: 'A' | 'B' | 'CONJUNTO';
  reembolso?: string;
  partes?: ({ para: 'A' | 'B' | 'CONJUNTO'; valor: number } | { terceiro: string; valor: number })[];
};

const SEMENTES: Semente[] = [
  { descricao: 'livraria online', valorCentavos: 8990, origemValor: 'POR_PARCELA', dataCompra: '2026-07-12', numeroParcelas: 1, escopo: 'PESSOAL', dono: 'A', conta: C6, categoria: 'Compra Online' },
  { descricao: 'salao', valorCentavos: 12000, origemValor: 'POR_PARCELA', dataCompra: '2026-07-20', numeroParcelas: 1, escopo: 'PESSOAL', dono: 'A', conta: C6, categoria: 'Beleza' },
  { descricao: 'assinatura streaming', valorCentavos: 5590, origemValor: 'POR_PARCELA', dataCompra: '2026-08-01', numeroParcelas: 1, escopo: 'PESSOAL', dono: 'B', conta: C6, categoria: 'Assinatura' },

  { descricao: 'fone bluetooth', valorCentavos: 34990, origemValor: 'TOTAL', dataCompra: '2026-07-08', numeroParcelas: 5, escopo: 'PESSOAL', dono: 'A', conta: C6, categoria: 'Compra Online' },
  { descricao: 'pneu dianteiro', valorCentavos: 78000, origemValor: 'TOTAL', dataCompra: '2026-07-15', numeroParcelas: 6, escopo: 'PESSOAL', dono: 'B', conta: C6, categoria: 'Veiculo' },
  { descricao: 'jogo novo', valorCentavos: 24900, origemValor: 'TOTAL', dataCompra: '2026-07-25', numeroParcelas: 3, escopo: 'PESSOAL', dono: 'B', conta: C6, categoria: 'Jogo' },

  { descricao: 'cadeira de escritorio', valorCentavos: 119900, origemValor: 'TOTAL', dataCompra: '2026-07-10', numeroParcelas: 10, escopo: 'CONJUNTO', dono: 'CONJUNTO', conta: C6, categoria: 'Compra Online' },

  { descricao: 'remedio de terceiro', valorCentavos: 21000, origemValor: 'POR_PARCELA', dataCompra: '2026-07-18', numeroParcelas: 1, escopo: 'PESSOAL', dono: 'A', conta: C6, categoria: 'Medicacao', reembolso: 'Tia Cida' },

  { descricao: 'boleto do condominio', valorCentavos: 64000, origemValor: 'POR_PARCELA', dataCompra: '2026-08-03', numeroParcelas: 1, escopo: 'CONJUNTO', dono: 'CONJUNTO', conta: EXTERNA, categoria: 'Compra Online' },

  { descricao: 'jantar de aniversario', valorCentavos: 30000, origemValor: 'POR_PARCELA', dataCompra: '2026-08-02', numeroParcelas: 1, escopo: 'PESSOAL', dono: 'A', conta: C6, categoria: 'Presente', partes: [{ para: 'CONJUNTO', valor: 10000 }, { terceiro: 'Fulana', valor: 10000 }, { terceiro: 'Beltrana', valor: 10000 }] },
  { descricao: 'presente da familia', valorCentavos: 30000, origemValor: 'TOTAL', dataCompra: '2026-07-22', numeroParcelas: 3, escopo: 'CONJUNTO', dono: 'CONJUNTO', conta: C6, categoria: 'Presente', partes: [{ para: 'A', valor: 21000 }, { para: 'B', valor: 9000 }] },
  { descricao: 'estorno livraria', valorCentavos: -8990, origemValor: 'POR_PARCELA', dataCompra: '2026-07-28', numeroParcelas: 1, escopo: 'PESSOAL', dono: 'A', conta: C6, categoria: 'Compra Online' },
];

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

async function criar(): Promise<void> {
  if (existsSync(ARQUIVO_IDS)) {
    console.error('Ja existem dados ficticios gravados. Rode "limpar" antes de criar de novo.');
    process.exit(1);
  }

  const membros = await prisma.membro.findMany({ orderBy: { criadoEm: 'asc' } });
  if (membros.length < 2) throw new Error('Seed nao rodou: menos de dois membros no banco.');
  const [membroA, membroB] = membros;
  if (!membroA || !membroB) throw new Error('Seed nao rodou: membros faltando.');

  const categorias = await prisma.categoria.findMany();
  const acharCategoria = (nome: string): string => {
    const achada = categorias.find((c) => semAcento(c.nome) === semAcento(nome));
    if (!achada) throw new Error(`Categoria nao encontrada: ${nome}`);
    return achada.id;
  };

  const ids: string[] = [];
  const terceiros: string[] = [];

  for (const s of SEMENTES) {
    const partes = s.partes?.map((p): ParteDigitada =>
      'terceiro' in p
        ? { destino: 'TERCEIRO', terceiroNome: p.terceiro, valorCentavos: p.valor }
        : p.para === 'CONJUNTO'
          ? { destino: 'CONJUNTO', valorCentavos: p.valor }
          : { destino: 'MEMBRO', membroId: p.para === 'A' ? membroA.id : membroB.id, valorCentavos: p.valor },
    );
    const entrada: EntradaLancamento = {
      descricao: s.descricao,
      valorCentavos: s.valorCentavos,
      origemValor: s.origemValor,
      dataCompra: s.dataCompra,
      numeroParcelas: s.numeroParcelas,
      escopo: s.escopo,
      contaId: s.conta,
      categoriaId: acharCategoria(s.categoria),
      ...(s.dono === 'CONJUNTO' ? {} : { membroId: s.dono === 'A' ? membroA.id : membroB.id }),
      ...(s.reembolso ? { ehReembolso: true, terceiroNome: s.reembolso } : {}),
      ...(partes ? { partes } : {}),
    };

    const nomes = [
      ...(s.reembolso ? [s.reembolso] : []),
      ...(s.partes ?? []).flatMap((p) => ('terceiro' in p ? [p.terceiro] : [])),
    ];
    const novos: string[] = [];
    for (const nome of nomes) if (!(await acharTerceiro(prisma, nome))) novos.push(nome);

    const resultado = await criarLancamento(entrada);
    if (!resultado.ok) {
      console.error(`Recusado (${resultado.motivo}): ${s.descricao}`);
      continue;
    }
    ids.push(resultado.id);
    for (const nome of novos) {
      const criado = await acharTerceiro(prisma, nome);
      if (criado && !terceiros.includes(criado.id)) terceiros.push(criado.id);
    }
  }

  writeFileSync(ARQUIVO_IDS, JSON.stringify({ lancamentos: ids, terceiros }, null, 2));

  const parcelas = await prisma.parcela.count({ where: { lancamentoId: { in: ids } } });
  console.log(`Criados ${ids.length} lancamentos e ${parcelas} parcelas.`);
  console.log(`Membro A = ${membroA.nome} | Membro B = ${membroB.nome}`);
  console.log('Olhe em http://localhost:3000/despesas?competencia=2026-08');
  console.log('Para apagar: npx tsx scripts/dados-ficticios.ts limpar');
}

async function limpar(): Promise<void> {
  if (!existsSync(ARQUIVO_IDS)) {
    console.error('Nao ha registro de dados ficticios. Nada foi apagado, de proposito:');
    console.error('sem a lista de ids eu nao sei o que e ficticio e o que e seu.');
    process.exit(1);
  }

  const lido: unknown = JSON.parse(readFileSync(ARQUIVO_IDS, 'utf8'));
  const { lancamentos: ids, terceiros }: { lancamentos: string[]; terceiros: string[] } = Array.isArray(lido)
    ? { lancamentos: lido, terceiros: [] }
    : { lancamentos: [], terceiros: [], ...(lido as object) };
  const apagados = await prisma.lancamento.deleteMany({ where: { id: { in: ids } } });
  const terceirosApagados = await prisma.terceiro.deleteMany({
    where: { id: { in: terceiros }, lancamentos: { none: {} }, partes: { none: {} } },
  });
  unlinkSync(ARQUIVO_IDS);
  console.log(`Apagados ${apagados.count} lancamentos ficticios (parcelas e rateios em cascata).`);
  console.log(`Apagados ${terceirosApagados.count} terceiros ficticios.`);
}

const comando = process.argv[2];
const acoes: Record<string, () => Promise<void>> = { criar, limpar };
const acao = comando ? acoes[comando] : undefined;

if (!acao) {
  console.error('Uso: npx tsx scripts/dados-ficticios.ts [criar|limpar]');
  process.exit(1);
}

acao()
  .catch((erro) => {
    console.error(erro);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
