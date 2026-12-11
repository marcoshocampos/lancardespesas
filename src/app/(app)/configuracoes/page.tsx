import { ListaCategorias } from '@/components/configuracoes/lista-categorias';
import { ListaContas } from '@/components/configuracoes/lista-contas';
import { ListaMembros } from '@/components/configuracoes/lista-membros';
import { ListaTerceiros } from '@/components/configuracoes/lista-terceiros';
import { prisma } from '@/server/db';

// Sem isto o build prerenderiza a rota e le o banco de producao.
export const dynamic = 'force-dynamic';

export default async function Configuracoes() {
  const [categorias, contas, membros, terceiros] = await Promise.all([
    prisma.categoria.findMany({ orderBy: { nome: 'asc' } }),
    prisma.conta.findMany({ orderBy: { ordem: 'asc' } }),
    prisma.membro.findMany({ orderBy: { criadoEm: 'asc' } }),
    prisma.terceiro.findMany({
      orderBy: { nome: 'asc' },
      select: { id: true, nome: true, arquivado: true },
    }),
  ]);

  // Ordena em JS: a collation do banco poe "fulana" depois de "Ze".
  const terceirosOrdenados = [...terceiros].sort((a, b) =>
    a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }),
  );

  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="text-xl font-semibold">Configurações</h1>
      <p className="mt-1 text-sm text-tinta-fraca">
        O cadastro que as telas de lançamento e de resumo usam.
      </p>

      <div className="mt-6 space-y-4">
        <ListaCategorias categorias={categorias} />
        <ListaTerceiros terceiros={terceirosOrdenados} />
        <ListaContas contas={contas} />
        <ListaMembros membros={membros} />
      </div>
    </div>
  );
}
