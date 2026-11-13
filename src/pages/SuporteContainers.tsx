import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Bot, Container, Plus, RefreshCw, Server, TriangleAlert, Upload } from 'lucide-react';
import { mensagemErro } from '../api/erro';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorAlert } from '../components/ErrorAlert';
import { NovoClienteMonitoradoModal } from '../components/NovoClienteMonitoradoModal';
import { TokenAgenteModal } from '../components/TokenAgenteModal';
import { AtualizarAgentesModal } from '../components/AtualizarAgentesModal';
import { FiltrosClientes } from '../components/monitor/FiltrosClientes';
import { FaixaVersaoAgente } from '../components/monitor/FaixaVersaoAgente';
import { Indicador } from '../components/monitor/Indicador';
import { CardContainers } from '../components/monitor/CardContainers';
import { camposContainers } from '../components/monitor/filtrosUrl';
import { useListaClientes } from '../components/monitor/useListaClientes';
import { useVersoesAgente } from '../components/monitor/versoesAgente';
import { useIsAdmin } from '../stores/authStore';
import { compararVersoes, situacaoAtualizacao, updaterSemContato, versaoMaisNova } from '../versaoAgente';
import type { ClienteListaResponse, EscopoVersaoAlvo, TokenAgenteResponse } from '../types/api';

const comParado = (c: ClienteListaResponse) => !!c.ambiente?.dockerDisponivel && c.ambiente.parados > 0;
const falhaAtualizacao = (c: ClienteListaResponse) => situacaoAtualizacao(c) === 'FALHA';

/** Servidor com problema primeiro: container parado ou Docker fora, falha na atualização, updater calado. */
function gravidade(c: ClienteListaResponse) {
  if (!c.ativo) return 5;
  if (comParado(c) || c.ambiente?.dockerDisponivel === false) return 0;
  if (falhaAtualizacao(c)) return 1;
  if (updaterSemContato(c.updater)) return 2;
  if (c.situacao === 'OFFLINE') return 3;
  return 4;
}

const comparar = (a: ClienteListaResponse, b: ClienteListaResponse) =>
  gravidade(a) - gravidade(b) || a.nome.localeCompare(b.nome);

/** Suporte → Containers: o servidor do cliente está de pé? */
export default function SuporteContainers() {
  const queryClient = useQueryClient();
  const isAdmin = useIsAdmin();
  const { filtrando, lista, ativos, voltar } = useListaClientes(camposContainers);
  const { data: clientes, isLoading, isPlaceholderData, error } = lista;
  const todos = ativos.data;
  // /monitor/agente/versoes é só de ADMIN/DIRETORIA; o SUPORTE compara com a maior versão em uso
  const { data: versoes } = useVersoesAgente(isAdmin);
  const [novoAberto, setNovoAberto] = useState(false);
  const [atualizar, setAtualizar] = useState<{ versao?: string; escopo?: EscopoVersaoAlvo } | null>(null);
  const [tokenGerado, setTokenGerado] = useState<TokenAgenteResponse | null>(null);

  const referencia = versoes?.maisNova ?? (todos && versaoMaisNova(todos));
  const desatualizados =
    versoes?.maisNova != null
      ? versoes.clientesDesatualizados
      : todos?.filter((c) => referencia && c.versaoAgente && compararVersoes(c.versaoAgente, referencia) < 0).length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Containers</h1>
          <p className="text-sm text-neutral-500 mt-1">Containers, agente e atualizações dos servidores dos clientes</p>
        </div>
        {isAdmin && (
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
            {todos && todos.length > 0 && (
              <Button variant="secondary" onClick={() => setAtualizar({})}>
                <Upload size={16} aria-hidden="true" />
                Atualizar agentes
              </Button>
            )}
            <Button onClick={() => setNovoAberto(true)}>
              <Plus size={16} aria-hidden="true" />
              Novo cliente
            </Button>
          </div>
        )}
      </div>

      {isAdmin && (
        <FaixaVersaoAgente podeAbrir={!!todos?.length} onAtualizar={(versao, escopo) => setAtualizar({ versao, escopo })} />
      )}

      <div className="mb-5 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Indicador
          label="Com container parado"
          valor={todos?.filter(comParado).length}
          icone={Container}
          cor={{ icone: 'text-red-600', fundo: 'bg-red-50' }}
        />
        <Indicador
          label="Agente desatualizado"
          valor={desatualizados}
          detalhe={referencia ? `abaixo da ${referencia}` : undefined}
          icone={Bot}
          cor={{ icone: 'text-amber-700', fundo: 'bg-amber-50' }}
        />
        <Indicador
          label="Falha na atualização"
          valor={todos?.filter(falhaAtualizacao).length}
          icone={TriangleAlert}
          cor={{ icone: 'text-red-600', fundo: 'bg-red-50' }}
        />
        <Indicador
          label="Updater sem contato"
          valor={todos?.filter((c) => updaterSemContato(c.updater)).length}
          detalhe="há mais de 1 h"
          icone={RefreshCw}
          cor={{ icone: 'text-amber-700', fundo: 'bg-amber-50' }}
        />
      </div>

      <FiltrosClientes campos={camposContainers} />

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
            <Server size={32} className="mx-auto text-neutral-300" aria-hidden="true" />
            <p className="text-neutral-500 mt-3">
              {filtrando
                ? 'Nenhum cliente encontrado com esses filtros.'
                : `Nenhum cliente monitorado ainda.${isAdmin ? ' Clique em "Novo cliente" para gerar o token do agente.' : ''}`}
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
        {clientes && [...clientes].sort(comparar).map((c) => <CardContainers key={c.id} cliente={c} lista={voltar} />)}
      </div>

      {novoAberto && (
        <NovoClienteMonitoradoModal
          onClose={() => setNovoAberto(false)}
          onSuccess={(resultado) => {
            setNovoAberto(false);
            setTokenGerado(resultado);
            queryClient.invalidateQueries({ queryKey: ['monitor'] });
          }}
        />
      )}

      {tokenGerado && <TokenAgenteModal resultado={tokenGerado} onClose={() => setTokenGerado(null)} />}

      {atualizar && todos && (
        <AtualizarAgentesModal
          clientes={todos}
          versaoInicial={atualizar.versao}
          escopoInicial={atualizar.escopo}
          onClose={() => setAtualizar(null)}
        />
      )}
    </div>
  );
}
