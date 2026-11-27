import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Monitor, Search } from 'lucide-react';
import { Card } from '../../components/Card';
import { FichaEquipamento } from '../../components/ti/FichaEquipamento';
import { BarraUso, Bolinha, Carregando, ErroTi, FaixaGlpiFora, UltimaColeta } from '../../components/ti/Partes';
import { corUso, normalizar, ordemStatus, rotuloStatus, statusEmOrdem, useEquipamentosTi } from '../../components/ti/comum';
import type { EquipamentoTi, StatusEquipamento } from '../../types/ti';

const colunas =
  'lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_5rem_minmax(0,1fr)_minmax(0,1.1fr)_6.5rem_5.5rem_9.5rem]';

const tomChip: Record<StatusEquipamento, string> = {
  PROBLEMA: 'border-red-200 bg-red-50 text-red-700',
  SEM_COLETA: 'border-neutral-300 bg-neutral-100 text-neutral-700',
  ATENCAO: 'border-amber-200 bg-amber-50 text-amber-800',
  OK: 'border-green-200 bg-green-50 text-green-800',
};

/** TI Interna → Equipamentos: a tabela de todos os PCs. */
export default function TiEquipamentos() {
  const [params, setParams] = useSearchParams();
  const { data, isLoading, error } = useEquipamentosTi();
  const [aberto, setAberto] = useState<EquipamentoTi | null>(null);
  const busca = params.get('q') ?? '';
  const status = params.get('status') as StatusEquipamento | null;

  const mudar = (chave: string, valor: string | null) =>
    setParams(
      (p) => {
        const novo = new URLSearchParams(p);
        if (valor) novo.set(chave, valor);
        else novo.delete(chave);
        return novo;
      },
      { replace: true },
    );

  const todos = data?.itens ?? [];
  const termo = normalizar(busca.trim());
  const linhas = todos
    .filter((e) => !status || e.status === status)
    .filter(
      (e) =>
        !termo ||
        [e.nome, e.usuario, e.modelo, e.fabricante, e.serie, e.patrimonio, e.sistema, e.local].some((v) =>
          normalizar(v).includes(termo),
        ),
    )
    .sort((a, b) => ordemStatus[a.status] - ordemStatus[b.status] || a.nome.localeCompare(b.nome, 'pt-BR'));

  return (
    <div className="min-w-0">
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-neutral-900">Equipamentos</h1>
        <p className="mt-1 text-sm text-neutral-500">Computadores da empresa, do inventário do GLPI</p>
      </div>

      {data && <FaixaGlpiFora fonteDisponivel={data.fonteDisponivel} atualizadoEm={data.atualizadoEm} />}

      {data && todos.length > 0 && (
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative lg:w-80">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
            <input
              type="search"
              value={busca}
              onChange={(ev) => mudar('q', ev.target.value || null)}
              placeholder="Nome, usuário, modelo, série..."
              aria-label="Buscar equipamento"
              className="w-full min-h-11 md:min-h-9 rounded-lg border border-neutral-300 bg-white pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-vr-500"
            />
          </div>
          <div role="group" aria-label="Filtrar por status" className="flex flex-wrap gap-2">
            {statusEmOrdem.map((s) => {
              const n = todos.filter((e) => e.status === s).length;
              const ativo = status === s;
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => mudar('status', ativo ? null : s)}
                  className={`inline-flex min-h-11 md:min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 focus-visible:ring-offset-1 ${
                    ativo ? 'border-neutral-800 bg-neutral-800 text-white' : `${tomChip[s]} hover:brightness-95`
                  } ${n === 0 && !ativo ? 'opacity-60' : ''}`}
                >
                  <Bolinha status={s} className="h-2 w-2" />
                  <span className="font-bold tabular-nums">{n}</span> {rotuloStatus[s].toLowerCase()}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isLoading && <Carregando />}
      {error && <ErroTi erro={error} fallback="Erro ao carregar os equipamentos" />}

      {data && linhas.length === 0 && (
        <Card>
          <div className="py-8 text-center">
            <Monitor size={32} className="mx-auto text-neutral-300" aria-hidden="true" />
            <p className="mt-3 text-neutral-500">
              {todos.length === 0 ? 'Nenhum computador no GLPI ainda.' : 'Nenhum equipamento com esse filtro.'}
            </p>
          </div>
        </Card>
      )}

      {linhas.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-card">
          <div
            aria-hidden="true"
            className={`hidden lg:grid ${colunas} gap-3 border-b border-neutral-200 bg-neutral-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-neutral-500`}
          >
            <span>Nome</span>
            <span>Usuário</span>
            <span>Tipo</span>
            <span>Modelo</span>
            <span>Sistema</span>
            <span>Disco</span>
            <span>Coleta</span>
            <span>Status</span>
          </div>
          <ul className="divide-y divide-neutral-100">
            {linhas.map((e) => (
              <li key={e.id}>
                <Linha e={e} onAbrir={() => setAberto(e)} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <FichaEquipamento equipamento={aberto} onClose={() => setAberto(null)} />
    </div>
  );
}

function Linha({ e, onAbrir }: { e: EquipamentoTi; onAbrir: () => void }) {
  // Na tabela só o modelo; o fabricante vai no tooltip
  const modelo = [e.fabricante, e.modelo].filter(Boolean).join(' ');
  return (
    <button
      type="button"
      onClick={onAbrir}
      className={`grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 px-4 py-3 text-left text-sm hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-vr-500 lg:items-center ${colunas}`}
    >
      <span title={e.nome} className="min-w-0 truncate font-semibold text-neutral-900">{e.nome}</span>
      {/* No celular o status vai à direita do nome; na tabela, na última coluna */}
      <span className="lg:order-last">
        <StatusTexto status={e.status} />
      </span>
      <span className="col-span-2 min-w-0 truncate text-neutral-700 lg:col-span-1">
        {e.usuario ?? <span className="text-neutral-400">sem usuário</span>}
        {e.usuario && e.usuarioOrigem === 'LOGADO' && <span className="text-neutral-400"> (logado)</span>}
      </span>
      <span className="hidden truncate text-neutral-600 lg:block">{e.tipo ?? '—'}</span>
      <span title={modelo || undefined} className="col-span-2 min-w-0 truncate text-neutral-600 lg:col-span-1">
        {e.modelo ?? e.fabricante ?? '—'}
      </span>
      <span title={e.sistema ?? undefined} className="col-span-2 min-w-0 truncate text-neutral-600 lg:col-span-1">
        {e.sistema ?? '—'}
      </span>
      <span className="col-span-2 flex items-center gap-2 lg:col-span-1">
        {e.discoUsoPct != null ? (
          <>
            <BarraUso pct={e.discoUsoPct} className="w-full max-w-40 flex-1" />
            <span className={`w-9 shrink-0 text-right text-xs font-semibold tabular-nums ${corUso(e.discoUsoPct).texto}`}>
              {e.discoUsoPct}%
            </span>
          </>
        ) : (
          <span className="text-neutral-400">—</span>
        )}
      </span>
      <span className="col-span-2 text-xs text-neutral-500 lg:col-span-1 lg:text-sm">
        <span className="lg:hidden">coleta </span>
        <UltimaColeta quando={e.ultimaColeta} />
      </span>
    </button>
  );
}

function StatusTexto({ status }: { status: StatusEquipamento }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-neutral-700">
      <Bolinha status={status} />
      {rotuloStatus[status]}
    </span>
  );
}
