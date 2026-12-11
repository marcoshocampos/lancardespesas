import { ListaLixeira } from '@/components/lixeira/lista-lixeira';
import { carregarLixeira } from '@/server/repositorios/lixeira';

export default async function LixeiraPage() {
  const itens = await carregarLixeira();

  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="mb-1 text-xl font-semibold">Lixeira</h1>
      <p className="mb-4 text-sm text-tinta-fraca">
        O que foi excluído, mais recente primeiro. Restaurar devolve o lançamento com as parcelas
        que ele tinha, nos mesmos meses.
      </p>

      <ListaLixeira itens={itens} />
    </div>
  );
}
