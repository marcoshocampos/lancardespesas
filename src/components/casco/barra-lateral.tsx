'use client';

import Link from 'next/link';
import { BotaoTema } from './tema';
import { usePathname, useSearchParams } from 'next/navigation';
import { BarChart3, ClipboardList, Receipt, Repeat, Settings, Trash2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type Destino = {
  rotulo: string;
  /** null marca destino desabilitado — sem rota para navegar ainda. */
  rota: string | null;
  Icone: LucideIcon;
};

/**
 * Destinos da barra, nesta ordem exata. **Nenhum segue desabilitado** — todas
 * as paginas existem. A regra que valia ate aqui continua valendo para quem
 * acrescentar destino novo: ele so entra na navegacao depois que a pagina
 * existir (`docs/arquitetura.md`).
 *
 * Recorrentes e Configuracoes nao tem filtro de competencia, e ainda assim
 * recebem o `?competencia=` que o link monta logo abaixo — as paginas ignoram o
 * parametro (ver o comentario em `configuracoes/page.tsx`). E de proposito: e
 * desta mesma query string que a barra le a competencia para o proximo
 * destino, e derruba-la aqui faria a volta para Despesas cair no mes corrente
 * em vez do mes que a pessoa estava olhando.
 *
 * Recorrentes vem logo depois de Despesas, e nao junto de Configuracoes: e da
 * faixa de pendentes do Despesas que a pessoa vem cadastrar uma.
 */
const DESTINOS: Destino[] = [
  { rotulo: 'Despesas', rota: '/despesas', Icone: Receipt },
  { rotulo: 'Recorrentes', rota: '/recorrentes', Icone: Repeat },
  { rotulo: 'Resumo', rota: '/resumo', Icone: ClipboardList },
  { rotulo: 'Gráficos', rota: '/graficos', Icone: BarChart3 },
  { rotulo: 'Configurações', rota: '/configuracoes', Icone: Settings },
  { rotulo: 'Lixeira', rota: '/lixeira', Icone: Trash2 },
];

/** O destino atual sai do comeco do caminho, nao de igualdade exata — cobre eventuais sub-rotas. */
function ehDestinoAtual(pathname: string, rota: string): boolean {
  return pathname === rota || pathname.startsWith(`${rota}/`);
}

const CLASSE_ITEM =
  'flex items-center gap-3 rounded-campo px-3 py-2 text-sm max-[1179px]:justify-center max-[1179px]:px-2';

/** sr-only abaixo de 1180px (barra so com icones), visivel a partir dali. */
const CLASSE_ROTULO = 'sr-only min-[1180px]:not-sr-only';

/**
 * A barra lateral fixa do casco: identidade do sistema no topo, destinos no
 * meio, e `children` — a `Identidade` de quem esta logado — no rodape,
 * empurrado ate o fim por `mt-auto`.
 *
 * Componente de cliente por causa de `usePathname()` e `useSearchParams()`:
 * precisa saber em que tela esta, para destacar o destino atual, e qual
 * competencia preservar ao trocar de tela. O layout do App Router nao
 * recebe `searchParams`, entao nenhuma das duas informacoes chegaria por
 * prop vinda de cima.
 *
 * `Identidade` e componente de servidor (le a sessao com `auth()`) e chega
 * aqui como `children` — e o unico jeito de um componente de servidor viver
 * dentro de um de cliente sem virar prop serializada.
 */
export function BarraLateral({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const competencia = searchParams.get('competencia');

  return (
    // `sticky top-0 h-dvh`: a barra acompanha a rolagem e fica sempre na altura
    // da tela, com o tema e o sair a vista. Sem isso ela crescia junto com a
    // pagina, e o rodape so aparecia rolando ate o fim de um mes comprido.
    // `self-start` impede o flex do layout de esticar a barra ate a altura do
    // conteudo, o que anularia o sticky.
    <aside className="sticky top-0 flex h-dvh w-56 shrink-0 flex-col self-start border-r border-borda bg-superficie max-[1179px]:w-16">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-borda px-4 max-[1179px]:justify-center max-[1179px]:px-2">
        <span
          className="flex size-7 shrink-0 items-center justify-center rounded-campo bg-acento text-sm font-semibold text-superficie"
          aria-hidden="true"
        >
          D
        </span>
        <span className={`${CLASSE_ROTULO} text-sm font-semibold text-tinta`}>Despesas</span>
      </div>

      {/* `min-h-0 overflow-y-auto`: numa janela baixa quem rola sao os
          destinos, e o rodape com o tema e o sair continua a vista. */}
      <nav aria-label="Navegação principal" className="min-h-0 overflow-y-auto p-3">
        <ul className="flex flex-col gap-1">
          {DESTINOS.map((destino) => {
            const ativo = destino.rota ? ehDestinoAtual(pathname, destino.rota) : false;

            return (
              <li key={destino.rotulo}>
                {destino.rota ? (
                  <Link
                    href={competencia ? `${destino.rota}?competencia=${competencia}` : destino.rota}
                    aria-current={ativo ? 'page' : undefined}
                    className={`${CLASSE_ITEM} ${
                      ativo
                        ? 'bg-realce font-medium text-tinta'
                        : 'text-tinta-fraca hover:bg-realce hover:text-tinta'
                    }`}
                  >
                    <destino.Icone className="size-4 shrink-0" aria-hidden="true" />
                    <span className={CLASSE_ROTULO}>{destino.rotulo}</span>
                  </Link>
                ) : (
                  <span aria-disabled="true" className={`${CLASSE_ITEM} text-tinta-apagada`}>
                    <destino.Icone className="size-4 shrink-0" aria-hidden="true" />
                    <span className={CLASSE_ROTULO}>{destino.rotulo}</span>
                    <span className={`${CLASSE_ROTULO} ml-auto shrink-0 text-xs`}>em breve</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      {/* O botao de tema fica ACIMA da identidade, numa faixa propria: ele e
          controle, e a identidade e informacao mais o sair. Juntar os dois na
          mesma linha punha "trocar tema" ao lado de "encerrar sessao". */}
      <div className="mt-auto shrink-0 border-t border-borda">
        <div className="flex justify-end px-3 pt-2 max-[1179px]:justify-center max-[1179px]:px-2">
          <BotaoTema />
        </div>
        {children}
      </div>
    </aside>
  );
}
