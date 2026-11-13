import type { ReactNode } from 'react';
import { AlertTriangle, Bot, Container, RefreshCw } from 'lucide-react';
import { BadgeAtualizacao } from '../BadgeAtualizacao';
import { CardClienteLink } from './CardClienteLink';
import { tempoDesde } from '../../labels';
import { updaterSemContato } from '../../versaoAgente';
import type { ClienteListaResponse } from '../../types/api';

function Linha({ icone, children }: { icone: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-sm text-neutral-600">
      <span className="mt-0.5 shrink-0 text-neutral-400">{icone}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function Containers({ cliente }: { cliente: ClienteListaResponse }) {
  const a = cliente.ambiente;
  if (!a) return <span className="text-neutral-500">Ambiente não informado</span>;
  if (!a.dockerDisponivel) {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-amber-700">
        <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
        Docker indisponível
      </span>
    );
  }
  const alem = a.parados - a.nomesParados.length;
  return (
    <>
      <span>
        <span className="font-medium text-neutral-900 tabular-nums">
          {a.rodando}/{a.total}
        </span>{' '}
        rodando
      </span>
      {a.parados > 0 && (
        <p className="mt-0.5 font-medium text-red-600 break-words">
          <span className="sr-only">Parados: </span>
          {a.nomesParados.join(', ')}
          {alem > 0 && <span className="tabular-nums"> +{alem}</span>}
        </p>
      )}
    </>
  );
}

/** Suporte → Containers: o servidor do cliente está de pé? Nada de consistência ou encerramento. */
export function CardContainers({ cliente: c, lista }: { cliente: ClienteListaResponse; lista: string }) {
  const updaterCalado = updaterSemContato(c.updater);
  return (
    <CardClienteLink
      cliente={c}
      para={`/suporte/clientes/${c.id}?aba=ambiente`}
      lista={lista}
      selo={
        c.piloto && (
          <span className="inline-flex shrink-0 items-center text-xs font-medium px-2 py-0.5 rounded-full bg-violet-100 text-violet-800">
            Piloto
          </span>
        )
      }
    >
      <div className="mt-3 space-y-2">
        <Linha icone={<Container size={16} aria-hidden="true" />}>
          <Containers cliente={c} />
        </Linha>
        <Linha icone={<Bot size={16} aria-hidden="true" />}>
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Agente <span className="font-medium text-neutral-900 tabular-nums">{c.versaoAgente ?? '—'}</span>
            </span>
            <BadgeAtualizacao cliente={c} />
          </span>
        </Linha>
        <Linha icone={<RefreshCw size={16} aria-hidden="true" />}>
          {c.updater ? (
            <span>
              Updater{' '}
              {c.updater.versao && <span className="font-medium text-neutral-900 tabular-nums">{c.updater.versao}</span>}
              <span className={updaterCalado ? 'font-medium text-red-600' : ''}>
                {' '}
                · {updaterCalado ? 'sem contato ' : ''}
                {tempoDesde(c.updater.ultimoContato)}
              </span>
            </span>
          ) : (
            <span className="text-neutral-500">Updater não instalado</span>
          )}
        </Linha>
      </div>
      <p className="mt-3 pt-3 border-t border-neutral-100 text-xs text-neutral-500">
        {c.ultimoContato ? `Último contato do agente ${tempoDesde(c.ultimoContato)}` : 'Agente nunca se conectou'}
      </p>
    </CardClienteLink>
  );
}
