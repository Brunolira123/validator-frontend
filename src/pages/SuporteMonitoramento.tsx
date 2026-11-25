import { Activity, CalendarCheck, CircleCheck, TriangleAlert, Unplug } from 'lucide-react';
import { mensagemErro } from '../api/erro';
import { Card } from '../components/Card';
import { ErrorAlert } from '../components/ErrorAlert';
import { FiltrosClientes } from '../components/monitor/FiltrosClientes';
import { Indicador } from '../components/monitor/Indicador';
import { CardMonitoramento } from '../components/monitor/CardMonitoramento';
import { camposMonitoramento } from '../components/monitor/filtrosUrl';
import { useListaClientes } from '../components/monitor/useListaClientes';
import { AJUDA_CONSISTENCIA } from '../components/monitor/textos';
import type { ClienteListaResponse, SituacaoMonitor } from '../types/api';

/** Problemas primeiro: quem abre a tela quer ver o que precisa de atenção. */
const prioridade: Record<SituacaoMonitor, number> = { FALHA: 0, OFFLINE: 1, AGUARDANDO: 2, OK: 3, INATIVO: 4 };

const comparar = (a: ClienteListaResponse, b: ClienteListaResponse) =>
  prioridade[a.situacao] - prioridade[b.situacao] || a.nome.localeCompare(b.nome);

/** Suporte → Monitoramento: as lojas fecharam e estão consistentes? */
export default function SuporteMonitoramento() {
  const { filtrando, lista, ativos, voltar } = useListaClientes(camposMonitoramento);
  const { data: clientes, isLoading, isPlaceholderData, error } = lista;
  const todos = ativos.data;
  const qtd = (s: SituacaoMonitor) => todos?.filter((c) => c.situacao === s).length;

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-neutral-900">Monitoramento</h1>
        <p className="text-sm text-neutral-500 mt-1">Consistência e encerramento das lojas</p>
        <p className="text-xs text-neutral-500 mt-1">{AJUDA_CONSISTENCIA}.</p>
      </div>

      <div className="mb-5 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Indicador label="Com falha" valor={qtd('FALHA')} icone={TriangleAlert} cor={{ icone: 'text-red-600', fundo: 'bg-red-50' }} />
        <Indicador
          label="Sem contato"
          valor={qtd('OFFLINE')}
          icone={Unplug}
          cor={{ icone: 'text-neutral-800', fundo: 'bg-neutral-200' }}
        />
        <Indicador label="OK" valor={qtd('OK')} icone={CircleCheck} cor={{ icone: 'text-green-600', fundo: 'bg-green-50' }} />
        <Indicador
          label="Verificados hoje"
          valor={todos?.filter((c) => c.hoje).length}
          detalhe={todos ? `de ${todos.length} ativo(s)` : undefined}
          icone={CalendarCheck}
          cor={{ icone: 'text-vr-600', fundo: 'bg-vr-50' }}
        />
      </div>

      <FiltrosClientes campos={camposMonitoramento} />

      {isLoading && <p className="text-neutral-500">Carregando...</p>}
      {error && <ErrorAlert>{mensagemErro(error, 'Erro ao carregar os clientes')}</ErrorAlert>}

      {clientes && clientes.length > 0 && (
        <p className="mb-3 text-sm text-neutral-500">
          {clientes.length} cliente(s){filtrando && ' no filtro'}
        </p>
      )}

      {clientes && clientes.length === 0 && (
        <Card>
          <div className="text-center py-8">
            <Activity size={32} className="mx-auto text-neutral-300" aria-hidden="true" />
            <p className="text-neutral-500 mt-3">
              {filtrando ? 'Nenhum cliente encontrado com esses filtros.' : 'Nenhum cliente monitorado ainda.'}
            </p>
          </div>
        </Card>
      )}

      <div
        aria-busy={isPlaceholderData}
        className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 items-start transition-opacity ${
          isPlaceholderData ? 'opacity-60' : ''
        }`}
      >
        {clientes && [...clientes].sort(comparar).map((c) => <CardMonitoramento key={c.id} cliente={c} lista={voltar} />)}
      </div>
    </div>
  );
}
