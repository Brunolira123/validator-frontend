import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { tempoDesde } from '../../labels';
import { situacaoAtualizacao, updaterSemContato } from '../../versaoAgente';
import { DetalheServidor } from './DetalheServidor';
import { agenteDesatualizado, classeBolinha, corServidor, dockerIndisponivel, rotuloCor, semContato } from './servidores';
import type { ClienteListaResponse } from '../../types/api';

/** Mesmas colunas no cabeçalho e nas linhas (lg+). */
const colunas = 'lg:grid-cols-[1.5rem_minmax(0,13rem)_minmax(0,1fr)_minmax(0,11rem)_minmax(0,9rem)_6rem]';

function Selo({ tom, children, title }: { tom: string; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap ${tom}`}>
      {children}
    </span>
  );
}

function Containers({ cliente: c }: { cliente: ClienteListaResponse }) {
  const a = c.ambiente;
  if (!a) return <span className="text-sm text-neutral-500">Ambiente não informado</span>;
  if (semContato(c)) {
    return (
      <span className="text-sm text-neutral-500">
        último ambiente {tempoDesde(a.coletadoEm)}
        {a.dockerDisponivel && <span className="tabular-nums"> · {a.rodando}/{a.total} rodando</span>}
      </span>
    );
  }
  if (!a.dockerDisponivel) return <span className="text-sm text-red-600 break-words">{a.erro ?? 'Docker indisponível'}</span>;
  const lista = [...(a.containers ?? [])].sort(
    (x, y) => Number(x.estado === 'RODANDO') - Number(y.estado === 'RODANDO') || x.nome.localeCompare(y.nome),
  );
  if (lista.length === 0) return <span className="text-sm text-neutral-500">Nenhum container</span>;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Containers">
      {lista.map((k) => {
        const parado = k.estado === 'PARADO';
        return (
          <li
            key={k.nome}
            className={`max-w-full truncate rounded-md border px-2 py-0.5 font-mono text-xs ${
              parado ? 'border-red-200 bg-red-50 font-semibold text-red-700' : 'border-green-200 bg-green-50 text-green-800'
            }`}
          >
            {parado && <span aria-hidden="true">● </span>}
            {k.nome}
            {parado && <span className="sr-only"> (parado)</span>}
          </li>
        );
      })}
    </ul>
  );
}

function Agente({ cliente: c, referencia }: { cliente: ClienteListaResponse; referencia: string | null | undefined }) {
  const falha = situacaoAtualizacao(c) === 'FALHA';
  const u = c.ultimaAtualizacao;
  return (
    <div className="min-w-0 space-y-0.5">
      <p className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-sm text-neutral-900">{c.versaoAgente ?? '—'}</span>
        {agenteDesatualizado(c, referencia) && (
          <Selo tom="bg-amber-100 text-amber-800" title={`Abaixo da ${referencia}`}>
            desatualizado
          </Selo>
        )}
        {c.piloto && <Selo tom="bg-orange-100 text-orange-700">piloto</Selo>}
      </p>
      {c.versaoAlvoAgente && (
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
          <span className="tabular-nums">alvo {c.versaoAlvoAgente}</span>
          {falha && (
            <Selo tom="bg-red-100 text-red-700" title={u?.detalhe ?? undefined}>
              {u?.status === 'ROLLBACK' ? 'rollback' : 'falhou'}
            </Selo>
          )}
        </p>
      )}
    </div>
  );
}

function Updater({ cliente: c }: { cliente: ClienteListaResponse }) {
  if (!c.updater) return <span className="text-sm text-amber-700">sem updater</span>;
  const calado = updaterSemContato(c.updater);
  return (
    <span className={`text-sm ${calado ? 'text-red-600' : 'text-neutral-600'}`}>
      <span className="tabular-nums">{c.updater.versao ?? '—'}</span> · {tempoDesde(c.updater.ultimoContato)}
    </span>
  );
}

/** Rótulo só no celular, onde a linha vira bloco. */
const NoCelular = ({ children }: { children: ReactNode }) => (
  <span className="lg:hidden block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{children}</span>
);

function subtitulo(c: ClienteListaResponse) {
  if (semContato(c)) return c.ultimoContato ? 'sem contato' : 'agente nunca se conectou';
  if (!c.ambiente) return 'sem ambiente';
  if (dockerIndisponivel(c)) return 'Docker indisponível';
  return `${c.ambiente.rodando}/${c.ambiente.total} rodando`;
}

interface Props {
  clientes: ClienteListaResponse[];
  referencia: string | null | undefined;
  lista: string;
}

/** Console dos servidores: uma linha por cliente (bloco no celular), uma aberta por vez. */
export function TabelaServidores({ clientes, referencia, lista }: Props) {
  const [aberto, setAberto] = useState<number | null>(null);

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-card">
      <div
        aria-hidden="true"
        className={`hidden lg:grid ${colunas} gap-x-4 border-b border-neutral-200 bg-neutral-50 px-5 py-2.5 text-sm text-neutral-500`}
      >
        <span />
        <span>Servidor</span>
        <span>Containers</span>
        <span>Agente</span>
        <span>Updater</span>
        <span>Contato</span>
      </div>
      <ul className="divide-y divide-neutral-200">
        {clientes.map((c) => {
          const cor = corServidor(c, referencia);
          const expandido = aberto === c.id;
          const paraAmbiente = `/suporte/clientes/${c.id}?aba=ambiente`;
          const idDetalhe = `servidor-${c.id}`;
          return (
            <li key={c.id} className={expandido ? 'bg-neutral-50/60' : ''}>
              <div
                className={`grid grid-cols-[1.5rem_minmax(0,1fr)] ${colunas} items-start gap-x-4 gap-y-3 px-4 py-3 lg:px-5 ${
                  cor === 'vermelho' && expandido ? 'bg-red-50/60' : ''
                }`}
              >
                <span className="pt-1.5" title={rotuloCor[cor]}>
                  <span className={`block h-3 w-3 rounded-full ${classeBolinha[cor]}`} aria-hidden="true" />
                  <span className="sr-only">{rotuloCor[cor]}</span>
                </span>
                <div className="min-w-0 flex items-start gap-1">
                  <button
                    type="button"
                    onClick={() => setAberto(expandido ? null : c.id)}
                    aria-expanded={expandido}
                    aria-controls={idDetalhe}
                    aria-label={`${expandido ? 'Fechar' : 'Abrir'} containers de ${c.nome}`}
                    className="-ml-2 -mt-1.5 lg:-mt-0.5 shrink-0 inline-flex h-11 w-9 lg:h-7 lg:w-6 items-center justify-center rounded text-neutral-600 hover:bg-neutral-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
                  >
                    {expandido ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                  </button>
                  <div className="min-w-0">
                    <Link
                      to={paraAmbiente}
                      state={{ lista }}
                      className="font-semibold text-neutral-900 break-words hover:text-vr-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 rounded"
                    >
                      {c.nome}
                    </Link>
                    <p className={`text-sm tabular-nums ${dockerIndisponivel(c) && !semContato(c) ? 'text-red-600' : 'text-neutral-500'}`}>
                      {subtitulo(c)}
                    </p>
                  </div>
                </div>
                <div className="col-start-2 lg:col-start-auto min-w-0">
                  <Containers cliente={c} />
                </div>
                <div className="col-start-2 lg:col-start-auto grid grid-cols-2 sm:grid-cols-3 gap-3 lg:contents">
                  <div className="min-w-0">
                    <NoCelular>Agente</NoCelular>
                    <Agente cliente={c} referencia={referencia} />
                  </div>
                  <div className="min-w-0">
                    <NoCelular>Updater</NoCelular>
                    <Updater cliente={c} />
                  </div>
                  <div className="min-w-0">
                    <NoCelular>Contato</NoCelular>
                    <span className={`text-sm ${semContato(c) ? 'text-red-600' : 'text-neutral-600'}`}>
                      {c.ultimoContato ? tempoDesde(c.ultimoContato) : 'nunca'}
                    </span>
                  </div>
                </div>
              </div>
              {expandido && (
                <div id={idDetalhe} className="border-t border-neutral-200 px-4 py-3 lg:pl-[4.5rem] lg:pr-5">
                  <DetalheServidor clienteId={c.id} paraAmbiente={paraAmbiente} lista={lista} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
