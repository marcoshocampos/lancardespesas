'use client';

import { useEffect, useOptimistic, useRef, useState, useTransition } from 'react';
import { ChevronDown, CircleCheck, CircleDashed, Ellipsis, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FaixaCor } from '@/components/ui/faixa-cor';
import type { Grupo } from '@/domain/agrupamento';
import { formatarBRL } from '@/domain/money';
import type { FaturaTravada } from '@/domain/trava';
import { acaoMarcarPago } from '@/server/actions/lancamento';
import type { LinhaGrade } from '@/server/repositorios/resumo';
import { chaveDoConferido } from './conferidos';
import { DialogoExclusao } from './dialogo-exclusao';
import { descricaoDaLinha } from './descricao-da-linha';
import { idBotaoEditar } from './painel-lancamento';

type Categoria = { id: string; nome: string; cor: string };

export type ItemDeGrupo = { chave: string; valorCentavos: number; linha: LinhaGrade };

type Props = {
  titulo: string;
  cores: readonly string[];
  grupo: Grupo<ItemDeGrupo>;
  colSpan: number;
  competencia: string;
  travadas: readonly FaturaTravada[];
  categorias: Categoria[];
  destaque?: string | undefined;
  modoConferencia: boolean;
  conferidos: ReadonlySet<string>;
  onAlternarConferido: (chave: string) => void;
  onDesmarcar: (chaves: readonly string[]) => void;
  minimizada: boolean;
  onAlternarMinimizada: () => void;
  onEditar: (linha: LinhaGrade) => void;
};

type AcoesLinhaProps = {
  linha: LinhaGrade;
  competencia: string;
  travadas: readonly FaturaTravada[];
  pago: boolean | null;
  marcando: boolean;
  onEditar: () => void;
  onAlternarPago: () => void;
};

function AcoesLinha({ linha, competencia, travadas, pago, marcando, onEditar, onAlternarPago }: AcoesLinhaProps) {
  const [menuAberto, setMenuAberto] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  // A key nova a cada abertura remonta o dialogo: o alcance recomeca com as travadas de agora.
  const [aberturas, setAberturas] = useState(0);
  // Editar e Excluir levam o foco ao painel e ao dialogo: sem isto, o menu o puxa de volta ao gatilho.
  const levaFoco = useRef(false);
  const idGatilho = idBotaoEditar(linha.chaveDaLinha);

  return (
    // opacity-0, e nao hidden: hidden tiraria o botao do foco; o focus-within o revela no Tab.
    <div
      className={`flex items-center justify-end transition-opacity group-hover:opacity-100 focus-within:opacity-100 ${menuAberto ? 'opacity-100' : 'opacity-0'}`}
    >
      {/* modal={false}: o menu modal deixa o body sem clique quando o dialogo abre por cima dele. */}
      <DropdownMenu modal={false} open={menuAberto} onOpenChange={setMenuAberto}>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" id={idGatilho}>
            <Ellipsis aria-hidden="true" />
            <span className="sr-only">Ações de {descricaoDaLinha(linha)}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          aria-labelledby={idGatilho}
          onCloseAutoFocus={(evento) => {
            if (!levaFoco.current) return;
            levaFoco.current = false;
            evento.preventDefault();
          }}
        >
          <DropdownMenuItem
            disabled={marcando}
            onSelect={() => {
              levaFoco.current = true;
              onEditar();
            }}
          >
            <Pencil aria-hidden="true" />
            Editar
          </DropdownMenuItem>
          {pago !== null && (
            <DropdownMenuItem disabled={marcando} onSelect={onAlternarPago}>
              {pago ? <CircleDashed aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}
              {pago ? 'Marcar como a pagar' : 'Marcar como pago'}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              levaFoco.current = true;
              setAberturas((n) => n + 1);
              setExcluindo(true);
            }}
          >
            <Trash2 aria-hidden="true" />
            Excluir
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DialogoExclusao
        key={aberturas}
        linha={linha}
        competencia={competencia}
        travadas={travadas}
        aberto={excluindo}
        onMudarAberto={setExcluindo}
        idDoFocoAoFechar={idGatilho}
      />
    </div>
  );
}

function rotuloParcela(linha: LinhaGrade): string {
  return linha.numeroParcelas > 1 ? `${linha.numero}/${linha.numeroParcelas}` : '';
}

type LinhaProps = {
  linha: LinhaGrade;
  esmaecida: boolean;
  categoriaCor: string | undefined;
  competencia: string;
  travadas: readonly FaturaTravada[];
  destacada: boolean;
  modoConferencia: boolean;
  conferida: boolean;
  onAlternarConferido: () => void;
  onEditar: (linha: LinhaGrade) => void;
};

function LinhaDaSecao({
  linha,
  esmaecida,
  categoriaCor,
  competencia,
  travadas,
  destacada,
  modoConferencia,
  conferida,
  onAlternarConferido,
  onEditar,
}: LinhaProps) {
  const ref = useRef<HTMLTableRowElement>(null);
  const descricao = descricaoDaLinha(linha);
  // Otimista ate a pagina voltar revalidada; na recusa, volta sozinho ao valor gravado.
  const [pago, marcarOtimista] = useOptimistic(linha.pago);
  const [marcando, iniciar] = useTransition();

  function alternarPago() {
    if (pago === null) return;
    const proximo = !pago;
    iniciar(async () => {
      marcarOtimista(proximo);
      try {
        const resultado = await acaoMarcarPago({
          id: linha.lancamentoId,
          versao: linha.versao,
          numero: linha.numero,
          pago: proximo,
        });
        if (!resultado.ok) {
          toast.error(
            resultado.motivo === 'CONFLITO'
              ? 'Alguém mexeu neste lançamento. Recarregue a página.'
              : 'Não foi possível marcar.',
          );
        }
      } catch {
        toast.error('Não foi possível marcar.');
      }
    });
  }

  useEffect(() => {
    if (destacada) ref.current?.scrollIntoView({ block: 'center' });
  }, [destacada]);

  // Acento na primeira celula, e nao no tr: borda e sombra em linha de tabela variam entre navegadores.
  const barraDoDestaque = destacada ? 'shadow-[inset_3px_0_0_var(--color-acento)]' : '';

  return (
    <tr
      ref={ref}
      data-destaque={destacada || undefined}
      data-conferida={conferida || undefined}
      className={`group border-b border-borda-suave last:border-0 hover:bg-realce ${destacada ? 'bg-acento/10' : ''}`}
    >
      {modoConferencia && (
        <td className={`w-8 py-2 pl-3 pr-0 ${barraDoDestaque}`}>
          <input
            type="checkbox"
            checked={conferida}
            onChange={onAlternarConferido}
            aria-label={`Conferido: ${descricao}`}
            className="size-4 cursor-pointer align-middle accent-acento"
          />
        </td>
      )}
      <td
        className={`px-3 py-2 ${modoConferencia ? '' : barraDoDestaque} ${esmaecida || conferida ? 'text-tinta-apagada' : 'text-tinta-fraca'}`}
      >
        {linha.dataCompra.slice(8, 10)}/{linha.dataCompra.slice(5, 7)}
      </td>
      <td className="px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={conferida ? 'text-tinta-apagada line-through' : 'text-tinta'}>{descricao}</span>
          {pago === true && (
            <Badge variant="secondary" className="bg-positivo-fundo text-positivo">
              pago
            </Badge>
          )}
          {pago === false && (
            <Badge variant="outline" className="font-normal text-tinta-fraca">
              a pagar
            </Badge>
          )}
          {linha.ehReembolso && (
            <Badge variant="secondary" className="bg-atencao-fundo text-atencao">
              a receber
            </Badge>
          )}
          {linha.parte && (
            <Badge variant="outline" className="font-normal text-tinta-fraca tabular-nums">
              parte de {formatarBRL(linha.parcelaValorCentavos)}
            </Badge>
          )}
        </div>
      </td>
      <td className="px-3 py-2">
        <div className={`flex items-center gap-1.5 ${conferida ? 'text-tinta-apagada' : 'text-tinta-fraca'}`}>
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full"
            style={{ background: categoriaCor }}
          />
          {linha.categoriaNome}
        </div>
      </td>
      <td className={`px-3 py-2 ${conferida ? 'text-tinta-apagada' : 'text-tinta-fraca'}`}>{rotuloParcela(linha)}</td>
      <td
        className={`px-3 py-2 text-right font-medium tabular-nums ${conferida ? 'text-tinta-apagada line-through' : 'text-tinta'}`}
      >
        {formatarBRL(linha.valorCentavos)}
      </td>
      <td className="px-3 py-2 text-right align-top">
        <AcoesLinha
          linha={linha}
          competencia={competencia}
          travadas={travadas}
          pago={pago}
          marcando={marcando}
          onEditar={() => onEditar(linha)}
          onAlternarPago={alternarPago}
        />
      </td>
    </tr>
  );
}

export function SecaoPessoa({
  titulo,
  cores,
  grupo,
  colSpan,
  competencia,
  travadas,
  categorias,
  destaque,
  modoConferencia,
  conferidos,
  onAlternarConferido,
  onDesmarcar,
  minimizada,
  onAlternarMinimizada,
  onEditar,
}: Props) {
  const refMinimizar = useRef<HTMLButtonElement>(null);
  const vazia = grupo.quantidade === 0;
  const marcadas = modoConferencia
    ? grupo.itens
        .map((item) => chaveDoConferido(item.linha.lancamentoId, item.linha.numero, item.linha.parte))
        .filter((chave) => conferidos.has(chave))
    : [];

  return (
    <tbody className="border-b border-borda last:border-0">
      <tr className="bg-superficie-alta">
        <th scope="rowgroup" colSpan={colSpan} className="p-0 text-left align-middle font-normal">
          {/* O clique de minimizar mora no div, e o Enter no botao sobe ate ele: botao dentro de botao nao vale. */}
          <div
            onClick={onAlternarMinimizada}
            className="flex w-full cursor-pointer items-center gap-3 px-3 py-2 hover:bg-realce"
          >
            <button
              ref={refMinimizar}
              type="button"
              aria-expanded={!minimizada}
              className="flex cursor-pointer items-center gap-3 rounded-campo text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento"
            >
              <ChevronDown
                aria-hidden="true"
                className={`size-4 shrink-0 text-tinta-fraca transition-transform ${minimizada ? '-rotate-90' : ''}`}
              />
              <FaixaCor cores={cores} />
              <span className="text-sm font-semibold text-tinta">{titulo}</span>
              <span className={`text-xs ${vazia ? 'text-tinta-apagada' : 'text-tinta-fraca'}`}>
                {grupo.quantidade} {grupo.quantidade === 1 ? 'lançamento' : 'lançamentos'}
              </span>
            </button>
            {marcadas.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="-my-0.5"
                onClick={(evento) => {
                  evento.stopPropagation();
                  onDesmarcar(marcadas);
                  // O botao some ao desmarcar tudo: sem isto o foco cai no body.
                  refMinimizar.current?.focus();
                }}
                aria-label={`Desmarcar ${marcadas.length} ${marcadas.length === 1 ? 'conferido' : 'conferidos'} de ${titulo}`}
              >
                Desmarcar ({marcadas.length})
              </Button>
            )}
            <span
              className={`ml-auto text-sm font-semibold tabular-nums ${vazia ? 'text-tinta-apagada' : 'text-tinta'}`}
            >
              {formatarBRL(grupo.subtotalCentavos)}
            </span>
          </div>
        </th>
      </tr>
      {!minimizada &&
        grupo.itens.map((item, indice) => {
          const anterior = grupo.itens[indice - 1];
          const esmaecida = anterior !== undefined && anterior.linha.dataCompra === item.linha.dataCompra;
          const categoriaCor = categorias.find((c) => c.id === item.linha.categoriaId)?.cor;
          const chaveConferido = chaveDoConferido(item.linha.lancamentoId, item.linha.numero, item.linha.parte);

          return (
            <LinhaDaSecao
              key={item.linha.chaveDaLinha}
              linha={item.linha}
              esmaecida={esmaecida}
              categoriaCor={categoriaCor}
              competencia={competencia}
              travadas={travadas}
              destacada={item.linha.lancamentoId === destaque}
              modoConferencia={modoConferencia}
              conferida={modoConferencia && conferidos.has(chaveConferido)}
              onAlternarConferido={() => onAlternarConferido(chaveConferido)}
              onEditar={onEditar}
            />
          );
        })}
    </tbody>
  );
}
