import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Monitor, Search } from 'lucide-react';
import { Card } from '../../components/Card';
import { FichaEquipamento } from '../../components/ti/FichaEquipamento';
import { BarraUso, Bolinha, Carregando, ErroTi, FaixaGlpiFora, UltimaColeta } from '../../components/ti/Partes';
import {
  corUso,
  IDADE_TROCA,
  normalizar,
  ordemStatus,
  origemIdadeTexto,
  pessoaDe,
  rotuloStatus,
  statusEmOrdem,
  useEquipamentosTi,
  useMudarParams,
  useSalasTi,
} from '../../components/ti/comum';
import type { EquipamentoTi, StatusEquipamento } from '../../types/ti';

// Nome | Responsável | Sala | Modelo (sistema embaixo) | Patrimônio | Idade | Disco | Coleta | Status
const colunas =
  'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_6rem_minmax(0,1.2fr)_5.5rem_4rem_5.5rem_4.5rem_6rem]';

const SEM_SALA = 'sem';

/** Rótulo curto para caber na coluna. */
const statusCurto: Record<StatusEquipamento, string> = {
  PROBLEMA: 'Problema',
  SEM_COLETA: 'Sem coleta',
  ATENCAO: 'Atenção',
  OK: 'OK',
};

const tomChip: Record<StatusEquipamento, string> = {
  PROBLEMA: 'border-red-200 bg-red-50 text-red-700',
  SEM_COLETA: 'border-neutral-300 bg-neutral-100 text-neutral-700',
  ATENCAO: 'border-amber-200 bg-amber-50 text-amber-800',
  OK: 'border-green-200 bg-green-50 text-green-800',
};

/** TI Interna → Equipamentos: a tabela de todos os PCs. */
export default function TiEquipamentos() {
  const [params] = useSearchParams();
  const mudarParams = useMudarParams();
  const { data, isLoading, error } = useEquipamentosTi();
  const salas = useSalasTi();
  const [abertoId, setAbertoId] = useState<number | null>(null);
  const busca = params.get('q') ?? '';
  const status = params.get('status') as StatusEquipamento | null;
  const sala = params.get('sala');

  // Parte da URL atual (useMudarParams): dois filtros mudados em seguida não se apagam
  const mudar = (chave: string, valor: string | null) => mudarParams({ [chave]: valor });

  const todos = data?.itens ?? [];
  const aberto = todos.find((e) => e.id === abertoId) ?? null;
  const termo = normalizar(busca.trim());
  const linhas = todos
    .filter((e) => !status || e.status === status)
    .filter((e) => !sala || (sala === SEM_SALA ? !e.sala : String(e.sala?.id) === sala))
    .filter(
      (e) =>
        !termo ||
        [e.nome, e.responsavel?.nome, e.usuarioLogado, e.modelo, e.fabricante, e.serie, e.patrimonio, e.sistema, e.sala?.nome].some(
          (v) => normalizar(v).includes(termo),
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
        <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative sm:w-72 xl:w-56">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
              <input
                type="search"
                value={busca}
                onChange={(ev) => mudar('q', ev.target.value || null)}
                placeholder="Nome, responsável, modelo, série..."
                aria-label="Buscar equipamento"
                className="w-full min-h-11 rounded-lg border border-neutral-300 bg-white pl-9 pr-3 text-sm md:min-h-9 focus:outline-none focus:ring-2 focus:ring-vr-500"
              />
            </div>
            <select
              value={sala ?? ''}
              onChange={(ev) => mudar('sala', ev.target.value || null)}
              aria-label="Filtrar por sala"
              className="min-h-11 rounded-lg border border-neutral-300 bg-white px-3 text-sm md:min-h-9 focus:outline-none focus:ring-2 focus:ring-vr-500 sm:w-48 xl:w-44"
            >
              <option value="">Todas as salas</option>
              {(salas.data ?? [])
                .slice()
                .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              <option value={SEM_SALA}>Sem sala</option>
            </select>
          </div>
          {/* Em notebook (1280+) busca, sala e status cabem numa linha só */}
          <div role="group" aria-label="Filtrar por status" className="flex flex-wrap gap-2 xl:flex-nowrap">
            {statusEmOrdem.map((s) => {
              const n = todos.filter((e) => e.status === s).length;
              const ativo = status === s;
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => mudar('status', ativo ? null : s)}
                  className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm transition-colors md:min-h-9 xl:px-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 focus-visible:ring-offset-1 ${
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
            className={`hidden gap-3 border-b border-neutral-200 bg-neutral-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-neutral-500 lg:grid ${colunas}`}
          >
            <span>Nome</span>
            <span>Responsável</span>
            <span>Sala</span>
            <span>Modelo</span>
            <span>Patrimônio</span>
            <span>Idade</span>
            <span>Disco</span>
            <span>Coleta</span>
            <span>Status</span>
          </div>
          <ul className="divide-y divide-neutral-100">
            {linhas.map((e) => (
              <li key={e.id}>
                <Linha e={e} onAbrir={() => setAbertoId(e.id)} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <FichaEquipamento equipamento={aberto} onClose={() => setAbertoId(null)} />
    </div>
  );
}

function Linha({ e, onAbrir }: { e: EquipamentoTi; onAbrir: () => void }) {
  const modelo = [e.fabricante, e.modelo].filter(Boolean).join(' ');
  const pessoa = pessoaDe(e);
  const velho = e.idadeAnos != null && e.idadeAnos >= IDADE_TROCA;
  return (
    <button
      type="button"
      onClick={onAbrir}
      className={`grid w-full grid-cols-2 gap-x-3 gap-y-1 px-4 py-3 text-left text-sm hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-vr-500 lg:items-center ${colunas}`}
    >
      <span className="min-w-0" title={e.nome}>
        <span className="block truncate font-semibold text-neutral-900">{e.nome}</span>
        {e.tipo && <span className="hidden truncate text-xs text-neutral-500 lg:block">{e.tipo}</span>}
      </span>
      {/* No celular o status vai à direita do nome; na tabela, na última coluna */}
      <span className="justify-self-end lg:order-last lg:justify-self-auto">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-neutral-700" title={rotuloStatus[e.status]}>
          <Bolinha status={e.status} />
          {statusCurto[e.status]}
        </span>
      </span>
      <span className="col-span-2 min-w-0 truncate lg:col-span-1">
        {pessoa ? (
          pessoa.logado ? (
            <span className="text-neutral-400" title="Sem responsável cadastrado: último usuário logado">
              {pessoa.nome} (logado)
            </span>
          ) : (
            <span className="text-neutral-800">{pessoa.nome}</span>
          )
        ) : (
          <span className="text-neutral-400">sem responsável</span>
        )}
      </span>
      <span className="min-w-0 truncate text-neutral-600">
        {e.sala ? (
          <span className="inline-flex max-w-full items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: e.sala.cor ?? '#64748B' }} />
            <span className="truncate">{e.sala.nome}</span>
          </span>
        ) : (
          <span className="text-neutral-400">sem sala</span>
        )}
      </span>
      <span className="min-w-0 text-right lg:text-left" title={[modelo, e.sistema].filter(Boolean).join(' · ') || undefined}>
        <span className="block truncate text-neutral-700">{e.modelo ?? e.fabricante ?? '—'}</span>
        <span className="block truncate text-xs text-neutral-500">{e.sistema ?? ''}</span>
      </span>
      <span className="min-w-0 truncate">
        <span className="text-xs text-neutral-500 lg:hidden">patrimônio </span>
        {e.patrimonio ? (
          <span className="font-mono text-xs text-neutral-700">{e.patrimonio}</span>
        ) : (
          <span className="text-xs font-semibold text-amber-700">sem</span>
        )}
      </span>
      <span
        className={`text-right text-xs tabular-nums lg:text-left ${velho ? 'font-semibold text-amber-800' : 'text-neutral-600'}`}
        title={e.idadeOrigem ? origemIdadeTexto[e.idadeOrigem] : undefined}
      >
        <span className="font-normal text-neutral-500 lg:hidden">idade </span>
        {e.idadeAnos != null ? `${e.idadeAnos} ${e.idadeAnos === 1 ? 'ano' : 'anos'}` : '—'}
      </span>
      <span className="col-span-2 flex items-center gap-2 lg:col-span-1">
        {e.discoUsoPct != null ? (
          <>
            <BarraUso pct={e.discoUsoPct} className="w-full max-w-40 flex-1" />
            <span className={`w-8 shrink-0 text-right text-xs font-semibold tabular-nums ${corUso(e.discoUsoPct).texto}`}>{e.discoUsoPct}%</span>
          </>
        ) : (
          <span className="text-neutral-400">—</span>
        )}
      </span>
      <span className="text-xs text-neutral-500">
        <span className="lg:hidden">coleta </span>
        <UltimaColeta quando={e.ultimaColeta} />
      </span>
    </button>
  );
}
