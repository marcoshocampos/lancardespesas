import { Suspense } from 'react';
import type { ReactNode } from 'react';
import { BarraLateral } from '@/components/casco/barra-lateral';
import { Identidade } from '@/components/casco/identidade';

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full">
      {/* Sem o Suspense o build falha: a BarraLateral usa useSearchParams(). */}
      <Suspense fallback={<div className="w-56 shrink-0 border-r border-borda max-[1179px]:w-16" />}>
        <BarraLateral>
          <Identidade />
        </BarraLateral>
      </Suspense>

      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
