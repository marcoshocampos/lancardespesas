'use client';

import { useSyncExternalStore } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { COOKIE_TEMA, ehTemaForcado, type TemaForcado } from './tema-compartilhado';

type Tema = 'sistema' | TemaForcado;

const CICLO: Tema[] = ['sistema', 'claro', 'escuro'];

const ROTULO: Record<Tema, string> = {
  sistema: 'Tema: seguindo o sistema',
  claro: 'Tema: claro',
  escuro: 'Tema: escuro',
};

const ICONE: Record<Tema, typeof Sun> = {
  sistema: Monitor,
  claro: Sun,
  escuro: Moon,
};

const assinantes = new Set<() => void>();

function assinar(aoMudar: () => void): () => void {
  assinantes.add(aoMudar);
  return () => {
    assinantes.delete(aoMudar);
  };
}

function lerCookie(): Tema {
  const achado = document.cookie
    .split('; ')
    .find((parte) => parte.startsWith(`${COOKIE_TEMA}=`))
    ?.slice(COOKIE_TEMA.length + 1);
  return ehTemaForcado(achado) ? achado : 'sistema';
}

function snapshotDoServidor(): Tema {
  return 'sistema';
}

function escolher(tema: Tema): void {
  const raiz = document.documentElement;

  if (tema === 'sistema') {
    document.cookie = `${COOKIE_TEMA}=; path=/; max-age=0; SameSite=Lax`;
    raiz.removeAttribute('data-tema');
  } else {
    document.cookie = `${COOKIE_TEMA}=${tema}; path=/; max-age=31536000; SameSite=Lax`;
    raiz.setAttribute('data-tema', tema);
  }

  for (const aoMudar of assinantes) aoMudar();
}

export function BotaoTema() {
  const tema = useSyncExternalStore(assinar, lerCookie, snapshotDoServidor);
  const Icone = ICONE[tema];

  return (
    <button
      type="button"
      onClick={() => escolher(CICLO[(CICLO.indexOf(tema) + 1) % CICLO.length] ?? 'sistema')}
      title={ROTULO[tema]}
      className="flex size-8 shrink-0 items-center justify-center rounded-campo text-tinta-fraca hover:bg-superficie-alta hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento"
    >
      <Icone aria-hidden="true" className="size-4" />
      <span className="sr-only">{ROTULO[tema]}. Trocar.</span>
    </button>
  );
}
