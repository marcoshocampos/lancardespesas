import { ratear } from '@/domain/rateio';
import type { ParcelaResumo } from '@/domain/totais';
import { prisma } from '../db';

export type LinhaGrade = {
  parcelaId: string;
  lancamentoId: string;
  versao: number;
  dataCompra: string;
  descricao: string;
  // O valor DIGITADO na criacao do lancamento — nao o da parcela (`valorCentavos`
  // abaixo). Com origemValor TOTAL os dois divergem: a parcela e uma fracao. E o
  // que o formulario de edicao precisa reenviar para nao encolher o total ao salvar
  // sem mudar nada. Ver nota na Tarefa 15 sobre por que o brief nao pedia isto.
  lancamentoValorCentavos: number;
  origemValor: 'POR_PARCELA' | 'TOTAL';
  escopo: 'PESSOAL' | 'CONJUNTO';
  membroId: string | null;
  membroNome: string | null;
  categoriaId: string;
  categoriaNome: string;
  numero: number;
  numeroParcelas: number;
  /**
   * A faixa que o lancamento desta linha grava. `parcelaFinal` ja vem resolvido
   * (nulo no banco e `numeroParcelas`): a tela calcula alcance e trava com ela.
   */
  parcelaInicial: number;
  parcelaFinal: number;
  valorCentavos: number;
  contaId: string;
  contaNome: string;
  ehReembolso: boolean;
  /**
   * O nome do terceiro do cadastro. Null em lancamento comum e em reembolso
   * antigo, gravado antes de o terceiro ser obrigatorio, sem nome.
   */
  terceiroNome: string | null;
};

const PARCELA_VISIVEL = { cancelada: false, lancamento: { deletadoEm: null } };

export async function carregarParcelasDaCompetencia(
  competencia: string,
): Promise<ParcelaResumo[]> {
  const parcelas = await prisma.parcela.findMany({
    where: { competencia, ...PARCELA_VISIVEL },
    include: {
      lancamento: {
        select: {
          contaId: true,
          escopo: true,
          membroId: true,
          // Status por LANCAMENTO, nao por parcela: um reembolso parcelado e
          // reembolso em todas as parcelas dele. Foi decisao do usuario, contra
          // o "[a confirmar]" da regra — ver decisoes.md.
          statusReembolso: true,
          // ratear() joga o resto de centavos no primeiro peso da lista — quem
          // absorve a sobra e escolha explicita em Membro.absorveSobra, nao mais
          // um efeito da ordem de cadastro (ver docs/decisoes.md). O desempate
          // por criadoEm so entra se, por engano, mais de um membro tiver
          // absorveSobra=true; sem ele a ordem volta a depender do Postgres.
          rateios: {
            select: { membroId: true, percentual: true },
            orderBy: [{ membro: { absorveSobra: 'desc' } }, { membro: { criadoEm: 'asc' } }],
          },
        },
      },
    },
  });

  return parcelas.map((p) => {
    const { lancamento } = p;
    // Ser reembolso tira do gasto do casal, devolvida a parcela ou nao. Receber
    // nao transforma em gasto deles: so encerra a cobranca daquele mes.
    const ehReembolso = lancamento.statusReembolso !== null;
    if (lancamento.escopo === 'PESSOAL') {
      return {
        contaId: lancamento.contaId,
        escopo: 'PESSOAL' as const,
        // exactOptionalPropertyTypes proibe `membroId: undefined` explicito
        // (o brief tinha `?? undefined`); a chave so pode existir se houver valor.
        ...(lancamento.membroId ? { membroId: lancamento.membroId } : {}),
        valorCentavos: p.valorCentavos,
        ehReembolso,
      };
    }
    // O rateio e calculado sobre o valor DA PARCELA, nao do lancamento: um
    // parcelado de conjunto rateia 101,01 por mes, nao o total da compra.
    return {
      contaId: lancamento.contaId,
      escopo: 'CONJUNTO' as const,
      valorCentavos: p.valorCentavos,
      cotas: ratear(p.valorCentavos, lancamento.rateios),
      ehReembolso,
    };
  });
}

export async function carregarLinhasDaGrade(
  competencia: string,
  contaId?: string,
): Promise<LinhaGrade[]> {
  const parcelas = await prisma.parcela.findMany({
    where: {
      competencia,
      ...PARCELA_VISIVEL,
      ...(contaId ? { lancamento: { contaId, deletadoEm: null } } : {}),
    },
    include: {
      lancamento: {
        include: {
          membro: { select: { nome: true } },
          categoria: { select: { nome: true } },
          conta: { select: { nome: true } },
          terceiro: { select: { nome: true } },
        },
      },
    },
    orderBy: [{ lancamento: { dataCompra: 'asc' } }, { numero: 'asc' }],
  });

  return parcelas.map((p) => ({
    parcelaId: p.id,
    lancamentoId: p.lancamentoId,
    versao: p.lancamento.versao,
    dataCompra: p.lancamento.dataCompra,
    descricao: p.lancamento.descricao,
    lancamentoValorCentavos: p.lancamento.valorCentavos,
    origemValor: p.lancamento.origemValor,
    escopo: p.lancamento.escopo,
    // Os ids sao colunas escalares do proprio lancamento (contaId, categoriaId,
    // membroId) — ja vem no `include` sem precisar pedir `id` de cada relacao.
    membroId: p.lancamento.membroId,
    membroNome: p.lancamento.membro?.nome ?? null,
    categoriaId: p.lancamento.categoriaId,
    categoriaNome: p.lancamento.categoria.nome,
    numero: p.numero,
    numeroParcelas: p.lancamento.numeroParcelas,
    parcelaInicial: p.lancamento.parcelaInicial,
    parcelaFinal: p.lancamento.parcelaFinal ?? p.lancamento.numeroParcelas,
    valorCentavos: p.valorCentavos,
    contaId: p.lancamento.contaId,
    contaNome: p.lancamento.conta.nome,
    ehReembolso: p.lancamento.statusReembolso !== null,
    // So reembolso mostra o terceiro: o codigo velho pode desligar a marca e deixar o id.
    terceiroNome:
      p.lancamento.statusReembolso !== null ? (p.lancamento.terceiro?.nome ?? null) : null,
  }));
}

export type LinhaAReceber = {
  lancamentoId: string;
  versao: number;
  descricao: string;
  /** O valor DA PARCELA, nao o do lancamento: e o que cai neste mes. */
  valorCentavos: number;
  numero: number;
  numeroParcelas: number;
  escopo: 'PESSOAL' | 'CONJUNTO';
  /** Quem pagou. `null` em lancamento de conjunto. */
  membroNome: string | null;
  /** O terceiro que vai devolver. `null` em reembolso antigo sem terceiro. */
  terceiroId: string | null;
  terceiroNome: string | null;
  /** Se ja devolveram ESTA parcela. Num parcelado, cada mes tem o seu. */
  recebido: boolean;
  contaNome: string;
};

/**
 * Os reembolsos de terceiro que caem nesta competencia.
 *
 * Consulta propria, e nao `carregarLinhasDaGrade` filtrada depois: aquela traz
 * o mes inteiro — dezenas de linhas com categoria, conta e membro — para a tela
 * ficar com duas ou tres. O `where` no banco custa uma ida so e diz o que quer.
 *
 * Traz a parcela devolvida e a em aberto. A devolvida continua na lista, com a
 * marca ligada: sumir perderia o registro do mes e tiraria a chance de desfazer
 * um clique errado. E `recebido` nao muda numero nenhum — o valor esta fora do
 * gasto do casal e dentro do Somado nos dois estados.
 */
export async function carregarReembolsosDaCompetencia(
  competencia: string,
): Promise<LinhaAReceber[]> {
  const parcelas = await prisma.parcela.findMany({
    where: {
      competencia,
      ...PARCELA_VISIVEL,
      lancamento: { deletadoEm: null, statusReembolso: { not: null } },
    },
    select: {
      numero: true,
      valorCentavos: true,
      reembolsoRecebido: true,
      lancamento: {
        select: {
          id: true,
          versao: true,
          descricao: true,
          numeroParcelas: true,
          escopo: true,
          terceiroId: true,
          terceiro: { select: { nome: true } },
          membro: { select: { nome: true } },
          conta: { select: { nome: true } },
        },
      },
    },
    orderBy: [{ lancamento: { dataCompra: 'asc' } }, { numero: 'asc' }],
  });

  return parcelas.map((p) => ({
    lancamentoId: p.lancamento.id,
    versao: p.lancamento.versao,
    descricao: p.lancamento.descricao,
    valorCentavos: p.valorCentavos,
    numero: p.numero,
    numeroParcelas: p.lancamento.numeroParcelas,
    escopo: p.lancamento.escopo,
    membroNome: p.lancamento.membro?.nome ?? null,
    terceiroId: p.lancamento.terceiroId,
    terceiroNome: p.lancamento.terceiro?.nome ?? null,
    // Da parcela, e nao do lancamento: lido do lancamento, receber outubro
    // aparecia como recebido em todos os meses do parcelado.
    recebido: p.reembolsoRecebido,
    contaNome: p.lancamento.conta.nome,
  }));
}
