'use client';

import { useEffect, useRef } from 'react';
import { ChevronDown, Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Grupo } from '@/domain/agrupamento';
import { formatarBRL } from '@/domain/money';
import type { FaturaTravada } from '@/domain/trava';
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
  onEditar: () => void;
};

function AcoesLinha({ linha, competencia, travadas, onEditar }: AcoesLinhaProps) {
  return (
    // opacity-0, e nao hidden: hidden tiraria os botoes do foco; o focus-within os revela no Tab.
    <div className="flex items-center justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        id={idBotaoEditar(linha.chaveDaLinha)}
        onClick={onEditar}
      >
        <Pencil aria-hidden="true" />
        <span className="sr-only">Editar</span>
      </Button>
      <DialogoExclusao linha={linha} competencia={competencia} travadas={travadas} />
    </div>
  );
}

function FaixaCor({ cores }: { cores: readonly string[] }) {
  return (
    <span aria-hidden="true" className="flex h-5 w-1.5 shrink-0 overflow-hidden rounded-full">
      {cores.map((cor, indice) => (
        <span key={indice} className="flex-1" style={{ backgroundColor: cor }} />
      ))}
    </span>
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
  conferida,
  onAlternarConferido,
  onEditar,
}: LinhaProps) {
  const ref = useRef<HTMLTableRowElement>(null);
  const descricao = descricaoDaLinha(linha);

  useEffect(() => {
    if (destacada) ref.current?.scrollIntoView({ block: 'center' });
  }, [destacada]);

  return (
    <tr
      ref={ref}
      data-destaque={destacada || undefined}
      data-conferida={conferida || undefined}
      className={`group border-b border-borda-suave last:border-0 hover:bg-realce ${destacada ? 'bg-acento/10' : ''}`}
    >
      {/* Acento na primeira celula, e nao no tr: borda e sombra em linha de tabela variam entre navegadores. */}
      <td className={`w-8 py-2 pl-3 pr-0 ${destacada ? 'shadow-[inset_3px_0_0_var(--color-acento)]' : ''}`}>
        <input
          type="checkbox"
          checked={conferida}
          onChange={onAlternarConferido}
          aria-label={`Conferido: ${descricao}`}
          className="size-4 cursor-pointer align-middle accent-acento"
        />
      </td>
      <td className={`px-3 py-2 ${esmaecida || conferida ? 'text-tinta-apagada' : 'text-tinta-fraca'}`}>
        {linha.dataCompra.slice(8, 10)}/{linha.dataCompra.slice(5, 7)}
      </td>
      <td className="px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={conferida ? 'text-tinta-apagada line-through' : 'text-tinta'}>{descricao}</span>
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
        <AcoesLinha linha={linha} competencia={competencia} travadas={travadas} onEditar={() => onEditar(linha)} />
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
  conferidos,
  onAlternarConferido,
  onDesmarcar,
  minimizada,
  onAlternarMinimizada,
  onEditar,
}: Props) {
  const vazia = grupo.quantidade === 0;
  const marcadas = grupo.itens
    .map((item) => chaveDoConferido(item.linha.lancamentoId, item.linha.numero, item.linha.parte))
    .filter((chave) => conferidos.has(chave));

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
              conferida={conferidos.has(chaveConferido)}
              onAlternarConferido={() => onAlternarConferido(chaveConferido)}
              onEditar={onEditar}
            />
          );
        })}
    </tbody>
  );
}
