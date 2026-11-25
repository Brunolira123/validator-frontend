import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { monitorApi } from '../../api/monitor';
import { mensagemErro } from '../../api/erro';
import { ErrorAlert } from '../ErrorAlert';
import { LogContainerPainel } from '../LogContainerPainel';
import { AcaoContainerPainel } from '../AcaoContainerPainel';
import { motivoSemAcao, motivoSemLog } from './regrasContainer';
import type { TipoAcaoContainer } from '../../types/api';

/** Rodando que aparecem na linha aberta; o resto fica na aba Ambiente. */
const RODANDO_VISIVEIS = 3;

type Painel = { tipo: 'log'; container: string } | { tipo: 'acao'; container: string; acao: TipoAcaoContainer } | null;

const botao =
  'inline-flex items-center justify-center min-h-11 md:min-h-8 px-3 rounded-lg text-sm font-semibold border disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500';
const botaoSecundario = `${botao} border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-50 disabled:hover:bg-white`;
const botaoPrimario = `${botao} border-vr-600 bg-vr-600 text-white hover:bg-vr-700 disabled:hover:bg-vr-600`;

interface Props {
  clienteId: number;
  /** Página do cliente na aba Ambiente, com o "Voltar" para esta lista. */
  paraAmbiente: string;
  lista: string;
}

/**
 * Linha aberta da tela Containers: o ambiente completo (o mesmo endpoint da aba Ambiente), com os parados e os
 * primeiros rodando. Log, Iniciar e Reiniciar usam os mesmos painéis e regras da aba Ambiente.
 */
export function DetalheServidor({ clienteId, paraAmbiente, lista }: Props) {
  const [painel, setPainel] = useState<Painel>(null);
  const { data: cliente, isLoading, error } = useQuery({
    queryKey: ['monitor', 'suporte', 'clientes'],
    queryFn: monitorApi.suporteClientes,
    refetchInterval: 60_000,
    select: (l) => l.find((c) => c.id === clienteId),
  });

  if (isLoading) return <p className="text-sm text-neutral-500">Carregando os containers...</p>;
  if (error) return <ErrorAlert>{mensagemErro(error, 'Erro ao carregar os containers')}</ErrorAlert>;
  if (!cliente?.ambiente) return <p className="text-sm text-neutral-500">Ambiente não informado.</p>;

  if (painel) {
    const voltar = () => setPainel(null);
    return painel.tipo === 'log' ? (
      <LogContainerPainel clienteId={cliente.id} clienteNome={cliente.nome} container={painel.container} onVoltar={voltar} />
    ) : (
      <AcaoContainerPainel
        clienteId={cliente.id}
        clienteNome={cliente.nome}
        container={painel.container}
        tipo={painel.acao}
        onVoltar={voltar}
      />
    );
  }

  const { ambiente } = cliente;
  // O erro já aparece na linha: aqui só o caminho para a página do cliente
  if (!ambiente.dockerDisponivel) {
    return (
      <p className="text-sm text-neutral-500">
        Sem a lista de containers enquanto o Docker não responder ·{' '}
        <Link to={paraAmbiente} state={{ lista }} className="underline hover:text-neutral-800">
          abrir página do cliente
        </Link>
      </p>
    );
  }

  const semLog = motivoSemLog(cliente);
  const semAcao = motivoSemAcao(cliente);
  const parados = ambiente.containers.filter((c) => !c.rodando).sort((a, b) => a.nome.localeCompare(b.nome));
  const rodando = ambiente.containers.filter((c) => c.rodando).sort((a, b) => a.nome.localeCompare(b.nome));
  const visiveis = [...parados, ...rodando.slice(0, RODANDO_VISIVEIS)];
  const resto = rodando.length - Math.min(rodando.length, RODANDO_VISIVEIS);

  if (visiveis.length === 0) return <p className="text-sm text-neutral-500">Nenhum container no servidor.</p>;

  return (
    <div className="min-w-0">
      <div
        aria-hidden="true"
        className="hidden md:grid grid-cols-[minmax(0,14rem)_minmax(0,1fr)_7rem_12.5rem] gap-x-4 border-b border-neutral-200 pb-2 text-xs font-medium text-neutral-500"
      >
        <span>Container</span>
        <span>Versão</span>
        <span>Estado</span>
        <span className="text-right">Ações</span>
      </div>
      <ul className="divide-y divide-neutral-100">
        {visiveis.map((c) => (
          <li
            key={c.nome}
            className="grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_7rem_12.5rem] items-center gap-x-4 gap-y-1 py-2"
          >
            <span className={`min-w-0 truncate font-mono text-sm ${c.rodando ? 'text-neutral-800' : 'font-semibold text-red-700'}`} title={c.nome}>
              {c.nome}
            </span>
            <span className={`md:order-3 text-sm ${c.rodando ? 'text-green-700' : 'text-red-600'}`}>
              {c.rodando ? 'rodando' : 'parado'}
            </span>
            <span className="md:order-2 min-w-0 truncate font-mono text-xs text-neutral-600" title={c.versao ?? undefined}>
              {c.versao ?? '—'}
            </span>
            <span className="md:order-4 flex justify-end gap-2">
              <span title={semLog ?? undefined}>
                <button
                  type="button"
                  disabled={!!semLog}
                  onClick={() => setPainel({ tipo: 'log', container: c.nome })}
                  aria-label={`Logs de ${c.nome}`}
                  className={botaoSecundario}
                >
                  Logs
                </button>
              </span>
              <span title={semAcao ?? undefined}>
                <button
                  type="button"
                  disabled={!!semAcao}
                  onClick={() => setPainel({ tipo: 'acao', container: c.nome, acao: c.rodando ? 'RESTART' : 'START' })}
                  aria-label={`${c.rodando ? 'Reiniciar' : 'Iniciar'} ${c.nome}`}
                  className={c.rodando ? botaoSecundario : botaoPrimario}
                >
                  {c.rodando ? 'Reiniciar' : 'Iniciar'}
                </button>
              </span>
            </span>
          </li>
        ))}
      </ul>
      {(semLog || semAcao) && (
        // Celular não tem tooltip: o motivo dos botões apagados fica visível
        <p className="mt-2 text-xs text-neutral-500">{semLog ?? semAcao}</p>
      )}
      <p className="mt-2 text-sm text-neutral-500">
        {resto > 0 && <span className="tabular-nums">+ {resto} rodando · </span>}
        <Link to={paraAmbiente} state={{ lista }} className="underline hover:text-neutral-800">
          abrir página do cliente
        </Link>
      </p>
    </div>
  );
}
