import Form from 'next/form';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Props = {
  competencia: string;
  conta: string | undefined;
  termo: string;
};

export function BarraBusca({ competencia, conta, termo }: Props) {
  const limpar = conta
    ? `/despesas?competencia=${competencia}&conta=${conta}`
    : `/despesas?competencia=${competencia}`;

  return (
    <Form action="/despesas" role="search" className="mt-4 flex items-center gap-2">
      <input type="hidden" name="competencia" value={competencia} />
      {conta && <input type="hidden" name="conta" value={conta} />}

      <label htmlFor="busca-termo" className="sr-only">
        Buscar lançamentos em todos os meses
      </label>
      <div className="relative flex-1">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-tinta-fraca"
        />
        {/* key={termo}: sem ela, clicar num resultado deixa o termo antigo escrito na barra. */}
        <Input
          key={termo}
          id="busca-termo"
          name="q"
          type="search"
          defaultValue={termo}
          autoComplete="off"
          placeholder="Buscar em todos os meses: descrição, terceiro ou valor (89,90)"
          className="pl-8"
        />
      </div>
      <Button type="submit" variant="outline">
        Buscar
      </Button>
      {termo && (
        <Link
          href={limpar}
          className="text-sm whitespace-nowrap text-acento underline-offset-4 hover:underline"
        >
          Limpar busca
        </Link>
      )}
    </Form>
  );
}
