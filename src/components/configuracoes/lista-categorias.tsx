'use client';

import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { Archive, ArchiveRestore, Pencil } from 'lucide-react';
import { CampoCor, CampoNome } from '@/components/configuracoes/campos-nome-e-cor';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  acaoArquivarCategoria,
  acaoCriarCategoria,
  acaoEditarCategoria,
} from '@/server/actions/configuracao';
import type { ResultadoConfiguracao } from '@/server/repositorios/configuracao';

type Categoria = { id: string; nome: string; cor: string; arquivada: boolean };

type MotivoDeRecusa = Extract<ResultadoConfiguracao<unknown>, { ok: false }>['motivo'];

type ErroDeFormulario = { mensagem: string; noCampoNome: boolean };

const COR_INICIAL = '#7A7A7A';

function mensagemDeRecusa(motivo: MotivoDeRecusa): string {
  switch (motivo) {
    case 'NOME_DUPLICADO':
      return 'Já existe uma categoria com esse nome.';
    case 'NAO_ENCONTRADO':
      return 'Essa categoria não existe mais. Atualize a página para ver a lista como ela está agora.';
  }
}

function mensagemDeFalha(erro: unknown): string {
  return erro instanceof Error ? erro.message : 'Não foi possível salvar.';
}

function idBotaoEditarCategoria(categoriaId: string): string {
  return `editar-categoria-${categoriaId}`;
}

function idBotaoArquivarCategoria(categoriaId: string): string {
  return `arquivar-categoria-${categoriaId}`;
}

type PropsCampos = {
  idNome: string;
  idCor: string;
  idErro: string;
  nome: string;
  cor: string;
  rotuloNome: string;
  rotuloCor: string;
  rotulosVisiveis: boolean;
  focoAoMontar: boolean;
  erro: ErroDeFormulario | null;
};

function CamposNomeECor({
  idNome,
  idCor,
  idErro,
  nome,
  cor,
  rotuloNome,
  rotuloCor,
  rotulosVisiveis,
  focoAoMontar,
  erro,
}: PropsCampos) {
  const classeRotulo = rotulosVisiveis ? 'text-xs font-normal text-tinta-fraca' : 'sr-only';
  const classeGrupo = rotulosVisiveis ? 'space-y-1.5' : '';

  return (
    <>
      <div className={classeGrupo}>
        <Label htmlFor={idCor} className={classeRotulo}>
          {rotuloCor}
        </Label>
        <CampoCor id={idCor} defaultValue={cor} />
      </div>

      <div className={`min-w-0 flex-1 ${classeGrupo}`}>
        <Label htmlFor={idNome} className={classeRotulo}>
          {rotuloNome}
        </Label>
        <CampoNome
          id={idNome}
          defaultValue={nome}
          autoFocus={focoAoMontar}
          placeholder="Ex.: Mercado"
          aria-invalid={erro?.noCampoNome ? true : undefined}
          aria-describedby={erro ? idErro : undefined}
        />
      </div>
    </>
  );
}

type PropsFormulario =
  | { modo: 'criar' }
  | { modo: 'editar'; categoria: Categoria; onFechar: () => void };

function FormularioCategoria(props: PropsFormulario) {
  const [erro, setErro] = useState<ErroDeFormulario | null>(null);
  const [pendente, iniciar] = useTransition();

  const editando = props.modo === 'editar' ? props : null;
  const idBase = editando ? `categoria-${editando.categoria.id}` : 'categoria-nova';
  const idNome = `${idBase}-nome`;
  const idCor = `${idBase}-cor`;
  const idErro = `${idBase}-erro`;

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const dados = new FormData(formulario);
    const entrada = { nome: String(dados.get('nome') ?? ''), cor: String(dados.get('cor') ?? '') };

    setErro(null);
    iniciar(async () => {
      try {
        const resultado = editando
          ? await acaoEditarCategoria(editando.categoria.id, entrada)
          : await acaoCriarCategoria(entrada);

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
      <CamposNomeECor
        idNome={idNome}
        idCor={idCor}
        idErro={idErro}
        nome={editando?.categoria.nome ?? ''}
        cor={editando?.categoria.cor ?? COR_INICIAL}
        rotuloNome={editando ? `Nome da categoria ${editando.categoria.nome}` : 'Nome'}
        rotuloCor={editando ? `Cor da categoria ${editando.categoria.nome}` : 'Cor'}
        rotulosVisiveis={editando === null}
        focoAoMontar={editando !== null}
        erro={erro}
      />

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
  categoria: Categoria;
  onArquivado: () => void;
  onEditar?: () => void;
};

function LinhaCategoria({ categoria, onArquivado, onEditar }: PropsLinha) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const arquivando = !categoria.arquivada;
  const acao = arquivando ? 'Arquivar' : 'Desarquivar';
  const rotuloDoBotao = pendente ? (arquivando ? 'Arquivando…' : 'Desarquivando…') : acao;

  function alternarArquivamento() {
    setErro(null);
    iniciar(async () => {
      try {
        const resultado = await acaoArquivarCategoria(categoria.id, arquivando);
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
        aria-hidden="true"
        className="size-3 shrink-0 rounded-full"
        style={{ backgroundColor: categoria.cor }}
      />
      <span
        className={`min-w-0 flex-1 truncate text-sm ${
          categoria.arquivada ? 'text-tinta-fraca' : 'text-tinta'
        }`}
      >
        {categoria.nome}
      </span>

      <div className="flex shrink-0 items-center gap-1">
        {onEditar && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            id={idBotaoEditarCategoria(categoria.id)}
            onClick={onEditar}
            disabled={pendente}
            aria-label={`Editar ${categoria.nome}`}
          >
            <Pencil aria-hidden="true" />
            Editar
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          id={idBotaoArquivarCategoria(categoria.id)}
          onClick={alternarArquivamento}
          disabled={pendente}
          aria-label={`${acao} ${categoria.nome}`}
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

export function ListaCategorias({ categorias }: { categorias: Categoria[] }) {
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const ultimaEdicaoRef = useRef<string | null>(null);
  const ultimoArquivamentoRef = useRef<string | null>(null);

  // Devolve o foco ao botao que abriu; sem isto ele cai no body.
  useEffect(() => {
    if (editandoId !== null) {
      ultimaEdicaoRef.current = editandoId;
      return;
    }
    const alvo = ultimaEdicaoRef.current;
    if (alvo === null) return;
    ultimaEdicaoRef.current = null;
    document.getElementById(idBotaoEditarCategoria(alvo))?.focus();
  }, [editandoId]);

  // Depende da lista, e nao do clique: o botao so existe no bloco novo depois da resposta.
  useEffect(() => {
    const alvo = ultimoArquivamentoRef.current;
    if (alvo === null) return;
    ultimoArquivamentoRef.current = null;
    document.getElementById(idBotaoArquivarCategoria(alvo))?.focus();
  }, [categorias]);

  const ativas = categorias.filter((c) => !c.arquivada);
  const arquivadas = categorias.filter((c) => c.arquivada);

  return (
    <section
      aria-labelledby="titulo-categorias"
      className="rounded-caixa border border-borda bg-superficie"
    >
      <div className="border-b border-borda px-5 py-4">
        <h2 id="titulo-categorias" className="text-sm font-medium text-tinta">
          Categorias
        </h2>
        <p className="mt-1 text-xs text-tinta-fraca">
          A cor identifica a categoria na grade de despesas. Arquivar tira a categoria das opções
          de lançamento novo e não mexe no que já foi lançado.
        </p>
      </div>

      {ativas.length === 0 ? (
        <p className="px-5 py-4 text-sm text-tinta-fraca">Nenhuma categoria em uso.</p>
      ) : (
        <ul>
          {ativas.map((categoria) => (
            <li key={categoria.id} className={CLASSE_LINHA}>
              {editandoId === categoria.id ? (
                <FormularioCategoria
                  modo="editar"
                  categoria={categoria}
                  onFechar={() => setEditandoId(null)}
                />
              ) : (
                <LinhaCategoria
                  categoria={categoria}
                  onArquivado={() => {
                    ultimoArquivamentoRef.current = categoria.id;
                  }}
                  onEditar={() => setEditandoId(categoria.id)}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="border-t border-borda px-5 py-4">
        <h3 className="text-xs font-medium tracking-wide text-tinta-fraca uppercase">
          Nova categoria
        </h3>
        <div className="mt-2">
          <FormularioCategoria modo="criar" />
        </div>
      </div>

      {arquivadas.length > 0 && (
        <div className="border-t border-borda">
          <h3 className="px-5 pt-4 pb-1 text-xs font-medium tracking-wide text-tinta-fraca uppercase">
            Arquivadas
          </h3>
          <ul>
            {arquivadas.map((categoria) => (
              <li key={categoria.id} className={`${CLASSE_LINHA} opacity-60`}>
                <LinhaCategoria
                  categoria={categoria}
                  onArquivado={() => {
                    ultimoArquivamentoRef.current = categoria.id;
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
