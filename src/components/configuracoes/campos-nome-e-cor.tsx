import type { ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { MAXIMO_DO_NOME_DO_TERCEIRO } from '@/domain/terceiro';

const MAXIMO_DO_NOME = 40;

const PADRAO_ALEM_DE_ESPACO = '.*\\S.*';

const AVISO_DO_PADRAO = 'Use ao menos um caractere que não seja espaço.';

type PropsDoNome = Omit<
  ComponentProps<typeof Input>,
  'name' | 'type' | 'required' | 'maxLength' | 'pattern' | 'title'
>;

// Componente, e nao constante: pattern, maxLength e type=color vem juntos ou nao vem.
export function CampoNome(props: PropsDoNome) {
  return (
    <Input
      {...props}
      name="nome"
      required
      maxLength={MAXIMO_DO_NOME}
      pattern={PADRAO_ALEM_DE_ESPACO}
      title={AVISO_DO_PADRAO}
    />
  );
}

export function CampoNomeDoTerceiro(props: PropsDoNome) {
  return (
    <Input
      {...props}
      name="nome"
      required
      maxLength={MAXIMO_DO_NOME_DO_TERCEIRO}
      pattern={PADRAO_ALEM_DE_ESPACO}
      title={AVISO_DO_PADRAO}
    />
  );
}

type PropsDaCor = Omit<ComponentProps<typeof Input>, 'name' | 'type' | 'className'>;

export function CampoCor(props: PropsDaCor) {
  return <Input {...props} name="cor" type="color" className="size-8 shrink-0 cursor-pointer p-1" />;
}
