'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { avancarCompetencia, formatarCompetencia } from '@/domain/competencia';
import { alcanceDaFaixa, type Alcance } from '@/domain/divisao';
import type { Faixa } from '@/domain/parcelamento';
import { descreverTrava, type FaturaTravada } from '@/domain/trava';
import { acaoExcluirLancamento } from '@/server/actions/lancamento';
import type { LinhaGrade } from '@/server/repositorios/resumo';
import { alcanceInicial, faixaDaLinha, opcoesDeAlcance, temAlcance, travaDoAlcance } from './alcance-da-linha';
import { ControleAlcance } from './controle-alcance';

function mensagemExclusao(linha: LinhaGrade, competencia: string, alvo: Faixa): string {
  const fim = linha.parte
    ? 'A compra sai com todas as partes. Essa ação não pode ser desfeita por aqui.'
    : 'Essa ação não pode ser desfeita por aqui.';
  if (linha.numeroParcelas <= 1) return `Excluir "${linha.descricao}"? ${fim}`;

  const primeira = formatarCompetencia(avancarCompetencia(competencia, alvo.inicial - linha.numero));
  if (alvo.inicial === alvo.final) {
    return `Excluir a parcela ${alvo.inicial} de "${linha.descricao}", de ${primeira}. ${fim}`;
  }
  const ultima = formatarCompetencia(avancarCompetencia(competencia, alvo.final - linha.numero));
  return (
    `Excluir "${linha.descricao}" remove as parcelas ${alvo.inicial} a ${alvo.final}, ` +
    `de ${primeira} a ${ultima}. ${fim}`
  );
}

type Props = {
  linha: LinhaGrade;
  competencia: string;
  travadas: readonly FaturaTravada[];
  aberto: boolean;
  onMudarAberto: (aberto: boolean) => void;
  idDoFocoAoFechar: string;
};

export function DialogoExclusao({ linha, competencia, travadas, aberto, onMudarAberto, idDoFocoAoFechar }: Props) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const opcoes = opcoesDeAlcance(linha, competencia, travadas);
  const padrao = (): Alcance => (temAlcance(linha) ? (alcanceInicial(opcoes) ?? 'SO_ESTA') : 'TODAS');
  const [alcance, setAlcance] = useState<Alcance>(padrao);
  const travaDaLinha = travaDoAlcance(linha, competencia, travadas, 'SO_ESTA');
  const alvo = alcanceDaFaixa(faixaDaLinha(linha), linha.numero, alcance);

  function aoMudarAberto(novoAberto: boolean) {
    if (!novoAberto && pendente) return;
    onMudarAberto(novoAberto);
  }

  function excluir() {
    setErro(null);
    iniciar(async () => {
      try {
        const resultado = await acaoExcluirLancamento(linha.lancamentoId, linha.versao, alcance, linha.numero);
        if (!resultado.ok) {
          setErro(
            resultado.motivo === 'FATURA_TRAVADA'
              ? descreverTrava(resultado.travada)
              : 'Alguém alterou esse lançamento antes. Atualize a página e tente de novo.',
          );
          return;
        }
        onMudarAberto(false);
        const quantas = alvo.final - alvo.inicial + 1;
        toast.success(
          linha.numeroParcelas <= 1
            ? 'Lançamento excluído'
            : quantas === 1
              ? 'Parcela excluída'
              : `${quantas} parcelas excluídas`,
        );
      } catch (e) {
        setErro(e instanceof Error ? e.message : 'Não foi possível excluir.');
      }
    });
  }

  return (
    <AlertDialog open={aberto} onOpenChange={aoMudarAberto}>
      <AlertDialogContent
        onEscapeKeyDown={(evento) => {
          if (pendente) evento.preventDefault();
        }}
        onCloseAutoFocus={(evento) => {
          // Sem gatilho proprio, o radix deixaria o foco no body ao fechar.
          evento.preventDefault();
          document.getElementById(idDoFocoAoFechar)?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir lançamento</AlertDialogTitle>
          <AlertDialogDescription>{mensagemExclusao(linha, competencia, alvo)}</AlertDialogDescription>
        </AlertDialogHeader>
        {travaDaLinha ? (
          <p role="alert" className="rounded-caixa border border-atencao bg-atencao-fundo p-3 text-sm text-atencao">
            {descreverTrava(travaDaLinha)}
          </p>
        ) : (
          temAlcance(linha) && (
            <ControleAlcance
              nome={`alcance-exclusao-${linha.chaveDaLinha}`}
              valor={alcance}
              opcoes={opcoes}
              onMudar={setAlcance}
              desabilitado={pendente}
            />
          )
        )}
        {erro && (
          <p role="alert" className="text-sm text-negativo">
            {erro}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pendente}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pendente || travaDaLinha !== null}
            onClick={(evento) => {
              // preventDefault: o AlertDialogAction fecha sozinho, e o dialogo so deve sumir no sucesso.
              evento.preventDefault();
              excluir();
            }}
          >
            {pendente ? 'Excluindo…' : 'Excluir'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
