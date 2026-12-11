import { LogOut } from 'lucide-react';
import { auth, signOut } from '@/server/auth';

export async function Identidade() {
  const sessao = await auth();
  const nome = sessao?.user?.name?.trim() || sessao?.user?.email?.trim() || 'Conta';
  const inicial = nome.charAt(0).toUpperCase();

  return (
    <div className="flex items-center gap-2 p-3 max-[1179px]:flex-col max-[1179px]:px-2" title={nome}>
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-superficie-alta text-sm font-medium text-tinta"
        aria-hidden="true"
      >
        {inicial}
      </span>

      <span className="sr-only min-w-0 flex-1 min-[1180px]:not-sr-only">
        <span className="block truncate text-sm text-tinta">{nome}</span>
      </span>

      <form
        className="shrink-0"
        action={async () => {
          'use server';
          await signOut({ redirectTo: '/entrar' });
        }}
      >
        <button
          type="submit"
          className="flex size-8 shrink-0 items-center justify-center rounded-campo text-tinta-fraca transition-colors hover:bg-realce hover:text-tinta"
        >
          <LogOut className="size-4" aria-hidden="true" />
          <span className="sr-only">Sair</span>
        </button>
      </form>
    </div>
  );
}
