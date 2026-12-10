'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { agrupar } from '@/domain/agrupamento';
import { formatarCompetencia } from '@/domain/competencia';
import type { FaturaTravada } from '@/domain/trava';
import type { LinhaGrade } from '@/server/repositorios/resumo';
import { BotaoFlutuanteNovo, ID_BOTAO_FLUTUANTE } from './botao-flutuante-novo';
import { ChipsConta } from './chips-conta';
import { useConferidos } from './conferidos';
import { ID_BOTAO_NOVO_LANCAMENTO, PainelLancamento, type ModoPainel } from './painel-lancamento';
import { SecaoPessoa } from './secao-pessoa';
import {
  CHAVE_CONJUNTO,
  COOKIE_SECOES_MINIMIZADAS,
  definirMinimizada,
  lerSecoesMinimizadas,
  serializarSecoesMinimizadas,
  valorDoCookie,
} from './secoes-minimizadas';

type Membro = { id: string; nome: string; cor: string };
type Categoria = { id: string; nome: string; cor: string; arquivada: boolean };
type Terceiro = { id: string; nome: string; arquivado: boolean };
type Conta = {
  id: string;
  nome: string;
  tipo: 'CARTAO' | 'EXTERNA';
  diaFechamento: number | null;
  cor: string;
};

type Props = {
  linhas: LinhaGrade[];
  competencia: string;
  /** Contas ativas MAIS as que tem parcela nesta competencia — o que o mes
   * contem. Descreve: chips de filtro e o nome da conta no estado vazio. Uma
   * conta desativada com historico no mes esta aqui, e tem que estar: e a
   * mesma lista que alimenta `calcularResumo` na pagina. */
  contasDoMes: Conta[];
  /** So as ativas — o que se pode fazer agora. Alimenta o select de conta do
   * painel de lancamento e mais nada: conta aposentada nunca pode ser oferecida
   * para um lancamento novo. Nao juntar com a lista de cima (ver `page.tsx`). */
  contasAtivas: Conta[];
  /** TODAS as categorias, arquivadas incluidas — uma lista so, porque
   * `arquivada` vem no proprio registro. Serve a bolinha de cor de cada linha
   * (`secao-pessoa.tsx`, que procura por id) e ao select do painel, que e quem
   * recusa a arquivada no modo criar (ver `categoriasOferecidas` em
   * `painel-lancamento.tsx`). */
  categorias: Categoria[];
  /** TODOS os terceiros, arquivados incluidos: o painel sugere so os ativos e avisa quando o nome digitado e de um arquivado. */
  terceiros: Terceiro[];
  membros: Membro[];
  /** Faturas travadas perto do mes da tela: o painel desabilita o que esbarraria nelas. */
  travadas: FaturaTravada[];
  /** Id da conta filtrada na URL, se houver — decide qual estado vazio mostrar. */
  contaSelecionada?: string | undefined;
  /** Lancamento que a busca mandou mostrar (`?destaque=`). Desce ate a linha. */
  destaque?: string | undefined;
  /** A data de hoje em Sao Paulo, do servidor: e a Data da compra inicial ao lancar. */
  hoje: string;
  /** Secoes minimizadas, lidas do cookie pela pagina. So o snapshot do servidor: no cliente, o cookie manda. */
  minimizadasIniciais: string[];
};

const CABECALHOS = ['Conferido', 'Data da compra', 'Descrição', 'Categoria', 'Parc.', 'Valor', 'Ações'];

/**
 * O cookie das secoes como fonte externa, no formato do `useSyncExternalStore`
 * — o mesmo arranjo do botao de tema (`casco/tema.tsx`).
 *
 * Por que nao um `useState` nascido da prop: no Voltar/Avancar o roteador do
 * Next reaproveita os dados da pagina do cache de vai-e-volta, sem consultar o
 * servidor, e a prop chega com o cookie de ANTES dos cliques. O cookie, esse, e
 * lido na hora (ver a armadilha 27 de arquitetura.md).
 */
const assinantes = new Set<() => void>();

function assinar(aoMudar: () => void): () => void {
  assinantes.add(aoMudar);
  return () => {
    assinantes.delete(aoMudar);
  };
}

function lerCookieCru(): string {
  return valorDoCookie(document.cookie);
}

/**
 * Grava as secoes minimizadas no cookie e avisa quem ouve. Um ano,
 * `SameSite=Lax`, sem `Secure` — em `localhost` o navegador descartaria o
 * cookie, e isto nao e segredo. Vazio apaga o cookie.
 */
function gravarSecoesMinimizadas(chaves: ReadonlySet<string>): void {
  const valor = serializarSecoesMinimizadas(chaves);
  document.cookie =
    valor === ''
      ? `${COOKIE_SECOES_MINIMIZADAS}=; path=/; max-age=0; SameSite=Lax`
      : `${COOKIE_SECOES_MINIMIZADAS}=${valor}; path=/; max-age=31536000; SameSite=Lax`;
  for (const aoMudar of assinantes) aoMudar();
}

function chaveDe(linha: LinhaGrade): string {
  return linha.escopo === 'CONJUNTO' ? CHAVE_CONJUNTO : (linha.membroId ?? CHAVE_CONJUNTO);
}

type EstadoVazioProps = {
  competencia: string;
  contaSelecionada: string | undefined;
  nomeDaConta: string | undefined;
  /** Abre o painel de criacao — substitui a antiga ancora para o formulario fixo no rodape. */
  onNovo: () => void;
};

/**
 * Duas causas diferentes para a grade vir vazia merecem duas mensagens: um mes
 * sem nenhum lancamento (a pessoa provavelmente ainda nao lancou nada), e um
 * filtro de conta que nao bate com nada (a causa e o filtro, nao o mes — e a
 * saida e limpa-lo, nao lancar de novo).
 */
function EstadoVazio({ competencia, contaSelecionada, nomeDaConta, onNovo }: EstadoVazioProps) {
  const mes = formatarCompetencia(competencia);

  if (contaSelecionada) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
        <p className="max-w-sm text-sm text-tinta-fraca">
          Nenhum lançamento {nomeDaConta ? `de ${nomeDaConta}` : 'desta conta'} em {mes}. O
          filtro de conta é a causa.
        </p>
        <Button asChild variant="outline">
          <Link href={`/despesas?competencia=${competencia}`}>Limpar filtro</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
      <p className="text-sm text-tinta-fraca">Nenhum lançamento em {mes}.</p>
      <Button type="button" onClick={onNovo}>
        Lançar uma despesa
      </Button>
    </div>
  );
}

export function GradeLancamentos({
  linhas,
  competencia,
  contasDoMes,
  contasAtivas,
  categorias,
  terceiros,
  membros,
  travadas,
  contaSelecionada,
  destaque,
  hoje,
  minimizadasIniciais,
}: Props) {
  const [estado, setEstado] = useState<ModoPainel | null>(null);
  // No cliente, o cookie; no servidor, o valor que a pagina leu — o mesmo, para
  // a hidratacao bater. Nada de estado nascido da prop (ver acima).
  const valorDasMinimizadas = useSyncExternalStore(assinar, lerCookieCru, () =>
    serializarSecoesMinimizadas(minimizadasIniciais),
  );
  const minimizadas = useMemo<ReadonlySet<string>>(
    () => new Set(lerSecoesMinimizadas(valorDasMinimizadas)),
    [valorDasMinimizadas],
  );
  // O destaque cuja secao a pessoa minimizou de proposito — dai em diante ele
  // nao a reabre mais. Ver `secaoDoDestaque` abaixo.
  const [destaqueDispensado, setDestaqueDispensado] = useState<string | null>(null);
  // So visual: marca o que ja foi conferido contra o extrato. Ver `conferidos.ts`.
  const { conferidos, alternar: alternarConferido } = useConferidos(competencia);

  const abrirCriacao = () => setEstado({ modo: 'criar' });

  // O flutuante diz quem ele e, para o painel devolver o foco a ele ao fechar
  // em vez de rolar a pagina ate o botao do topo.
  const abrirCriacaoDoFlutuante = () => setEstado({ modo: 'criar', focoAoFechar: ID_BOTAO_FLUTUANTE });

  const conteudo = (() => {
    if (linhas.length === 0) {
      // Pela lista do mes: quem filtrou por uma conta desativada que tem
      // historico aqui merece ver o nome dela na mensagem, nao "desta conta".
      const nomeDaConta = contasDoMes.find((c) => c.id === contaSelecionada)?.nome;
      return (
        <EstadoVazio
          competencia={competencia}
          contaSelecionada={contaSelecionada}
          nomeDaConta={nomeDaConta}
          onNovo={abrirCriacao}
        />
      );
    }

    // As secoes nascem dos MEMBROS, na ordem `criadoEm asc` que a pagina ja usa
    // (docs/decisoes.md: a ordem de exibicao nao muda), com Conjunto sempre por
    // ultimo. `agrupar` devolve um grupo por chave desta mesma lista, na mesma
    // ordem — entao `secoes[i]` e `grupos[i]` sempre descrevem a mesma secao.
    const secoes = [
      ...membros.map((membro) => ({ chave: membro.id, titulo: membro.nome, cores: [membro.cor] })),
      { chave: CHAVE_CONJUNTO, titulo: 'Conjunto', cores: membros.map((m) => m.cor) },
    ];

    const grupos = agrupar(
      linhas.map((linha) => ({ chave: chaveDe(linha), valorCentavos: linha.valorCentavos, linha })),
      secoes.map((secao) => secao.chave),
    );

    // A busca mandou mostrar uma linha (`?destaque=`): a secao dela fica aberta
    // enquanto o destaque estiver na URL, sem mudar o que esta guardado. Trocar
    // de mes solta o destaque e a secao volta ao guardado. Clicar na seta dessa
    // secao dispensa o destaque e minimiza de verdade.
    const linhaDestacada = destaque ? linhas.find((l) => l.lancamentoId === destaque) : undefined;
    const secaoDoDestaque =
      linhaDestacada && destaque !== destaqueDispensado ? chaveDe(linhaDestacada) : null;
    const estaMinimizada = (chave: string) => minimizadas.has(chave) && chave !== secaoDoDestaque;

    const alternarSecao = (chave: string) => {
      if (chave === secaoDoDestaque && destaque) setDestaqueDispensado(destaque);
      const proximas = definirMinimizada(minimizadas, chave, !estaMinimizada(chave));
      gravarSecoesMinimizadas(proximas);
    };

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-borda bg-superficie-alta text-xs uppercase tracking-wide text-tinta-fraca">
              {CABECALHOS.map((c) => (
                <th
                  key={c}
                  className={`whitespace-nowrap px-3 py-2 font-medium ${c === 'Valor' || c === 'Ações' ? 'text-right' : 'text-left'} ${c === 'Conferido' ? 'w-8 pr-0' : ''}`}
                >
                  {c === 'Conferido' ? <span className="sr-only">{c}</span> : c}
                </th>
              ))}
            </tr>
          </thead>
          {secoes.map((secao, indice) => {
            const grupo = grupos[indice];
            // `secoes` virou `ordem` (o array de chaves passado a `agrupar`) duas
            // linhas acima, entao ha exatamente um grupo por secao, nesta mesma
            // posicao — agrupamento.test.ts cobre essa garantia. Nao achar aqui e
            // as duas listas terem se descolado, bug interno desta funcao.
            if (!grupo) {
              throw new Error(`Falha interna: grupo ausente para a secao ${secao.chave}`);
            }

            return (
              <SecaoPessoa
                key={secao.chave}
                titulo={secao.titulo}
                cores={secao.cores}
                grupo={grupo}
                colSpan={CABECALHOS.length}
                competencia={competencia}
                travadas={travadas}
                categorias={categorias}
                destaque={destaque}
                conferidos={conferidos}
                onAlternarConferido={alternarConferido}
                minimizada={estaMinimizada(secao.chave)}
                onAlternarMinimizada={() => alternarSecao(secao.chave)}
                onEditar={(linha) => setEstado({ modo: 'editar', linha })}
              />
            );
          })}
        </table>
      </div>
    );
  })();

  return (
    <>
      {/* Fora do cartao da grade (a borda arredondada comeca so no div de baixo)
          — e a posicao original de ChipsConta, de antes da fusao com o painel
          (achado 3 da revisao de bc54df3). O alinhamento vertical vem so do
          items-center: nem o nav dos chips nem o botao levam margem propria
          pra "combinar" um com o outro — duas margens tentando combinar por
          coincidencia era o que deixava isso fragil. */}
      <div className="mt-4 flex items-center justify-between gap-3">
        {/* Chips pela lista do mes: filtrar por uma conta aposentada e a unica
            forma de olhar so o que ela ainda tem neste mes. */}
        <ChipsConta
          competencia={competencia}
          contas={contasDoMes}
          contaSelecionada={contaSelecionada}
        />
        <Button id={ID_BOTAO_NOVO_LANCAMENTO} type="button" onClick={abrirCriacao}>
          <Plus aria-hidden="true" />
          Novo lançamento
        </Button>
      </div>

      <div className="mt-4 overflow-hidden rounded-caixa border border-borda bg-superficie">{conteudo}</div>

      <BotaoFlutuanteNovo onClick={abrirCriacaoDoFlutuante} />

      {/* As duas listas, porque o painel tem dois modos: criar so oferece conta
          ATIVA, editar tambem precisa da conta do proprio lancamento, ainda que
          aposentada, para nao troca-la em silencio ao salvar (ver
          `contasOferecidas` em `painel-lancamento.tsx`). */}
      <PainelLancamento
        estado={estado}
        contasAtivas={contasAtivas}
        contasDoMes={contasDoMes}
        categorias={categorias}
        terceiros={terceiros}
        membros={membros}
        competencia={competencia}
        travadas={travadas}
        hoje={hoje}
        onFechar={() => setEstado(null)}
      />
    </>
  );
}
