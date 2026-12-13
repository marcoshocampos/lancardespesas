'use client';

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type TransitionStartFunction,
} from 'react';
import { Button } from '@/components/ui/button';
import { CampoValor } from '@/components/ui/campo-valor';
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { formatarCompetencia, mesesAoRedor } from '@/domain/competencia';
import {
  MAXIMO_DE_PARCELAS,
  alcanceDaFaixa,
  descreverLimitesDeParcelas,
  limitesDeParcelas,
  type Alcance,
  type LimitesDeParcelas,
} from '@/domain/divisao';
import {
  RAIO_DA_FATURA,
  competenciasTravadasDaConta,
  descreverTrava,
  divergenciaDaData,
  type FaturaTravada,
} from '@/domain/trava';
import { formatarBRL, formatarValorDoCampo, reaisParaCentavos } from '@/domain/money';
import { MAXIMO_DO_NOME_DO_TERCEIRO, nomeDoTerceiro, situacaoDoNome } from '@/domain/terceiro';
import { descreverSoma, escalarPartes, problemaDasPartes, validarPartes, type ParteDigitada } from '@/domain/partes';
import { acaoCriarLancamento, acaoEditarLancamento } from '@/server/actions/lancamento';
import type { LinhaGrade } from '@/server/repositorios/resumo';
import { alcanceInicial, faixaDaLinha, opcoesDeAlcance, temAlcance, travaDoAlcance } from './alcance-da-linha';
import { ControleAlcance } from './controle-alcance';
import { PartesDaCompra } from './partes-da-compra';
import {
  AVISO_DO_TERCEIRO,
  DESTINO_CONJUNTO,
  DESTINO_TERCEIRO,
  centavosDoTexto,
  lerLinhas,
  linhasDaDivisao,
  partesDaDivisao,
  quemAdiantouDe,
  somaDasLinhas,
  temTerceiro,
  type LinhaDaParte,
} from './partes-do-painel';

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

export type ModoPainel =
  | { modo: 'criar'; focoAoFechar?: string }
  | { modo: 'editar'; linha: LinhaGrade };

export const ID_BOTAO_NOVO_LANCAMENTO = 'botao-novo-lancamento';

export function idBotaoEditar(chaveDaLinha: string): string {
  return `botao-editar-${chaveDaLinha}`;
}

type EstadoAtual = { descricao: string; valorCentavos: number };

type CamposComuns = {
  descricao: string;
  valorCentavos: number;
  dataCompra: string;
  numeroParcelas: number;
  escopo: 'CONJUNTO' | 'PESSOAL';
  contaId: string;
  categoriaId: string;
  membroId?: string;
  ehReembolso: boolean;
  terceiroNome?: string;
  partes?: ParteDigitada[];
  fatura: string;
};

function extrairAtual(atual: unknown): EstadoAtual | null {
  if (
    atual !== null &&
    typeof atual === 'object' &&
    'descricao' in atual &&
    'valorCentavos' in atual &&
    typeof atual.descricao === 'string' &&
    typeof atual.valorCentavos === 'number'
  ) {
    return { descricao: atual.descricao, valorCentavos: atual.valorCentavos };
  }
  return null;
}

function avisoDaData(pelaData: string, numero: number, conta: Conta): string {
  const quem = numero > 1 ? `a parcela ${numero} cairia` : 'cairia';
  const porque =
    conta.tipo === 'CARTAO' && conta.diaFechamento !== null
      ? `o ${conta.nome} fecha dia ${conta.diaFechamento}`
      : 'é o mês do pagamento';
  return `Pela data, ${quem} na fatura de ${formatarCompetencia(pelaData)} — ${porque}.`;
}

function camposDaLinha(linha: LinhaGrade, fatura: string): Omit<CamposComuns, 'valorCentavos'> {
  return {
    descricao: linha.descricao,
    dataCompra: linha.dataCompra,
    numeroParcelas: linha.numeroParcelas,
    escopo: linha.escopo,
    contaId: linha.contaId,
    categoriaId: linha.categoriaId,
    ...(linha.escopo === 'PESSOAL' && linha.membroId ? { membroId: linha.membroId } : {}),
    ehReembolso: linha.ehReembolso,
    ...(linha.ehReembolso && linha.terceiroNome ? { terceiroNome: linha.terceiroNome } : {}),
    fatura,
  };
}

type FormularioProps = {
  estado: ModoPainel;
  contasAtivas: Conta[];
  contasDoMes: Conta[];
  categorias: Categoria[];
  terceiros: Terceiro[];
  membros: Membro[];
  competencia: string;
  travadas: readonly FaturaTravada[];
  hoje: string;
  pendente: boolean;
  iniciar: TransitionStartFunction;
  onFechar: () => void;
};

function Formulario({
  estado,
  contasAtivas,
  contasDoMes,
  categorias,
  terceiros,
  membros,
  competencia,
  travadas,
  hoje,
  pendente,
  iniciar,
  onFechar,
}: FormularioProps) {
  const [erro, setErro] = useState<string | null>(null);
  const [conflito, setConflito] = useState<EstadoAtual | null>(null);

  const editando = estado.modo === 'editar' ? estado : null;

  const opcoes = editando
    ? opcoesDeAlcance(editando.linha, competencia, travadas).map((o) =>
        editando.linha.origemValor === 'TOTAL' && o.valor !== 'TODAS' && o.bloqueio === null
          ? { ...o, bloqueio: 'O valor foi digitado como total da compra: só dá para editar todas as parcelas.' }
          : o,
      )
    : [];
  const mostraAlcance = editando !== null && temAlcance(editando.linha);
  const [alcance, setAlcance] = useState<Alcance>(
    mostraAlcance ? (alcanceInicial(opcoes) ?? 'SO_ESTA') : 'TODAS',
  );
  const travaDaLinha = editando ? travaDoAlcance(editando.linha, competencia, travadas, 'SO_ESTA') : null;
  const soValor = mostraAlcance && alcance === 'SO_ESTA';
  const semAlcance = mostraAlcance && alcanceInicial(opcoes) === null;
  const motivoSemAlcance = opcoes.find((o) => o.valor === 'TODAS')?.bloqueio ?? null;

  // Editar oferece tambem a conta do proprio lancamento, ainda que aposentada: sem ela o
  // select cai na primeira conta e grava o lancamento nela, em silencio.
  const idsAtivas = new Set(contasAtivas.map((c) => c.id));
  const contasOferecidas = editando
    ? contasDoMes.filter((c) => idsAtivas.has(c.id) || c.id === editando.linha.contaId)
    : contasAtivas;

  // Mesma regra para a categoria arquivada: sem ela o select cai na primeira em ordem
  // alfabetica e grava o lancamento nela, em silencio.
  const categoriasOferecidas = editando
    ? categorias.filter((c) => !c.arquivada || c.id === editando.linha.categoriaId)
    : categorias.filter((c) => !c.arquivada);

  const [dataCompra, setDataCompra] = useState(editando?.linha.dataCompra ?? hoje);
  const [contaId, setContaId] = useState(editando?.linha.contaId ?? contasOferecidas[0]?.id ?? '');

  const [fatura, setFatura] = useState(competencia);
  const [numeroParcelas, setNumeroParcelas] = useState(editando?.linha.numeroParcelas ?? 1);
  const [parcelaInicial, setParcelaInicial] = useState(1);

  const divisaoDaLinha = editando?.linha.divisao ?? null;

  const [ehReembolso, setEhReembolso] = useState(divisaoDaLinha ? false : (editando?.linha.ehReembolso ?? false));

  const terceiroDaLinha = divisaoDaLinha ? '' : (editando?.linha.terceiroNome ?? '');
  const [terceiroInicial, setTerceiroInicial] = useState(terceiroDaLinha);
  // Nao controlado: so alimenta o aviso, nunca volta para o campo.
  const [terceiroDigitado, setTerceiroDigitado] = useState(terceiroDaLinha);

  // Controlada, e so ela: ligar o reembolso preenche Terceiros — ver docs/api/componentes.md#despesaspainel-lancamentotsx
  const [categoriaId, setCategoriaId] = useState(
    editando?.linha.categoriaId ?? categoriasOferecidas[0]?.id ?? '',
  );

  const categoriaTerceiros = categoriasOferecidas.find(
    (c) => c.nome.trim().toLowerCase() === 'terceiros',
  );

  const terceirosSugeridos = terceiros
    .filter((t) => !t.arquivado)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }));
  const avisoDoTerceiro = soValor ? null : (AVISO_DO_TERCEIRO[situacaoDoNome(terceiroDigitado, terceiros)] ?? null);

  function alternarReembolso(ligado: boolean) {
    if (ligado) setTerceiroDigitado(terceiroInicial);
    setEhReembolso(ligado);
    if (ligado && categoriaTerceiros) setCategoriaId(categoriaTerceiros.id);
  }

  const meses = mesesAoRedor(competencia, RAIO_DA_FATURA);
  const travadasDaConta = competenciasTravadasDaConta(travadas, contaId);
  const numeroDaFatura = editando ? editando.linha.numero : parcelaInicial;
  const contaEscolhida = contasOferecidas.find((c) => c.id === contaId);
  const pelaData = contaEscolhida
    ? divergenciaDaData(dataCompra, contaEscolhida, fatura, numeroDaFatura)
    : null;
  const aviso = pelaData && contaEscolhida ? avisoDaData(pelaData, numeroDaFatura, contaEscolhida) : null;
  const alvo = editando ? alcanceDaFaixa(faixaDaLinha(editando.linha), editando.linha.numero, alcance) : null;
  const limitesParcelas: LimitesDeParcelas =
    editando && alvo
      ? limitesDeParcelas(alvo, editando.linha.numeroParcelas)
      : { minimo: 1, maximo: MAXIMO_DE_PARCELAS };
  const totalFixo = limitesParcelas.minimo === limitesParcelas.maximo;
  const parcelasBloqueadas = soValor || totalFixo;
  const motivoTotalFixo =
    editando && alvo && !soValor && alvo.final !== editando.linha.numeroParcelas
      ? `O total fica em ${editando.linha.numeroParcelas}: as parcelas depois da ${alvo.final} estão em outro lançamento.`
      : null;

  // ATENCAO, terceiro caso da mesma familia, hoje inalcancavel: membros so traz os ativos.
  // Se existir "desativar pessoa", este select precisa do tratamento de contasOferecidas.
  const escopoPadrao = editando
    ? editando.linha.escopo === 'CONJUNTO'
      ? 'CONJUNTO'
      : (editando.linha.membroId ?? membros[0]?.id ?? 'CONJUNTO')
    : (membros[0]?.id ?? 'CONJUNTO');

  // A lista e controlada, e Quem adiantou acompanha: ver docs/decisoes.md, A lista de partes e controlada.
  const [partes, setPartes] = useState<LinhaDaParte[] | null>(divisaoDaLinha ? linhasDaDivisao(divisaoDaLinha) : null);
  const [valorTexto, setValorTexto] = useState(
    editando ? formatarValorDoCampo(editando.linha.lancamentoValorCentavos) : '',
  );
  const [deQuem, setDeQuem] = useState(escopoPadrao);
  const [adiantou, setAdiantou] = useState(
    divisaoDaLinha
      ? divisaoDaLinha.escopo === 'CONJUNTO'
        ? DESTINO_CONJUNTO
        : (divisaoDaLinha.membroId ?? membros[0]?.id ?? DESTINO_CONJUNTO)
      : escopoPadrao,
  );

  const terceiroNaDivisao = partes !== null && temTerceiro(partes);
  const valorDaCompra = centavosDoTexto(valorTexto) ?? 0;
  const adiantouDoPainel = quemAdiantouDe(terceiroNaDivisao ? adiantou : DESTINO_CONJUNTO);
  const lidas = partes ? lerLinhas(partes) : null;
  const resumoDasPartes = partes ? descreverSoma(somaDasLinhas(partes), valorDaCompra) : '';
  const problemaAgora =
    lidas === null ? null : lidas.ok ? problemaDasPartes(lidas.partes, valorDaCompra, adiantouDoPainel) : lidas.erro;

  function linhaVazia(): LinhaDaParte {
    return { chave: crypto.randomUUID(), destino: '', terceiroNome: '', valorTexto: '' };
  }

  function dividir() {
    const primeira: LinhaDaParte = ehReembolso
      ? { chave: crypto.randomUUID(), destino: DESTINO_TERCEIRO, terceiroNome: terceiroDigitado, valorTexto }
      : { chave: crypto.randomUUID(), destino: deQuem, terceiroNome: '', valorTexto };
    setAdiantou(deQuem);
    setEhReembolso(false);
    setPartes([primeira, linhaVazia()]);
  }

  function acrescentarParte() {
    const nova = linhaVazia();
    setPartes((atuais) => (atuais ? [...atuais, nova] : atuais));
  }

  // Sobrou uma parte: o painel volta ao formato sem divisao, com o destino dela.
  function mudarPartes(novas: LinhaDaParte[]) {
    const [unica] = novas;
    if (novas.length !== 1 || !unica) {
      setPartes(novas);
      return;
    }
    if (unica.destino === DESTINO_TERCEIRO) {
      setDeQuem(adiantou);
      setEhReembolso(true);
      setTerceiroInicial(unica.terceiroNome);
      setTerceiroDigitado(unica.terceiroNome);
    } else {
      if (unica.destino !== '') setDeQuem(unica.destino);
      setEhReembolso(false);
    }
    setPartes(null);
  }

  // onSubmit e nao action={}: o React 19 reseta os campos nao controlados ao fim da transicao.
  // Ver docs/api/componentes.md#despesaspainel-lancamentotsx
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    // O FormData sai AGORA, sincrono: currentTarget e nulo depois que o handler retorna.
    const dados = new FormData(evento.currentTarget);

    setErro(null);
    setConflito(null);

    let valorCentavos: number;
    try {
      valorCentavos = reaisParaCentavos(String(dados.get('valor') ?? ''));
    } catch {
      setErro('Valor inválido. Use o formato 1.234,56.');
      return;
    }

    if (ehReembolso && !soValor && nomeDoTerceiro(String(dados.get('terceiroNome') ?? '')) === '') {
      setErro('Diga quem vai devolver.');
      document.getElementById('campo-terceiro')?.focus();
      return;
    }

    let partesLidas: ParteDigitada[] | null = null;
    if (partes !== null && !soValor) {
      const lidasAgora = lerLinhas(partes);
      if (!lidasAgora.ok) {
        setErro(lidasAgora.erro);
        return;
      }
      const problema = validarPartes(lidasAgora.partes, valorCentavos, adiantouDoPainel);
      if (problema) {
        setErro(problema);
        return;
      }
      partesLidas = lidasAgora.partes;
    }

    if (soValor && divisaoDaLinha) {
      const problema = validarPartes(
        escalarPartes(partesDaDivisao(divisaoDaLinha), valorCentavos),
        valorCentavos,
        { escopo: divisaoDaLinha.escopo, membroId: divisaoDaLinha.membroId },
      );
      if (problema) {
        setErro(problema);
        return;
      }
    }

    const escopoDoPainel =
      partesLidas === null ? String(dados.get('escopo')) : terceiroNaDivisao ? adiantou : DESTINO_CONJUNTO;
    const camposComuns: CamposComuns =
      soValor && editando
        ? { ...camposDaLinha(editando.linha, competencia), valorCentavos }
        : {
            descricao: String(dados.get('descricao') ?? ''),
            valorCentavos,
            dataCompra: String(dados.get('dataCompra') ?? ''),
            // Campo desabilitado nao vai no FormData: com o total fixo, o total vem da linha.
            numeroParcelas:
              totalFixo && editando
                ? editando.linha.numeroParcelas
                : Number(dados.get('numeroParcelas') ?? 1),
            escopo: escopoDoPainel === DESTINO_CONJUNTO ? 'CONJUNTO' : 'PESSOAL',
            contaId: String(dados.get('contaId') ?? ''),
            categoriaId,
            ...(escopoDoPainel === DESTINO_CONJUNTO ? {} : { membroId: escopoDoPainel }),
            ehReembolso: partesLidas === null && ehReembolso,
            // O nome so viaja com a marca ligada: desligar e salvar tem que desfazer a ligacao.
            ...(partesLidas === null && ehReembolso ? { terceiroNome: String(dados.get('terceiroNome') ?? '') } : {}),
            ...(partesLidas ? { partes: partesLidas } : {}),
            fatura,
          };

    if (editando) {
      enviarEdicao(camposComuns);
      return;
    }

    iniciar(async () => {
      try {
        const resultado = await acaoCriarLancamento({
          ...camposComuns,
          origemValor: 'POR_PARCELA',
          parcelaInicial: camposComuns.numeroParcelas > 1 ? parcelaInicial : 1,
        });

        if (!resultado.ok) {
          setErro(descreverTrava(resultado.travada));
          return;
        }

        onFechar();
      } catch (e) {
        setErro(e instanceof Error ? e.message : 'Não foi possível salvar.');
      }
    });
  }

  function enviarEdicao(campos: CamposComuns) {
    if (!editando) return;

    iniciar(async () => {
      try {
        const resultado = await acaoEditarLancamento(
          editando.linha.lancamentoId,
          editando.linha.versao,
          {
            ...campos,
            origemValor: editando.linha.origemValor,
          },
          alcance,
          editando.linha.numero,
        );

        if (!resultado.ok) {
          // Em recusa o formulario nunca reseta: so a mensagem muda.
          if (resultado.motivo === 'FATURA_TRAVADA') {
            setErro(descreverTrava(resultado.travada));
          } else if (resultado.motivo === 'TOTAL_INVALIDO') {
            setErro(descreverLimitesDeParcelas(resultado));
          } else {
            setErro(
              'Alguém salvou uma mudança nesse lançamento enquanto você editava. ' +
                'Confira o estado atual abaixo e tente de novo.',
            );
            setConflito(extrairAtual(resultado.atual));
          }
          return;
        }

        onFechar();
      } catch (e) {
        setErro(e instanceof Error ? e.message : 'Não foi possível salvar.');
      }
    });
  }

  return (
    <form onSubmit={enviar} className="flex h-full flex-col overflow-hidden">
      <SheetHeader>
        <SheetTitle>{editando ? 'Editar lançamento' : 'Novo lançamento'}</SheetTitle>
        <SheetDescription>
          {editando ? `Altere os dados de "${editando.linha.descricao}".` : 'Registre uma despesa nova do casal.'}
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
        {travaDaLinha && (
          <p role="alert" className="rounded-caixa border border-atencao bg-atencao-fundo p-3 text-sm text-atencao">
            {descreverTrava(travaDaLinha)}
          </p>
        )}

        {semAlcance && !travaDaLinha && motivoSemAlcance && (
          <p role="alert" className="rounded-caixa border border-atencao bg-atencao-fundo p-3 text-sm text-atencao">
            {motivoSemAlcance}
          </p>
        )}

        {mostraAlcance && !travaDaLinha && (
          <ControleAlcance
            nome="alcance-edicao"
            valor={alcance}
            opcoes={opcoes}
            onMudar={setAlcance}
            desabilitado={pendente}
          />
        )}

        <div className="space-y-1.5">
          <Label htmlFor="campo-descricao">Descrição</Label>
          <Input
            id="campo-descricao"
            name="descricao"
            disabled={soValor}
            required
            placeholder="Ex.: Supermercado"
            defaultValue={editando?.linha.descricao ?? ''}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="campo-data-compra">Data da compra</Label>
            <Input
              id="campo-data-compra"
              name="dataCompra"
              type="date"
              required
              defaultValue={editando?.linha.dataCompra ?? hoje}
              disabled={soValor}
              onChange={(evento) => setDataCompra(evento.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="campo-valor">Valor</Label>
            <CampoValor
              id="campo-valor"
              name="valor"
              required
              permitirNegativo
              valorInicial={editando ? editando.linha.lancamentoValorCentavos : null}
              onMudar={setValorTexto}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {partes === null ? (
            <div key="de-quem" className="space-y-1.5">
              <Label htmlFor="campo-escopo">De quem</Label>
              <Select name="escopo" required defaultValue={deQuem} onValueChange={setDeQuem} disabled={soValor}>
                <SelectTrigger id="campo-escopo" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {membros.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.nome}
                    </SelectItem>
                  ))}
                  <SelectItem value="CONJUNTO">Conjunto</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : terceiroNaDivisao ? (
            <div key="quem-adiantou" className="space-y-1.5">
              <Label htmlFor="campo-adiantou">Quem adiantou</Label>
              <Select name="escopo" required defaultValue={adiantou} onValueChange={setAdiantou} disabled={soValor}>
                <SelectTrigger id="campo-adiantou" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {membros.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.nome}
                    </SelectItem>
                  ))}
                  <SelectItem value="CONJUNTO">Conjunto</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div key="vazio" aria-hidden="true" />
          )}
          <div className="space-y-1.5">
            <Label htmlFor="campo-parcelas">Parcelas</Label>
            {/* key remonta o campo ao bloquear: desabilitado, ele mostra o total que sera gravado. */}
            <Input
              key={parcelasBloqueadas ? 'parcelas-fixas' : 'parcelas-livres'}
              id="campo-parcelas"
              name="numeroParcelas"
              type="number"
              min={limitesParcelas.minimo}
              max={limitesParcelas.maximo}
              defaultValue={editando?.linha.numeroParcelas ?? 1}
              disabled={parcelasBloqueadas}
              aria-describedby={motivoTotalFixo ? 'ajuda-parcelas' : undefined}
              onChange={(evento) => setNumeroParcelas(Number(evento.target.value))}
            />
            {motivoTotalFixo && (
              <p id="ajuda-parcelas" className="text-xs text-tinta-fraca">
                {motivoTotalFixo}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="campo-fatura">Fatura</Label>
            <Select value={fatura} onValueChange={setFatura} disabled={soValor}>
              <SelectTrigger id="campo-fatura" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {meses.map((mes) => {
                  const travada = travadasDaConta.has(mes);
                  return (
                    <SelectItem key={mes} value={mes} disabled={travada}>
                      {formatarCompetencia(mes)}
                      {travada ? ' · travada' : ''}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
          {!editando && numeroParcelas > 1 && (
            <div className="space-y-1.5">
              <Label htmlFor="campo-parcela-inicial">Começa na parcela</Label>
              <Input
                id="campo-parcela-inicial"
                type="number"
                min={1}
                max={numeroParcelas}
                value={parcelaInicial}
                onChange={(evento) => setParcelaInicial(Number(evento.target.value))}
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="campo-conta">Conta</Label>
            <Select
              name="contaId"
              required
              defaultValue={editando?.linha.contaId ?? contasOferecidas[0]?.id ?? ''}
              onValueChange={setContaId}
              disabled={soValor}
            >
              <SelectTrigger id="campo-conta" className="w-full">
                <SelectValue placeholder="Selecionar" />
              </SelectTrigger>
              <SelectContent>
                {contasOferecidas.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="campo-categoria">Categoria</Label>
            <Select
              name="categoriaId"
              required
              value={categoriaId}
              onValueChange={setCategoriaId}
              disabled={soValor}
            >
              <SelectTrigger id="campo-categoria" className="w-full">
                <SelectValue placeholder="Selecionar" />
              </SelectTrigger>
              <SelectContent>
                {categoriasOferecidas.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-4 space-y-3 rounded-caixa border border-borda-suave bg-superficie-alta p-3">
          {partes === null ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <Label htmlFor="campo-reembolso" className="text-sm">
                    Alguém vai devolver
                  </Label>
                  <p id="ajuda-reembolso" className="text-xs text-tinta-fraca">
                    Continua na fatura do cartão e sai do gasto de vocês, na linha{' '}
                    <strong className="font-medium">A receber</strong> do Resumo.
                  </p>
                </div>
                <Switch
                  id="campo-reembolso"
                  checked={ehReembolso}
                  disabled={soValor}
                  onCheckedChange={alternarReembolso}
                  aria-describedby="ajuda-reembolso"
                />
              </div>

              {ehReembolso && (
                <div className="space-y-1.5">
                  <Label htmlFor="campo-terceiro" className="text-xs font-normal text-tinta-fraca">
                    Quem vai devolver
                  </Label>
                  <Input
                    key={editando?.linha.lancamentoId ?? 'novo'}
                    id="campo-terceiro"
                    name="terceiroNome"
                    list="terceiros-sugeridos"
                    autoComplete="off"
                    disabled={soValor}
                    maxLength={MAXIMO_DO_NOME_DO_TERCEIRO}
                    placeholder="Nome"
                    defaultValue={terceiroInicial}
                    onInput={(evento) => setTerceiroDigitado(evento.currentTarget.value)}
                    aria-describedby={avisoDoTerceiro ? 'aviso-terceiro' : undefined}
                  />
                  {avisoDoTerceiro && (
                    <p id="aviso-terceiro" className="text-xs text-tinta-fraca">
                      {avisoDoTerceiro}
                    </p>
                  )}
                </div>
              )}

              <Button type="button" variant="outline" size="sm" onClick={dividir} disabled={soValor || pendente}>
                Dividir a compra
              </Button>
            </>
          ) : (
            <PartesDaCompra
              linhas={partes}
              membros={membros}
              terceiros={terceiros}
              resumo={resumoDasPartes}
              problema={problemaAgora}
              desabilitado={soValor || pendente}
              onMudar={mudarPartes}
              onAcrescentar={acrescentarParte}
            />
          )}
        </div>

        <datalist id="terceiros-sugeridos">
          {terceirosSugeridos.map((t) => (
            <option key={t.id} value={t.nome} />
          ))}
        </datalist>
      </div>

      <SheetFooter className="gap-3 border-t border-borda-suave">
        {aviso && <p className="text-xs text-atencao">{aviso}</p>}
        {erro && (
          <p role="alert" className="text-sm text-negativo">
            {erro}
          </p>
        )}
        {conflito && (
          <p className="text-sm text-tinta-fraca">
            Estado atual gravado: <strong className="text-tinta">{conflito.descricao}</strong>,{' '}
            {formatarBRL(conflito.valorCentavos)}.
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onFechar} disabled={pendente}>
            Cancelar
          </Button>
          <Button type="submit" disabled={pendente || travaDaLinha !== null || semAlcance}>
            {pendente ? 'Salvando…' : editando ? 'Salvar' : 'Adicionar'}
          </Button>
        </div>
      </SheetFooter>
    </form>
  );
}

type Props = {
  estado: ModoPainel | null;
  contasAtivas: Conta[];
  contasDoMes: Conta[];
  categorias: Categoria[];
  terceiros: Terceiro[];
  membros: Membro[];
  competencia: string;
  travadas: readonly FaturaTravada[];
  hoje: string;
  onFechar: () => void;
};

export function PainelLancamento({
  estado,
  contasAtivas,
  contasDoMes,
  categorias,
  terceiros,
  membros,
  competencia,
  travadas,
  hoje,
  onFechar,
}: Props) {
  const [pendente, iniciar] = useTransition();

  // Guarda o alvo do foco ao ABRIR: onFechar zera o estado antes de onCloseAutoFocus rodar.
  const focoAoFecharRef = useRef(ID_BOTAO_NOVO_LANCAMENTO);

  useEffect(() => {
    if (estado === null) return;
    focoAoFecharRef.current =
      estado.modo === 'editar'
        ? idBotaoEditar(estado.linha.chaveDaLinha)
        : (estado.focoAoFechar ?? ID_BOTAO_NOVO_LANCAMENTO);
  }, [estado]);

  return (
    <Sheet
      open={estado !== null}
      onOpenChange={(aberto) => {
        if (!aberto && !pendente) onFechar();
      }}
    >
      <SheetContent
        className="flex flex-col gap-0 data-[side=right]:sm:max-w-md"
        onEscapeKeyDown={(evento) => {
          if (pendente) evento.preventDefault();
        }}
        onInteractOutside={(evento) => {
          if (pendente) evento.preventDefault();
        }}
        onCloseAutoFocus={(evento) => {
          // Volta para quem abriu; se a linha saiu da grade, cai no botao fixo e nunca fica sem foco.
          evento.preventDefault();
          const alvo =
            document.getElementById(focoAoFecharRef.current) ?? document.getElementById(ID_BOTAO_NOVO_LANCAMENTO);
          alvo?.focus();
        }}
      >
        {/* Remonta a cada abertura pelo estado && do pai, nunca por key: senao reabrir mostra o valor velho. */}
        {estado && (
          <Formulario
            estado={estado}
            contasAtivas={contasAtivas}
            contasDoMes={contasDoMes}
            categorias={categorias}
            terceiros={terceiros}
            membros={membros}
            competencia={competencia}
            travadas={travadas}
            hoje={hoje}
            pendente={pendente}
            iniciar={iniciar}
            onFechar={onFechar}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
