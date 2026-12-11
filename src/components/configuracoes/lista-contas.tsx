'use client';

import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { CampoCor, CampoNome } from '@/components/configuracoes/campos-nome-e-cor';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  acaoCriarConta,
  acaoEditarConta,
  type CampoDeCartao,
  type ResultadoEdicaoConta,
} from '@/server/actions/configuracao';

type Conta = {
  id: string;
  nome: string;
  tipo: 'CARTAO' | 'EXTERNA';
  cor: string;
  ativa: boolean;
  diaFechamento: number | null;
  diaVencimento: number | null;
};

type RecusaDeConta = Extract<ResultadoEdicaoConta, { ok: false }>;

type CampoDeConta = 'nome' | CampoDeCartao;

type ErroDeFormulario = { mensagem: string; campos: readonly CampoDeConta[] };

const PRIMEIRO_DIA = 1;
const ULTIMO_DIA = 31;

function erroDeRecusa(recusa: RecusaDeConta): ErroDeFormulario {
  switch (recusa.motivo) {
    case 'CARTAO_SEM_DIAS':
      return { mensagem: recusa.mensagem, campos: recusa.campos };
    case 'NOME_DUPLICADO':
      return { mensagem: 'Já existe uma conta com esse nome.', campos: ['nome'] };
    case 'NAO_ENCONTRADO':
      return {
        mensagem:
          'Essa conta não existe mais. Atualize a página para ver a lista como ela está agora.',
        campos: [],
      };
  }
}

function mensagemDeFalha(erro: unknown): string {
  return erro instanceof Error ? erro.message : 'Não foi possível salvar.';
}

function idBotaoEditarConta(contaId: string): string {
  return `editar-conta-${contaId}`;
}

type MarcacaoDeCampo = { 'aria-invalid'?: true; 'aria-describedby'?: string };

function marcacaoDoCampo(
  campo: CampoDeConta,
  erro: ErroDeFormulario | null,
  idErro: string,
): MarcacaoDeCampo {
  if (!erro?.campos.includes(campo)) return {};
  return { 'aria-invalid': true, 'aria-describedby': idErro };
}

function diaDoFormulario(valor: FormDataEntryValue | null): number | null {
  if (valor === null) return null;
  const texto = String(valor).trim();
  if (texto === '') return null;
  const numero = Number(texto);
  return Number.isInteger(numero) ? numero : null;
}

function descricaoDaConta(conta: Conta): string {
  if (conta.tipo !== 'CARTAO') return 'Conta externa';
  const fecha =
    conta.diaFechamento === null ? 'sem dia de fechamento' : `fecha dia ${conta.diaFechamento}`;
  const vence =
    conta.diaVencimento === null ? 'sem dia de vencimento' : `vence dia ${conta.diaVencimento}`;
  return `Cartão · ${fecha} · ${vence}`;
}

const CLASSE_ROTULO = 'text-xs font-normal text-tinta-fraca';

function CamposDeCartao({
  idBase,
  idErro,
  erro,
  fechamento,
  vencimento,
}: {
  idBase: string;
  idErro: string;
  erro: ErroDeFormulario | null;
  fechamento: number | null;
  vencimento: number | null;
}) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor={`${idBase}-fechamento`} className={CLASSE_ROTULO}>
          Fecha dia
        </Label>
        <Input
          id={`${idBase}-fechamento`}
          name="diaFechamento"
          type="number"
          inputMode="numeric"
          required
          min={PRIMEIRO_DIA}
          max={ULTIMO_DIA}
          step={1}
          defaultValue={fechamento ?? ''}
          className="w-20"
          {...marcacaoDoCampo('diaFechamento', erro, idErro)}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${idBase}-vencimento`} className={CLASSE_ROTULO}>
          Vence dia
        </Label>
        <Input
          id={`${idBase}-vencimento`}
          name="diaVencimento"
          type="number"
          inputMode="numeric"
          required
          min={PRIMEIRO_DIA}
          max={ULTIMO_DIA}
          step={1}
          defaultValue={vencimento ?? ''}
          className="w-20"
          {...marcacaoDoCampo('diaVencimento', erro, idErro)}
        />
      </div>
    </>
  );
}

function FormularioConta({ conta, onFechar }: { conta: Conta; onFechar: () => void }) {
  const [erro, setErro] = useState<ErroDeFormulario | null>(null);
  const [ativa, setAtiva] = useState(conta.ativa);
  const [pendente, iniciar] = useTransition();

  const ehCartao = conta.tipo === 'CARTAO';
  const idBase = `conta-${conta.id}`;
  const idNome = `${idBase}-nome`;
  const idCor = `${idBase}-cor`;
  const idAtiva = `${idBase}-ativa`;
  const idErro = `${idBase}-erro`;

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    const entrada = {
      nome: String(dados.get('nome') ?? ''),
      cor: String(dados.get('cor') ?? ''),
      diaFechamento: diaDoFormulario(dados.get('diaFechamento')),
      diaVencimento: diaDoFormulario(dados.get('diaVencimento')),
      ativa,
    };

    setErro(null);
    iniciar(async () => {
      try {
        const resultado = await acaoEditarConta(conta.id, entrada);

        if (!resultado.ok) {
          // Recusa nunca fecha o formulario nem limpa o campo.
          setErro(erroDeRecusa(resultado));
          return;
        }

        onFechar();
      } catch (e) {
        setErro({ mensagem: mensagemDeFalha(e), campos: [] });
      }
    });
  }

  return (
    <form onSubmit={enviar} className="flex flex-wrap items-end gap-2">
      <div className="space-y-1.5">
        <Label htmlFor={idCor} className={CLASSE_ROTULO}>
          Cor
        </Label>
        <CampoCor id={idCor} defaultValue={conta.cor} />
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <Label htmlFor={idNome} className={CLASSE_ROTULO}>
          Nome
        </Label>
        <CampoNome
          id={idNome}
          defaultValue={conta.nome}
          autoFocus
          {...marcacaoDoCampo('nome', erro, idErro)}
        />
      </div>

      {ehCartao && (
        <CamposDeCartao
          idBase={idBase}
          idErro={idErro}
          erro={erro}
          fechamento={conta.diaFechamento}
          vencimento={conta.diaVencimento}
        />
      )}

      <div className="flex items-center gap-2 pb-1.5">
        <Switch id={idAtiva} checked={ativa} onCheckedChange={setAtiva} />
        <Label htmlFor={idAtiva} className={CLASSE_ROTULO}>
          Ativa
        </Label>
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

function FormularioContaNova({ onFechar }: { onFechar: () => void }) {
  const [erro, setErro] = useState<ErroDeFormulario | null>(null);
  const [tipo, setTipo] = useState<'CARTAO' | 'EXTERNA'>('CARTAO');
  const [pendente, iniciar] = useTransition();

  const idBase = 'conta-nova';
  const idErro = `${idBase}-erro`;
  const ehCartao = tipo === 'CARTAO';

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    const entrada = {
      nome: String(dados.get('nome') ?? ''),
      tipo,
      cor: String(dados.get('cor') ?? ''),
      diaFechamento: diaDoFormulario(dados.get('diaFechamento')),
      diaVencimento: diaDoFormulario(dados.get('diaVencimento')),
    };

    setErro(null);
    iniciar(async () => {
      try {
        const resultado = await acaoCriarConta(entrada);
        if (!resultado.ok) {
          setErro(erroDeRecusa(resultado));
          return;
        }
        onFechar();
      } catch (e) {
        setErro({ mensagem: mensagemDeFalha(e), campos: [] });
      }
    });
  }

  return (
    <form onSubmit={enviar} className="flex flex-wrap items-end gap-2">
      <div className="space-y-1.5">
        <Label htmlFor={`${idBase}-cor`} className={CLASSE_ROTULO}>
          Cor
        </Label>
        <CampoCor id={`${idBase}-cor`} defaultValue="#155e63" />
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <Label htmlFor={`${idBase}-nome`} className={CLASSE_ROTULO}>
          Nome
        </Label>
        <CampoNome
          id={`${idBase}-nome`}
          defaultValue=""
          autoFocus
          {...marcacaoDoCampo('nome', erro, idErro)}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${idBase}-tipo`} className={CLASSE_ROTULO}>
          Tipo
        </Label>
        <Select value={tipo} onValueChange={(v) => setTipo(v === 'EXTERNA' ? 'EXTERNA' : 'CARTAO')}>
          <SelectTrigger id={`${idBase}-tipo`} className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="CARTAO">Cartão</SelectItem>
            <SelectItem value="EXTERNA">Externa</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {ehCartao && (
        <CamposDeCartao
          idBase={idBase}
          idErro={idErro}
          erro={erro}
          fechamento={null}
          vencimento={null}
        />
      )}

      <Button type="submit" disabled={pendente}>
        {pendente ? 'Criando…' : 'Criar'}
      </Button>
      <Button type="button" variant="outline" onClick={onFechar} disabled={pendente}>
        Cancelar
      </Button>

      <p className="w-full text-xs text-tinta-fraca">
        O tipo não muda depois de criada: trocar cartão por externa numa conta que já tem fatura
        conferida não é edição, é migração de dado.
      </p>

      {erro && (
        <p id={idErro} role="alert" className="w-full text-sm text-negativo">
          {erro.mensagem}
        </p>
      )}
    </form>
  );
}

function LinhaConta({ conta, onEditar }: { conta: Conta; onEditar: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span
        aria-hidden="true"
        className="size-3 shrink-0 rounded-full"
        style={{ backgroundColor: conta.cor }}
      />
      <span
        className={`min-w-0 flex-1 truncate text-sm ${
          conta.ativa ? 'text-tinta' : 'text-tinta-fraca'
        }`}
      >
        {conta.nome}
        {!conta.ativa && <span className="ml-2 text-xs">(inativa)</span>}
      </span>

      <span className="shrink-0 text-xs text-tinta-fraca">{descricaoDaConta(conta)}</span>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        id={idBotaoEditarConta(conta.id)}
        onClick={onEditar}
        aria-label={`Editar ${conta.nome}`}
      >
        <Pencil aria-hidden="true" />
        Editar
      </Button>
    </div>
  );
}

const CLASSE_LINHA = 'border-b border-borda-suave px-5 py-2.5 last:border-0';

export function ListaContas({ contas }: { contas: Conta[] }) {
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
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
    document.getElementById(idBotaoEditarConta(alvo))?.focus();
  }, [editandoId]);

  return (
    <section
      aria-labelledby="titulo-contas"
      className="rounded-caixa border border-borda bg-superficie"
    >
      <div className="border-b border-borda px-5 py-4">
        <h2 id="titulo-contas" className="text-sm font-medium text-tinta">
          Contas
        </h2>
        <p className="mt-1 text-xs text-tinta-fraca">
          De onde o dinheiro sai. Conta nova entra no fim da ordem das colunas do Resumo, e o
          tipo — cartão ou externa — não muda depois de criada.
        </p>
        <p className="mt-1 text-xs text-tinta-fraca">
          Desativar tira a conta das opções de lançamento novo e das colunas do Resumo. Desative
          só conta sem lançamento nenhum: enquanto houver, o mês em que ela aparece deixa de
          abrir.
        </p>

        <div className="mt-3">
          {criando ? (
            <FormularioContaNova onFechar={() => setCriando(false)} />
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={() => setCriando(true)}>
              <Plus aria-hidden="true" />
              Nova conta
            </Button>
          )}
        </div>
      </div>

      {contas.length === 0 ? (
        <p className="px-5 py-4 text-sm text-tinta-fraca">Nenhuma conta cadastrada.</p>
      ) : (
        <ul>
          {contas.map((conta) => (
            <li key={conta.id} className={conta.ativa ? CLASSE_LINHA : `${CLASSE_LINHA} opacity-60`}>
              {editandoId === conta.id ? (
                <FormularioConta conta={conta} onFechar={() => setEditandoId(null)} />
              ) : (
                <LinhaConta conta={conta} onEditar={() => setEditandoId(conta.id)} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
