'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import { ListChecks, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { agrupar } from '@/domain/agrupamento';
import { formatarCompetencia } from '@/domain/competencia';
import type { FaturaTravada } from '@/domain/trava';
import type { LinhaGrade } from '@/server/repositorios/resumo';
import { BotaoFlutuanteNovo, ID_BOTAO_FLUTUANTE } from './botao-flutuante-novo';
import { ChipsConta } from './chips-conta';
import { useConferidos } from './conferidos';
import { COOKIE_MODO_CONFERENCIA, MODO_CONFERENCIA_LIGADO, lerModoConferencia } from './modo-conferencia';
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
  contasDoMes: Conta[];
  // Conta aposentada nunca pode ser oferecida para lancamento novo.
  contasAtivas: Conta[];
  categorias: Categoria[];
  terceiros: Terceiro[];
  membros: Membro[];
  travadas: FaturaTravada[];
  contaSelecionada?: string | undefined;
  destaque?: string | undefined;
  hoje: string;
  minimizadasIniciais: string[];
  modoConferenciaInicial: boolean;
};

const CABECALHOS = ['Conferido', 'Data da compra', 'Descrição', 'Categoria', 'Parc.', 'Valor', 'Ações'];

const assinantes = new Set<() => void>();

function assinar(aoMudar: () => void): () => void {
  assinantes.add(aoMudar);
  return () => {
    assinantes.delete(aoMudar);
  };
}

function lerMinimizadasCru(): string {
  return valorDoCookie(document.cookie, COOKIE_SECOES_MINIMIZADAS);
}

function gravarSecoesMinimizadas(chaves: ReadonlySet<string>): void {
  const valor = serializarSecoesMinimizadas(chaves);
  // Sem Secure de proposito: em localhost o navegador descartaria o cookie.
  document.cookie =
    valor === ''
      ? `${COOKIE_SECOES_MINIMIZADAS}=; path=/; max-age=0; SameSite=Lax`
      : `${COOKIE_SECOES_MINIMIZADAS}=${valor}; path=/; max-age=31536000; SameSite=Lax`;
  for (const aoMudar of assinantes) aoMudar();
}

function lerModoCru(): string {
  return valorDoCookie(document.cookie, COOKIE_MODO_CONFERENCIA);
}

function gravarModoConferencia(ligado: boolean): void {
  // Sem Secure de proposito: em localhost o navegador descartaria o cookie.
  document.cookie = ligado
    ? `${COOKIE_MODO_CONFERENCIA}=${MODO_CONFERENCIA_LIGADO}; path=/; max-age=31536000; SameSite=Lax`
    : `${COOKIE_MODO_CONFERENCIA}=; path=/; max-age=0; SameSite=Lax`;
  for (const aoMudar of assinantes) aoMudar();
}

function chaveDe(linha: LinhaGrade): string {
  return linha.escopo === 'CONJUNTO' ? CHAVE_CONJUNTO : (linha.membroId ?? CHAVE_CONJUNTO);
}

type EstadoVazioProps = {
  competencia: string;
  contaSelecionada: string | undefined;
  nomeDaConta: string | undefined;
  onNovo: () => void;
};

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
  modoConferenciaInicial,
}: Props) {
  const [estado, setEstado] = useState<ModoPainel | null>(null);
  // Nada de estado nascido da prop: no Voltar/Avancar ela chega com o cookie de antes dos cliques.
  const valorDasMinimizadas = useSyncExternalStore(assinar, lerMinimizadasCru, () =>
    serializarSecoesMinimizadas(minimizadasIniciais),
  );
  const minimizadas = useMemo<ReadonlySet<string>>(
    () => new Set(lerSecoesMinimizadas(valorDasMinimizadas)),
    [valorDasMinimizadas],
  );
  const valorDoModo = useSyncExternalStore(assinar, lerModoCru, () =>
    modoConferenciaInicial ? MODO_CONFERENCIA_LIGADO : '',
  );
  const modoConferencia = lerModoConferencia(valorDoModo);
  const [destaqueDispensado, setDestaqueDispensado] = useState<string | null>(null);
  const { conferidos, alternar: alternarConferido, desmarcar: desmarcarSecao } = useConferidos(competencia);

  const abrirCriacao = () => setEstado({ modo: 'criar' });

  const abrirCriacaoDoFlutuante = () => setEstado({ modo: 'criar', focoAoFechar: ID_BOTAO_FLUTUANTE });

  const conteudo = (() => {
    if (linhas.length === 0) {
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

    const secoes = [
      ...membros.map((membro) => ({ chave: membro.id, titulo: membro.nome, cores: [membro.cor] })),
      { chave: CHAVE_CONJUNTO, titulo: 'Conjunto', cores: membros.map((m) => m.cor) },
    ];

    const grupos = agrupar(
      linhas.map((linha) => ({ chave: chaveDe(linha), valorCentavos: linha.valorCentavos, linha })),
      secoes.map((secao) => secao.chave),
    );

    const linhaDestacada = destaque ? linhas.find((l) => l.lancamentoId === destaque) : undefined;
    const secaoDoDestaque =
      linhaDestacada && destaque !== destaqueDispensado ? chaveDe(linhaDestacada) : null;
    const estaMinimizada = (chave: string) => minimizadas.has(chave) && chave !== secaoDoDestaque;

    const alternarSecao = (chave: string) => {
      if (chave === secaoDoDestaque && destaque) setDestaqueDispensado(destaque);
      const proximas = definirMinimizada(minimizadas, chave, !estaMinimizada(chave));
      gravarSecoesMinimizadas(proximas);
    };

    const cabecalhos = modoConferencia ? CABECALHOS : CABECALHOS.filter((c) => c !== 'Conferido');

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-borda bg-superficie-alta text-xs uppercase tracking-wide text-tinta-fraca">
              {cabecalhos.map((c) => (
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
            if (!grupo) {
              throw new Error(`Falha interna: grupo ausente para a secao ${secao.chave}`);
            }

            return (
              <SecaoPessoa
                key={secao.chave}
                titulo={secao.titulo}
                cores={secao.cores}
                grupo={grupo}
                colSpan={cabecalhos.length}
                competencia={competencia}
                travadas={travadas}
                categorias={categorias}
                destaque={destaque}
                modoConferencia={modoConferencia}
                conferidos={conferidos}
                onAlternarConferido={alternarConferido}
                onDesmarcar={desmarcarSecao}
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
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {/* Chips pela lista do mes, e nao pelas ativas: so assim se filtra uma conta aposentada. */}
        <ChipsConta
          competencia={competencia}
          contas={contasDoMes}
          contaSelecionada={contaSelecionada}
        />
        <div className="ml-auto flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => gravarModoConferencia(!modoConferencia)}
            className={
              modoConferencia ? 'border-acento bg-acento/10 text-acento hover:bg-acento/15 hover:text-acento' : ''
            }
          >
            {modoConferencia ? <X aria-hidden="true" /> : <ListChecks aria-hidden="true" />}
            {modoConferencia ? 'Sair do modo conferência' : 'Modo conferência'}
          </Button>
          <Button id={ID_BOTAO_NOVO_LANCAMENTO} type="button" onClick={abrirCriacao}>
            <Plus aria-hidden="true" />
            Novo lançamento
          </Button>
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-caixa border border-borda bg-superficie">{conteudo}</div>

      <BotaoFlutuanteNovo onClick={abrirCriacaoDoFlutuante} />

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
