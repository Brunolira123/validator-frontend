import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card } from '../Card';
import { verificacaoLabel } from '../../labels';
import { AJUDA_CONSISTENCIA } from './textos';
import { falhasNaSemana, rotuloDia, statusLabel, usaTipo } from './rotina';
import type { ClienteListaResponse, HistoricoVerificacoesCliente, StatusVerificacaoDia } from '../../types/api';

const LIMITE = 10;

const corStatus: Record<Exclude<StatusVerificacaoDia, 'NAO_SE_APLICA'>, string> = {
  OK: 'bg-green-500',
  FALHA: 'bg-red-500',
  ERRO: 'bg-amber-500',
  NAO_RODOU: 'bg-neutral-200',
};

function Quadrado({ status }: { status: Exclude<StatusVerificacaoDia, 'NAO_SE_APLICA'> }) {
  return <span aria-hidden="true" className={`block h-4 w-4 rounded-[4px] ${corStatus[status]}`} />;
}

const Traco = () => (
  <span aria-hidden="true" className="block w-4 text-center text-xs leading-4 text-neutral-300">
    —
  </span>
);

const letra = (tipo: string) => verificacaoLabel(tipo).charAt(0).toUpperCase();

interface Props {
  linhas: { cliente: ClienteListaResponse; h: HistoricoVerificacoesCliente }[];
  tipos: string[];
  lista: string;
}

/** Um cliente por linha, um dia por coluna, um quadradinho por tipo. Ordem: mais falhas na semana primeiro. */
export function MatrizSemana({ linhas, tipos, lista }: Props) {
  const navigate = useNavigate();
  const [todos, setTodos] = useState(false);
  const ordenadas = [...linhas].sort(
    (a, b) => falhasNaSemana(b.h) - falhasNaSemana(a.h) || a.cliente.nome.localeCompare(b.cliente.nome),
  );
  const visiveis = todos ? ordenadas : ordenadas.slice(0, LIMITE);
  const dias = linhas[0]?.h.dias.map((d) => d.data) ?? [];
  const abrir = (id: number) => navigate(`/suporte/clientes/${id}?aba=verificacoes`, { state: { lista } });

  return (
    <Card className="min-w-0 !p-0">
      {/* Só a tabela rola na horizontal, nunca a página */}
      <div className="overflow-x-auto px-4 sm:px-5 pt-3">
        <table className="w-full min-w-[38rem] text-sm">
          <thead>
            <tr className="border-b border-neutral-100 text-neutral-500">
              <th scope="col" className="sticky left-0 z-10 bg-white py-2 pr-3 text-left font-normal">
                Cliente
              </th>
              {dias.map((d, i) => (
                <th key={d} scope="col" className="px-1 py-2 text-center font-normal whitespace-nowrap">
                  {rotuloDia(d, i === dias.length - 1)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visiveis.map(({ cliente: c, h }) => {
              const usados = new Set(tipos.filter((t) => usaTipo(t, c, h)));
              return (
                <tr
                  key={c.id}
                  onClick={() => abrir(c.id)}
                  className="group cursor-pointer border-b border-neutral-100 last:border-0 hover:bg-neutral-50"
                >
                  <th scope="row" className="sticky left-0 z-10 bg-white group-hover:bg-neutral-50 py-2.5 pr-3 text-left font-medium text-neutral-900">
                    <Link
                      to={`/suporte/clientes/${c.id}?aba=verificacoes`}
                      state={{ lista }}
                      onClick={(e) => e.stopPropagation()}
                      className="block max-w-[11rem] sm:max-w-[16rem] truncate rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
                      title={c.nome}
                    >
                      {c.nome}
                    </Link>
                  </th>
                  {h.dias.map((d, i) => {
                    const dica = tipos.map((t) => {
                      const v = d.verificacoes.find((x) => x.tipo === t);
                      if (!usados.has(t)) return `${verificacaoLabel(t)} não usada por este cliente`;
                      if (!v) return `${verificacaoLabel(t)}: não rodou`;
                      const falhou = v.status === 'FALHA' ? ` · falhou em ${v.falhas} de ${v.lojas}` : '';
                      return `${verificacaoLabel(t)}: ${statusLabel[v.status]}${falhou}`;
                    });
                    return (
                      <td key={d.data} className="px-1 py-2.5">
                        <span
                          className="relative mx-auto flex w-max gap-1"
                          title={`${rotuloDia(d.data, i === h.dias.length - 1)}\n${dica.join('\n')}`}
                        >
                          {tipos.map((t) => {
                            const s = d.verificacoes.find((x) => x.tipo === t)?.status ?? 'NAO_RODOU';
                            return !usados.has(t) || s === 'NAO_SE_APLICA' ? <Traco key={t} /> : <Quadrado key={t} status={s} />;
                          })}
                          <span className="sr-only">{dica.join('; ')}</span>
                        </span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-neutral-100 px-4 sm:px-5 py-2.5 text-sm">
        {ordenadas.length > LIMITE ? (
          <button
            type="button"
            onClick={() => setTodos((t) => !t)}
            className="font-semibold text-vr-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 rounded"
          >
            {todos ? 'mostrar só os 10 primeiros' : `mostrar todos (${ordenadas.length})`}
          </button>
        ) : null}
        <span className="text-neutral-400">ordenados por falhas na semana</span>
      </div>

      <div className="border-t border-neutral-100 px-4 sm:px-5 py-3 text-xs text-neutral-600 space-y-1.5">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span>
            Cada dia:{' '}
            {tipos.map((t, i) => (
              <span key={t}>
                {i > 0 && ' · '}
                <strong className="font-semibold text-neutral-800">{letra(t)}</strong> {verificacaoLabel(t).toLowerCase()}
              </span>
            ))}
          </span>
          <span className="inline-flex items-center gap-1.5"><Quadrado status="OK" /> OK</span>
          <span className="inline-flex items-center gap-1.5"><Quadrado status="FALHA" /> falha</span>
          <span className="inline-flex items-center gap-1.5"><Quadrado status="ERRO" /> erro ao ler o banco</span>
          <span className="inline-flex items-center gap-1.5"><Quadrado status="NAO_RODOU" /> não rodou</span>
          <span className="inline-flex items-center gap-1.5"><Traco /> não se aplica</span>
        </p>
        <p className="text-neutral-500">{AJUDA_CONSISTENCIA}.</p>
      </div>
    </Card>
  );
}
