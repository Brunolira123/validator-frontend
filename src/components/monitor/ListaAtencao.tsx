import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { formatarHora, tempoDesde, verificacaoLabel } from '../../labels';
import { desdeFalha, falhouHoje, usaTipo } from './rotina';
import type { ClienteListaResponse, HistoricoVerificacoesCliente } from '../../types/api';

const rotulo = 'text-[11px] font-semibold uppercase tracking-wide text-neutral-500';

function Celula({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className={rotulo}>{titulo}</p>
      <div className="text-sm break-words">{children}</div>
    </div>
  );
}

/** Texto de um tipo na linha: falhou, ok, erro, não rodou hoje ou não se aplica. */
function TextoTipo({
  tipo,
  cliente: c,
  h,
  aguardando,
}: {
  tipo: string;
  cliente: ClienteListaResponse;
  h?: HistoricoVerificacoesCliente;
  aguardando: boolean;
}) {
  const naoSeAplica = <span className="text-neutral-400">— não se aplica</span>;
  if (!c.hoje) {
    if (!usaTipo(tipo, c, h)) return naoSeAplica;
    // Antes das 07:30 a execução de hoje ainda pode chegar: o cliente está aqui por falha ou OFFLINE
    return aguardando ? (
      <span className="text-neutral-400">— aguardando a rotina das 07:00</span>
    ) : (
      <span className="text-neutral-700">— não rodou hoje</span>
    );
  }
  const hora = <span className="text-neutral-600 tabular-nums"> · {formatarHora(c.hoje.execucaoEm)}</span>;
  if (c.hoje.erro) {
    return (
      <span title={c.hoje.erro}>
        <span className="text-red-600">✗ erro ao ler o banco</span>
        {hora}
      </span>
    );
  }
  const v = c.hoje.verificacoes.find((x) => x.tipo === tipo);
  if (!v) return naoSeAplica;
  const lojas = `${v.lojas} ${v.lojas === 1 ? 'loja' : 'lojas'}`;
  return (
    <span>
      {v.falhas > 0 ? (
        <span className="text-red-600">
          ✗ falhou em {v.falhas} de {lojas}
        </span>
      ) : (
        <span className="text-green-700">✓ {lojas}</span>
      )}
      {hora}
    </span>
  );
}

function Desde({ cliente: c, h }: { cliente: ClienteListaResponse; h?: HistoricoVerificacoesCliente }) {
  if (!falhouHoje(c)) {
    return (
      <Celula titulo="Último contato">
        <span className={c.situacao === 'OFFLINE' ? 'text-red-600' : 'text-neutral-900'}>
          {c.ultimoContato ? tempoDesde(c.ultimoContato) : 'nunca'}
        </span>
      </Celula>
    );
  }
  const d = desdeFalha(c, h);
  return (
    <Celula titulo="Desde">
      {!d ? (
        <span className="text-neutral-400">—</span>
      ) : d.maior >= 2 ? (
        <span className="text-red-600" title={d.dica}>
          {d.maior} dias seguidos
        </span>
      ) : (
        <span className="text-neutral-900" title={d.dica}>
          hoje
        </span>
      )}
    </Celula>
  );
}

interface Props {
  clientes: ClienteListaResponse[];
  tipos: string[];
  historico: Map<number, HistoricoVerificacoesCliente>;
  lista: string;
  aguardando: boolean;
}

/** Clientes com falha, sem contato ou sem execução hoje. Celular: um bloco por cliente; lg+: uma linha. */
export function ListaAtencao({ clientes, tipos, historico, lista, aguardando }: Props) {
  const colunas = { '--tipos': `repeat(${tipos.length}, minmax(0, 1fr))` } as CSSProperties;
  return (
    <ul className="space-y-2">
      {clientes.map((c) => {
        const h = historico.get(c.id);
        const falha = falhouHoje(c);
        const acao = falha ? (c.hoje?.erro ? 'Ver erro' : 'Ver lojas') : 'Ver cliente';
        const lojas = c.hoje?.totalLojas ?? c.ultimaExecucao?.totalLojas ?? c.totalLojas;
        return (
          <li
            key={c.id}
            style={colunas}
            className={`grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-l-4 bg-white px-4 py-3 shadow-card lg:items-center lg:[grid-template-columns:minmax(0,14rem)_var(--tipos)_8.5rem_auto] ${
              falha ? 'border-red-200 border-l-red-500' : 'border-neutral-200 border-l-neutral-400'
            }`}
          >
            <div className="col-span-2 lg:col-span-1 min-w-0">
              <p className="font-semibold text-neutral-900 break-words">{c.nome}</p>
              <p className="text-xs text-neutral-500 tabular-nums">
                {/* Execução com erro no banco chega com 0 lojas: aí só o BD */}
                {lojas > 0 && `${lojas} ${lojas === 1 ? 'loja' : 'lojas'} · `}BD {c.versaoBanco ?? '—'}
              </p>
            </div>
            {tipos.map((t) => (
              <div key={t} className="col-span-2 sm:col-span-1">
                <Celula titulo={verificacaoLabel(t)}>
                  <TextoTipo tipo={t} cliente={c} h={h} aguardando={aguardando} />
                </Celula>
              </div>
            ))}
            <Desde cliente={c} h={h} />
            <Link
              to={`/suporte/clientes/${c.id}?aba=verificacoes`}
              state={{ lista }}
              className="justify-self-end inline-flex items-center justify-center min-h-11 md:min-h-9 px-4 rounded-lg border border-neutral-300 bg-white text-sm font-semibold text-neutral-800 whitespace-nowrap hover:border-neutral-400 hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
            >
              {acao}
              <span className="sr-only"> de {c.nome}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
