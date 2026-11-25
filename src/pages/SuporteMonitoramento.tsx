import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, CircleCheck } from 'lucide-react';
import { monitorApi } from '../api/monitor';
import { mensagemErro } from '../api/erro';
import { Card } from '../components/Card';
import { ErrorAlert } from '../components/ErrorAlert';
import { FiltrosClientes } from '../components/monitor/FiltrosClientes';
import { FaixaHoje } from '../components/monitor/FaixaHoje';
import { ListaAtencao } from '../components/monitor/ListaAtencao';
import { MatrizSemana } from '../components/monitor/MatrizSemana';
import { falhouHoje, precisaAtencao, tiposDaRotina } from '../components/monitor/rotina';
import { camposMonitoramento } from '../components/monitor/filtrosUrl';
import { useListaClientes } from '../components/monitor/useListaClientes';
import { useAntesDaRotina } from '../components/monitor/useAntesDaRotina';
import type { ClienteListaResponse } from '../types/api';

/** Falha primeiro, depois sem contato / sem execução; por nome dentro de cada grupo. */
const comparar = (a: ClienteListaResponse, b: ClienteListaResponse) =>
  Number(falhouHoje(b)) - Number(falhouHoje(a)) || a.nome.localeCompare(b.nome);

const titulo = 'text-xs font-semibold uppercase tracking-wider text-neutral-500';

/** Suporte → Monitoramento: a rotina do dia (consistência e encerramento das lojas). */
export default function SuporteMonitoramento() {
  const { filtrando, lista, ativos, voltar } = useListaClientes(camposMonitoramento);
  const { data: clientes, isLoading, isPlaceholderData, error } = lista;
  const aguardando = useAntesDaRotina();

  const historico = useQuery({
    queryKey: ['monitor', 'historico-verificacoes', 7],
    queryFn: () => monitorApi.historicoVerificacoes(7),
    refetchInterval: 60_000,
  });
  const porCliente = useMemo(() => new Map(historico.data?.map((h) => [h.clienteId, h]) ?? []), [historico.data]);

  // Só ativos: o backend do histórico não traz os desativados
  const visiveis = useMemo(() => clientes?.filter((c) => c.ativo) ?? [], [clientes]);
  const tipos = useMemo(() => tiposDaRotina(visiveis, historico.data), [visiveis, historico.data]);
  const atencao = visiveis.filter((c) => precisaAtencao(c, aguardando)).sort(comparar);
  const linhasMatriz = visiveis.flatMap((c) => {
    const h = porCliente.get(c.id);
    return h ? [{ cliente: c, h }] : [];
  });

  return (
    <div className="min-w-0">
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-neutral-900">Monitoramento</h1>
        <p className="text-sm text-neutral-500 mt-1">
          Rotina diária de consistência e encerramento das lojas · atualiza a cada 60 s
        </p>
      </div>

      <FaixaHoje clientes={ativos.data} aguardando={aguardando} />

      <FiltrosClientes campos={camposMonitoramento} />

      {isLoading && <p className="text-neutral-500">Carregando...</p>}
      {error && <ErrorAlert>{mensagemErro(error, 'Erro ao carregar os clientes')}</ErrorAlert>}

      {clientes && visiveis.length === 0 && (
        <Card>
          <div className="text-center py-8">
            <Activity size={32} className="mx-auto text-neutral-300" aria-hidden="true" />
            <p className="text-neutral-500 mt-3">
              {filtrando ? 'Nenhum cliente encontrado com esses filtros.' : 'Nenhum cliente monitorado ainda.'}
            </p>
          </div>
        </Card>
      )}

      {visiveis.length > 0 && (
        <div aria-busy={isPlaceholderData} className={`transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}>
          <section aria-labelledby="titulo-atencao" className="mb-8">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 id="titulo-atencao" className={titulo}>
                Precisa de atenção ({atencao.length})
              </h2>
              <p className="text-xs text-neutral-500">os OK ficam só na matriz abaixo</p>
            </div>
            {atencao.length === 0 ? (
              <Card>
                <p className="flex items-center justify-center gap-2 py-3 text-sm text-neutral-600">
                  <CircleCheck size={18} className="text-green-600" aria-hidden="true" />
                  {aguardando
                    ? 'Nenhum cliente com falha ou sem contato. A rotina das 07:00 ainda está chegando.'
                    : `Todos ${filtrando ? 'os clientes do filtro' : 'os clientes'} rodaram hoje sem falha.`}
                </p>
              </Card>
            ) : (
              <ListaAtencao clientes={atencao} tipos={tipos} historico={porCliente} lista={voltar} aguardando={aguardando} />
            )}
          </section>

          <section aria-labelledby="titulo-semana">
            <h2 id="titulo-semana" className={`${titulo} mb-2`}>
              Últimos 7 dias
            </h2>
            {historico.error ? (
              <ErrorAlert>{mensagemErro(historico.error, 'Erro ao carregar o histórico da semana')}</ErrorAlert>
            ) : historico.isLoading ? (
              <p className="text-neutral-500">Carregando...</p>
            ) : linhasMatriz.length === 0 ? (
              <Card>
                <p className="text-center text-sm text-neutral-500 py-4">Nenhuma execução nos últimos 7 dias.</p>
              </Card>
            ) : (
              <MatrizSemana linhas={linhasMatriz} tipos={tipos} lista={voltar} />
            )}
          </section>
        </div>
      )}
    </div>
  );
}
