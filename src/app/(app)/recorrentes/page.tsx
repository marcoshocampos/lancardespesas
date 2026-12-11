import { ListaRecorrentes } from '@/components/recorrentes/lista-recorrentes';
import { competenciaAtual } from '@/app/competencia-atual';
import { prisma } from '@/server/db';
import { carregarRecorrentes } from '@/server/repositorios/recorrente';

// Sem isto o build prerenderiza a rota e le o banco de producao.
export const dynamic = 'force-dynamic';

export default async function Recorrentes() {
  const [recorrentes, contas, categorias, membros] = await Promise.all([
    carregarRecorrentes(),
    prisma.conta.findMany({ where: { ativa: true }, orderBy: { ordem: 'asc' } }),
    prisma.categoria.findMany({ where: { arquivada: false }, orderBy: { nome: 'asc' } }),
    prisma.membro.findMany({ where: { ativo: true }, orderBy: { criadoEm: 'asc' } }),
  ]);

  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="text-xl font-semibold">Recorrentes</h1>
      <p className="mt-1 text-sm text-tinta-fraca">
        O que se repete todo mês: assinatura, seguro, mensalidade. Cadastrar aqui não lança nada
        sozinho — a cada mês, o Despesas mostra o que falta e vocês lançam com um clique.
      </p>

      <div className="mt-6">
        <ListaRecorrentes
          recorrentes={recorrentes}
          contas={contas}
          categorias={categorias}
          membros={membros}
          competenciaPadrao={competenciaAtual()}
        />
      </div>
    </div>
  );
}
