'use client';

import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { Archive, ArchiveRestore, Pencil } from 'lucide-react';
import { CampoNomeDoTerceiro } from '@/components/configuracoes/campos-nome-e-cor';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  acaoArquivarTerceiro,
  acaoCriarTerceiro,
  acaoEditarTerceiro,
} from '@/server/actions/configuracao';
import type { ResultadoConfiguracao } from '@/server/repositorios/configuracao';

type Terceiro = { id: string; nome: string; arquivado: boolean };

type MotivoDeRecusa = Extract<ResultadoConfiguracao<unknown>, { ok: false }>['motivo'];

type ErroDeFormulario = { mensagem: string; noCampoNome: boolean };

function mensagemDeRecusa(motivo: MotivoDeRecusa): string {
  switch (motivo) {
    case 'NOME_DUPLICADO':
      return 'Já existe um terceiro com esse nome.';
    case 'NAO_ENCONTRADO':
      return 'Esse terceiro não existe mais. Atualize a página para ver a lista como ela está agora.';
  }
}

function mensagemDeFalha(erro: unknown): string {
  return erro instanceof Error ? erro.message : 'Não foi possível salvar.';
}

function idBotaoEditarTerceiro(terceiroId: string): string {
  return `editar-terceiro-${terceiroId}`;
}

function idBotaoArquivarTerceiro(terceiroId: string): string {
  return `arquivar-terceiro-${terceiroId}`;
}

type PropsFormulario =
  | { modo: 'criar' }
  | { modo: 'editar'; terceiro: Terceiro; onFechar: () => void };

/**
 * Criar e renomear. `onSubmit` com `preventDefault`, e nao `action={...}`: com
 * `action` o React 19 reseta o formulario antes da resposta, e a recusa de nome
 * repetido chegaria com o campo em branco (ver `lista-categorias.tsx`).
 */
function FormularioTerceiro(props: PropsFormulario) {
  const [erro, setErro] = useState<ErroDeFormulario | null>(null);
  const [pendente, iniciar] = useTransition();

  const editando = props.modo === 'editar' ? props : null;
  const idBase = editando ? `terceiro-${editando.terceiro.id}` : 'terceiro-novo';
  const idNome = `${idBase}-nome`;
  const idErro = `${idBase}-erro`;

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    // Lido agora, sincronamente: `currentTarget` e nulo depois que o handler retorna.
    const formulario = evento.currentTarget;
    const entrada = { nome: String(new FormData(formulario).get('nome') ?? '') };

    setErro(null);
    iniciar(async () => {
      try {
        const resultado = editando
          ? await acaoEditarTerceiro(editando.terceiro.id, entrada)
          : await acaoCriarTerceiro(entrada);

        if (!resultado.ok) {
          // Recusa nunca fecha o formulario nem limpa o campo.
          setErro({
            mensagem: mensagemDeRecusa(resultado.motivo),
            noCampoNome: resultado.motivo === 'NOME_DUPLICADO',
          });
          return;
        }

        if (editando) {
          editando.onFechar();
          return;
        }

        formulario.reset();
        document.getElementById(idNome)?.focus();
      } catch (e) {
        setErro({ mensagem: mensagemDeFalha(e), noCampoNome: false });
      }
    });
  }

  const rotuloDoBotao = pendente
    ? editando
      ? 'Salvando…'
      : 'Adicionando…'
    : editando
      ? 'Salvar'
      : 'Adicionar';

  return (
    <form onSubmit={enviar} className="flex flex-wrap items-end gap-2">
      <div className={`min-w-0 flex-1 ${editando ? '' : 'space-y-1.5'}`}>
        <Label
          htmlFor={idNome}
          className={editando ? 'sr-only' : 'text-xs font-normal text-tinta-fraca'}
        >
          {editando ? `Nome do terceiro ${editando.terceiro.nome}` : 'Nome'}
        </Label>
        <CampoNomeDoTerceiro
          id={idNome}
          defaultValue={editando?.terceiro.nome ?? ''}
          autoFocus={editando !== null}
          placeholder="Ex.: Fulana"
          aria-invalid={erro?.noCampoNome ? true : undefined}
          aria-describedby={erro ? idErro : undefined}
        />
      </div>

      <Button type="submit" disabled={pendente}>
        {rotuloDoBotao}
      </Button>

      {editando && (
        <Button type="button" variant="outline" onClick={editando.onFechar} disabled={pendente}>
          Cancelar
        </Button>
      )}

      {erro && (
        <p id={idErro} role="alert" className="w-full text-sm text-negativo">
          {erro.mensagem}
        </p>
      )}
    </form>
  );
}

type PropsLinha = {
  terceiro: Terceiro;
  /** Anota na lista qual linha acabou de trocar de bloco, para o foco a reencontrar. */
  onArquivado: () => void;
  /** Ausente no bloco de arquivados: la a unica acao e desarquivar. */
  onEditar?: () => void;
};

function LinhaTerceiro({ terceiro, onArquivado, onEditar }: PropsLinha) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const arquivando = !terceiro.arquivado;
  const acao = arquivando ? 'Arquivar' : 'Desarquivar';
  const rotuloDoBotao = pendente ? (arquivando ? 'Arquivando…' : 'Desarquivando…') : acao;

  function alternarArquivamento() {
    setErro(null);
    iniciar(async () => {
      try {
        const resultado = await acaoArquivarTerceiro(terceiro.id, arquivando);
        if (!resultado.ok) {
          setErro(mensagemDeRecusa(resultado.motivo));
          return;
        }
        onArquivado();
      } catch (e) {
        setErro(mensagemDeFalha(e));
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span
        className={`min-w-0 flex-1 truncate text-sm ${terceiro.arquivado ? 'text-tinta-fraca' : 'text-tinta'}`}
      >
        {terceiro.nome}
      </span>

      <div className="flex shrink-0 items-center gap-1">
        {onEditar && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            id={idBotaoEditarTerceiro(terceiro.id)}
            onClick={onEditar}
            disabled={pendente}
            aria-label={`Editar ${terceiro.nome}`}
          >
            <Pencil aria-hidden="true" />
            Editar
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          id={idBotaoArquivarTerceiro(terceiro.id)}
          onClick={alternarArquivamento}
          disabled={pendente}
          aria-label={`${acao} ${terceiro.nome}`}
        >
          {arquivando ? <Archive aria-hidden="true" /> : <ArchiveRestore aria-hidden="true" />}
          {rotuloDoBotao}
        </Button>
      </div>

      {erro && (
        <p role="alert" className="w-full text-sm text-negativo">
          {erro}
        </p>
      )}
    </div>
  );
}

const CLASSE_LINHA = 'border-b border-borda-suave px-5 py-2.5 last:border-0';

/**
 * A lista de terceiros: criar, renomear, arquivar e desarquivar. Recebe TODOS,
 * arquivados inclusive — esta e a unica tela que os mostra. Nao se exclui um
 * terceiro, como nao se exclui categoria: arquivar tira das sugestoes do painel
 * e deixa os lancamentos como estao.
 */
export function ListaTerceiros({ terceiros }: { terceiros: Terceiro[] }) {
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const ultimaEdicaoRef = useRef<string | null>(null);
  const ultimoArquivamentoRef = useRef<string | null>(null);

  // Sair da edicao desmonta o campo com foco: devolve ao "Editar" da linha.
  useEffect(() => {
    if (editandoId !== null) {
      ultimaEdicaoRef.current = editandoId;
      return;
    }
    const alvo = ultimaEdicaoRef.current;
    if (alvo === null) return;
    ultimaEdicaoRef.current = null;
    document.getElementById(idBotaoEditarTerceiro(alvo))?.focus();
  }, [editandoId]);

  // Arquivar muda a linha de bloco: reencontra o botao depois que a lista nova chega.
  useEffect(() => {
    const alvo = ultimoArquivamentoRef.current;
    if (alvo === null) return;
    ultimoArquivamentoRef.current = null;
    document.getElementById(idBotaoArquivarTerceiro(alvo))?.focus();
  }, [terceiros]);

  const ativos = terceiros.filter((t) => !t.arquivado);
  const arquivados = terceiros.filter((t) => t.arquivado);

  return (
    <section aria-labelledby="titulo-terceiros" className="rounded-caixa border border-borda bg-superficie">
      <div className="border-b border-borda px-5 py-4">
        <h2 id="titulo-terceiros" className="text-sm font-medium text-tinta">
          Terceiros
        </h2>
        <p className="mt-1 text-xs text-tinta-fraca">
          Quem vai devolver um reembolso. Renomear muda o nome em todos os lançamentos; arquivar
          tira o terceiro das sugestões do painel e não mexe no que já foi lançado.
        </p>
      </div>

      {ativos.length === 0 ? (
        <p className="px-5 py-4 text-sm text-tinta-fraca">Nenhum terceiro em uso.</p>
      ) : (
        <ul>
          {ativos.map((terceiro) => (
            <li key={terceiro.id} className={CLASSE_LINHA}>
              {editandoId === terceiro.id ? (
                <FormularioTerceiro modo="editar" terceiro={terceiro} onFechar={() => setEditandoId(null)} />
              ) : (
                <LinhaTerceiro
                  terceiro={terceiro}
                  onArquivado={() => {
                    ultimoArquivamentoRef.current = terceiro.id;
                  }}
                  onEditar={() => setEditandoId(terceiro.id)}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="border-t border-borda px-5 py-4">
        <h3 className="text-xs font-medium tracking-wide text-tinta-fraca uppercase">Novo terceiro</h3>
        <div className="mt-2">
          <FormularioTerceiro modo="criar" />
        </div>
      </div>

      {arquivados.length > 0 && (
        <div className="border-t border-borda">
          <h3 className="px-5 pt-4 pb-1 text-xs font-medium tracking-wide text-tinta-fraca uppercase">
            Arquivados
          </h3>
          <ul>
            {arquivados.map((terceiro) => (
              <li key={terceiro.id} className={`${CLASSE_LINHA} opacity-60`}>
                <LinhaTerceiro
                  terceiro={terceiro}
                  onArquivado={() => {
                    ultimoArquivamentoRef.current = terceiro.id;
                  }}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
