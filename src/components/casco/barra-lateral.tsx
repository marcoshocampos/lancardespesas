'use client';

import Link from 'next/link';
import { BotaoTema } from './tema';
import { usePathname, useSearchParams } from 'next/navigation';
import { BarChart3, ClipboardList, Receipt, Repeat, Settings, Trash2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type Destino = {
  rotulo: string;
  rota: string | null;
  Icone: LucideIcon;
};

const DESTINOS: Destino[] = [
  { rotulo: 'Despesas', rota: '/despesas', Icone: Receipt },
  { rotulo: 'Recorrentes', rota: '/recorrentes', Icone: Repeat },
  { rotulo: 'Resumo', rota: '/resumo', Icone: ClipboardList },
  { rotulo: 'Gráficos', rota: '/graficos', Icone: BarChart3 },
  { rotulo: 'Configurações', rota: '/configuracoes', Icone: Settings },
  { rotulo: 'Lixeira', rota: '/lixeira', Icone: Trash2 },
];

function ehDestinoAtual(pathname: string, rota: string): boolean {
  return pathname === rota || pathname.startsWith(`${rota}/`);
}

const CLASSE_ITEM =
  'flex items-center gap-3 rounded-campo px-3 py-2 text-sm max-[1179px]:justify-center max-[1179px]:px-2';

const CLASSE_ROTULO = 'sr-only min-[1180px]:not-sr-only';

export function BarraLateral({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const competencia = searchParams.get('competencia');

  return (
    // self-start impede o flex do layout de esticar a barra, o que anularia o sticky.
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

      {/* min-h-0 overflow-y-auto: numa janela baixa rolam os destinos, e o rodape fica a vista. */}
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

      <div className="mt-auto shrink-0 border-t border-borda">
        <div className="flex justify-end px-3 pt-2 max-[1179px]:justify-center max-[1179px]:px-2">
          <BotaoTema />
        </div>
        {children}
      </div>
    </aside>
  );
}
