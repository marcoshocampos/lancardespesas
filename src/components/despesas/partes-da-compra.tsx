'use client';

import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CampoValor } from '@/components/ui/campo-valor';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MAXIMO_DE_PARTES } from '@/domain/partes';
import { MAXIMO_DO_NOME_DO_TERCEIRO, situacaoDoNome } from '@/domain/terceiro';
import {
  AVISO_DO_TERCEIRO,
  DESTINO_CONJUNTO,
  DESTINO_TERCEIRO,
  centavosDoTexto,
  type LinhaDaParte,
} from './partes-do-painel';

type Props = {
  linhas: readonly LinhaDaParte[];
  membros: readonly { id: string; nome: string }[];
  terceiros: readonly { nome: string; arquivado: boolean }[];
  resumo: string;
  problema: string | null;
  desabilitado: boolean;
  onMudar: (linhas: LinhaDaParte[]) => void;
  onAcrescentar: () => void;
};

export function PartesDaCompra({
  linhas,
  membros,
  terceiros,
  resumo,
  problema,
  desabilitado,
  onMudar,
  onAcrescentar,
}: Props) {
  function mudar(chave: string, mudanca: Partial<LinhaDaParte>) {
    onMudar(linhas.map((linha) => (linha.chave === chave ? { ...linha, ...mudanca } : linha)));
  }

  return (
    <fieldset className="space-y-3" disabled={desabilitado}>
      <legend className="text-sm font-medium text-tinta">Partes</legend>
      <ul className="space-y-3">
        {linhas.map((linha, indice) => {
          const n = indice + 1;
          const aviso =
            linha.destino === DESTINO_TERCEIRO
              ? (AVISO_DO_TERCEIRO[situacaoDoNome(linha.terceiroNome, terceiros)] ?? null)
              : null;
          return (
            <li key={linha.chave} className="space-y-1.5">
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Label htmlFor={`parte-destino-${linha.chave}`} className="text-xs font-normal text-tinta-fraca">
                    Parte {n}
                  </Label>
                  <Select
                    value={linha.destino}
                    onValueChange={(destino) => mudar(linha.chave, { destino })}
                    disabled={desabilitado}
                  >
                    <SelectTrigger id={`parte-destino-${linha.chave}`} className="w-full">
                      <SelectValue placeholder="Para quem" />
                    </SelectTrigger>
                    <SelectContent>
                      {membros.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.nome}
                        </SelectItem>
                      ))}
                      <SelectItem value={DESTINO_CONJUNTO}>Conjunto</SelectItem>
                      <SelectItem value={DESTINO_TERCEIRO}>Terceiro</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="w-32 space-y-1.5">
                  <Label htmlFor={`parte-valor-${linha.chave}`} className="sr-only">
                    Valor da parte {n}
                  </Label>
                  <CampoValor
                    id={`parte-valor-${linha.chave}`}
                    name={`parte-valor-${linha.chave}`}
                    permitirNegativo={false}
                    valorInicial={centavosDoTexto(linha.valorTexto)}
                    disabled={desabilitado}
                    onMudar={(valorTexto) => mudar(linha.chave, { valorTexto })}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={desabilitado}
                  onClick={() => onMudar(linhas.filter((l) => l.chave !== linha.chave))}
                >
                  <X aria-hidden="true" />
                  <span className="sr-only">Remover a parte {n}</span>
                </Button>
              </div>
              {linha.destino === DESTINO_TERCEIRO && (
                <div className="space-y-1">
                  <Label htmlFor={`parte-terceiro-${linha.chave}`} className="sr-only">
                    Quem vai devolver a parte {n}
                  </Label>
                  <Input
                    id={`parte-terceiro-${linha.chave}`}
                    list="terceiros-sugeridos"
                    autoComplete="off"
                    maxLength={MAXIMO_DO_NOME_DO_TERCEIRO}
                    placeholder="Quem vai devolver"
                    value={linha.terceiroNome}
                    disabled={desabilitado}
                    onChange={(evento) => mudar(linha.chave, { terceiroNome: evento.target.value })}
                    aria-describedby={aviso ? `parte-aviso-${linha.chave}` : undefined}
                  />
                  {aviso && (
                    <p id={`parte-aviso-${linha.chave}`} className="text-xs text-tinta-fraca">
                      {aviso}
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {linhas.length < MAXIMO_DE_PARTES && (
        <Button type="button" variant="outline" size="sm" onClick={onAcrescentar} disabled={desabilitado}>
          <Plus aria-hidden="true" />
          Parte
        </Button>
      )}
      <p className="text-xs text-tinta-fraca tabular-nums" aria-live="polite">
        {resumo}
      </p>
      {problema && <p className="text-xs text-atencao">{problema}</p>}
    </fieldset>
  );
}
