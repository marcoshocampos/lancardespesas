'use client';

import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ID_BOTAO_NOVO_LANCAMENTO } from './painel-lancamento';

export const ID_BOTAO_FLUTUANTE = 'botao-flutuante-novo-lancamento';

export function BotaoFlutuanteNovo({ onClick }: { onClick: () => void }) {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const alvo = document.getElementById(ID_BOTAO_NOVO_LANCAMENTO);
    if (!alvo) return;

    const observador = new IntersectionObserver(
      ([entrada]) => setVisivel(entrada ? !entrada.isIntersecting : false),
      { threshold: 1 },
    );
    observador.observe(alvo);
    return () => observador.disconnect();
  }, []);

  if (!visivel) return null;

  return (
    <Button
      id={ID_BOTAO_FLUTUANTE}
      type="button"
      size="icon"
      onClick={onClick}
      aria-label="Novo lançamento"
      // fixed ancora na janela; o z-30 fica abaixo do overlay do painel.
      className="fixed right-6 bottom-6 z-30 size-12 rounded-full shadow-lg motion-safe:animate-in motion-safe:fade-in"
    >
      <Plus aria-hidden="true" className="size-5" />
    </Button>
  );
}
