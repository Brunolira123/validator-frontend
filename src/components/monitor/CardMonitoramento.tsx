import { CircleCheck, CircleX, Clock, Minus } from 'lucide-react';
import { SituacaoMonitorBadge } from '../SituacaoMonitorBadge';
import { CardClienteLink } from './CardClienteLink';
import { AJUDA_CONSISTENCIA } from './textos';
import { formatarDiaMesHora, formatarHora, tempoDesde, verificacaoLabel } from '../../labels';
import type { ClienteListaResponse } from '../../types/api';

function Verificacoes({ cliente: c }: { cliente: ClienteListaResponse }) {
  const e = c.ultimaExecucao;
  if (!e) return <p className="text-sm text-neutral-500">O agente ainda não enviou resultado</p>;

  // hoje vem preenchido quando a última execução é de hoje (no fuso do servidor)
  const deHoje = !!c.hoje;
  const quando = deHoje ? formatarHora(e.execucaoEm) : formatarDiaMesHora(e.execucaoEm);

  return (
    <>
      {!deHoje && (
        <p className="mb-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-sm text-amber-800">
          <Clock size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0">Ainda não rodou hoje · última em {formatarDiaMesHora(e.execucaoEm)}</span>
        </p>
      )}
      {e.erro ? (
        <p className="flex items-start gap-1.5 text-sm text-red-600">
          <CircleX size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">
            <span className="font-medium">Não consultou o banco</span> · {quando}
          </span>
        </p>
      ) : e.verificacoes.length === 0 ? (
        <p className="text-sm text-neutral-500">Nenhuma loja verificada · {quando}</p>
      ) : (
        <ul className="space-y-1.5" aria-label="Verificações da última execução">
          {/* Agente 2.4.3+: nenhuma loja com consistência nos últimos 6 meses = o tipo não vem. Não é falha */}
          {!e.verificacoes.some((v) => v.tipo === 'CONSISTENCIA') && (
            <li className="flex items-start gap-2 text-sm text-neutral-500" title={AJUDA_CONSISTENCIA}>
              <Minus size={16} className="mt-0.5 shrink-0 text-neutral-300" aria-hidden="true" />
              <span className="min-w-0 flex-1">{verificacaoLabel('CONSISTENCIA')} — não se aplica</span>
            </li>
          )}
          {e.verificacoes.map((v) => (
            <li key={v.tipo} className="flex items-start gap-2 text-sm">
              {v.falhas > 0 ? (
                <CircleX size={16} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
              ) : (
                <CircleCheck size={16} className="mt-0.5 shrink-0 text-green-600" aria-hidden="true" />
              )}
              <span className="min-w-0 flex-1">
                <span className="text-neutral-900">{verificacaoLabel(v.tipo)}</span>{' '}
                {v.falhas > 0 ? (
                  <span className="font-medium text-red-600 tabular-nums">
                    falhou em {v.falhas} de {v.lojas} {v.lojas === 1 ? 'loja' : 'lojas'}
                  </span>
                ) : (
                  <span className="text-green-700">ok</span>
                )}
              </span>
              <span className="shrink-0 text-xs text-neutral-500 tabular-nums">{quando}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Suporte → Monitoramento: as lojas fecharam e estão consistentes? Nada de container ou agente. */
export function CardMonitoramento({ cliente: c, lista }: { cliente: ClienteListaResponse; lista: string }) {
  return (
    <CardClienteLink
      cliente={c}
      para={`/suporte/clientes/${c.id}?aba=verificacoes`}
      lista={lista}
      selo={<SituacaoMonitorBadge situacao={c.situacao} />}
    >
      <div className="mt-3">
        <Verificacoes cliente={c} />
      </div>
      <p className="mt-3 pt-3 border-t border-neutral-100 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-neutral-500">
        <span>
          Versão do BD <span className="font-medium text-neutral-700 tabular-nums">{c.versaoBanco ?? '—'}</span>
        </span>
        <span>{c.ultimoContato ? `Último contato ${tempoDesde(c.ultimoContato)}` : 'Agente nunca se conectou'}</span>
      </p>
    </CardClienteLink>
  );
}
