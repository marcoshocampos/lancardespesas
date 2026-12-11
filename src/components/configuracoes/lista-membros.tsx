'use client';

import { useEffect, useOptimistic, useRef, useState, useTransition, type FormEvent } from 'react';
import { Pencil } from 'lucide-react';
import { CampoCor, CampoNome } from '@/components/configuracoes/campos-nome-e-cor';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { acaoDefinirQuemAbsorveSobra, acaoEditarMembro } from '@/server/actions/configuracao';
import type { ResultadoConfiguracao } from '@/server/repositorios/configuracao';

type Membro = { id: string; nome: string; cor: string; ativo: boolean; absorveSobra: boolean };

type MotivoDeRecusa = Extract<ResultadoConfiguracao<unknown>, { ok: false }>['motivo'];

type ErroDeFormulario = { mensagem: string; noCampoNome: boolean };

function mensagemDeRecusa(motivo: MotivoDeRecusa): string {
  switch (motivo) {
    case 'NOME_DUPLICADO':
      return 'Já existe uma pessoa com esse nome.';
    case 'NAO_ENCONTRADO':
      return 'Essa pessoa não existe mais. Atualize a página para ver a lista como ela está agora.';
  }
}

function mensagemDeFalha(erro: unknown): string {
  return erro instanceof Error ? erro.message : 'Não foi possível salvar.';
}

function idBotaoEditarMembro(membroId: string): string {
  return `editar-membro-${membroId}`;
}

const ID_EXPLICACAO_DA_SOBRA = 'explicacao-absorve-sobra';

function FormularioMembro({ membro, onFechar }: { membro: Membro; onFechar: () => void }) {
  const [erro, setErro] = useState<ErroDeFormulario | null>(null);
  const [pendente, iniciar] = useTransition();

  const idBase = `membro-${membro.id}`;
  const idNome = `${idBase}-nome`;
  const idCor = `${idBase}-cor`;
  const idErro = `${idBase}-erro`;

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    const entrada = { nome: String(dados.get('nome') ?? ''), cor: String(dados.get('cor') ?? '') };

    setErro(null);
    iniciar(async () => {
      try {
        const resultado = await acaoEditarMembro(membro.id, entrada);

        if (!resultado.ok) {
          // Recusa nunca fecha o formulario nem limpa o campo.
          setErro({
            mensagem: mensagemDeRecusa(resultado.motivo),
            noCampoNome: resultado.motivo === 'NOME_DUPLICADO',
          });
          return;
        }

        onFechar();
      } catch (e) {
        setErro({ mensagem: mensagemDeFalha(e), noCampoNome: false });
      }
    });
  }

  return (
    <form onSubmit={enviar} className="flex flex-wrap items-end gap-2">
      <div>
        <Label htmlFor={idCor} className="sr-only">
          {`Cor de ${membro.nome}`}
        </Label>
        <CampoCor id={idCor} defaultValue={membro.cor} />
      </div>

      <div className="min-w-0 flex-1">
        <Label htmlFor={idNome} className="sr-only">
          {`Nome de ${membro.nome}`}
        </Label>
        <CampoNome
          id={idNome}
          defaultValue={membro.nome}
          autoFocus
          aria-invalid={erro?.noCampoNome ? true : undefined}
          aria-describedby={erro ? idErro : undefined}
        />
      </div>

      <Button type="submit" disabled={pendente}>
        {pendente ? 'Salvando…' : 'Salvar'}
      </Button>
      <Button type="button" variant="outline" onClick={onFechar} disabled={pendente}>
        Cancelar
      </Button>

      {erro && (
        <p id={idErro} role="alert" className="w-full text-sm text-negativo">
          {erro.mensagem}
        </p>
      )}
    </form>
  );
}

function LinhaMembro({ membro, onEditar }: { membro: Membro; onEditar: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span
        aria-hidden="true"
        className="size-3 shrink-0 rounded-full"
        style={{ backgroundColor: membro.cor }}
      />
      <span
        className={`min-w-0 flex-1 truncate text-sm ${
          membro.ativo ? 'text-tinta' : 'text-tinta-fraca'
        }`}
      >
        {membro.nome}
        {!membro.ativo && <span className="ml-2 text-xs">(inativa)</span>}
      </span>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        id={idBotaoEditarMembro(membro.id)}
        onClick={onEditar}
        aria-label={`Editar ${membro.nome}`}
      >
        <Pencil aria-hidden="true" />
        Editar
      </Button>
    </div>
  );
}

function EscolhaDaSobra({ membros }: { membros: Membro[] }) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const doServidor = membros.find((membro) => membro.absorveSobra)?.id ?? null;
  const [escolhido, escolherOtimista] = useOptimistic(doServidor);

  function escolher(membroId: string) {
    setErro(null);
    iniciar(async () => {
      escolherOtimista(membroId);
      try {
        const resultado = await acaoDefinirQuemAbsorveSobra(membroId);
        if (!resultado.ok) {
          setErro(mensagemDeRecusa(resultado.motivo));
          return;
        }
      } catch (e) {
        setErro(mensagemDeFalha(e));
      }
    });
  }

  return (
    <div className="border-t border-borda px-5 py-4">
      <fieldset>
        <legend className="text-xs font-medium tracking-wide text-tinta-fraca uppercase">
          Sobra do rateio
        </legend>
        <p id={ID_EXPLICACAO_DA_SOBRA} className="mt-1 text-xs text-tinta-fraca">
          Quem fica com o centavo de sobra quando o rateio 50/50 não divide exato.
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-4">
          {membros.map((membro) => (
            <Label key={membro.id} className="cursor-pointer text-sm font-normal text-tinta">
              <input
                type="radio"
                name="absorve-sobra"
                value={membro.id}
                checked={escolhido === membro.id}
                onChange={() => escolher(membro.id)}
                aria-describedby={ID_EXPLICACAO_DA_SOBRA}
                className="size-4 cursor-pointer accent-acento"
              />
              {membro.nome}
            </Label>
          ))}

          {pendente && (
            <span role="status" className="text-xs text-tinta-fraca">
              Salvando…
            </span>
          )}
        </div>

        {escolhido === null && (
          <p className="mt-2 text-sm text-atencao">
            Ninguém está marcado — escolha quem absorve a sobra.
          </p>
        )}

        {erro && (
          <p role="alert" className="mt-2 text-sm text-negativo">
            {erro}
          </p>
        )}
      </fieldset>
    </div>
  );
}

const CLASSE_LINHA = 'border-b border-borda-suave px-5 py-2.5 last:border-0';

export function ListaMembros({ membros }: { membros: Membro[] }) {
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const ultimaEdicaoRef = useRef<string | null>(null);

  // Devolve o foco ao botao que abriu; sem isto ele cai no body.
  useEffect(() => {
    if (editandoId !== null) {
      ultimaEdicaoRef.current = editandoId;
      return;
    }
    const alvo = ultimaEdicaoRef.current;
    if (alvo === null) return;
    ultimaEdicaoRef.current = null;
    document.getElementById(idBotaoEditarMembro(alvo))?.focus();
  }, [editandoId]);

  return (
    <section
      aria-labelledby="titulo-membros"
      className="rounded-caixa border border-borda bg-superficie"
    >
      <div className="border-b border-borda px-5 py-4">
        <h2 id="titulo-membros" className="text-sm font-medium text-tinta">
          Pessoas
        </h2>
        <p className="mt-1 text-xs text-tinta-fraca">
          O nome e a cor identificam cada pessoa na grade de despesas e no resumo. O e-mail não
          muda por aqui: é ele que autoriza a entrada no sistema.
        </p>
      </div>

      {membros.length === 0 ? (
        <p className="px-5 py-4 text-sm text-tinta-fraca">Nenhuma pessoa cadastrada.</p>
      ) : (
        <>
          <ul>
            {membros.map((membro) => (
              <li
                key={membro.id}
                className={membro.ativo ? CLASSE_LINHA : `${CLASSE_LINHA} opacity-60`}
              >
                {editandoId === membro.id ? (
                  <FormularioMembro membro={membro} onFechar={() => setEditandoId(null)} />
                ) : (
                  <LinhaMembro membro={membro} onEditar={() => setEditandoId(membro.id)} />
                )}
              </li>
            ))}
          </ul>

          <EscolhaDaSobra membros={membros} />
        </>
      )}
    </section>
  );
}
