import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Plus, Server, Upload } from 'lucide-react';
import { mensagemErro } from '../api/erro';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorAlert } from '../components/ErrorAlert';
import { NovoClienteMonitoradoModal } from '../components/NovoClienteMonitoradoModal';
import { TokenAgenteModal } from '../components/TokenAgenteModal';
import { AtualizarAgentesModal } from '../components/AtualizarAgentesModal';
import { FaixaVersaoAgente } from '../components/monitor/FaixaVersaoAgente';
import { TabelaServidores } from '../components/monitor/TabelaServidores';
import { corServidor, filtrosServidor, ordemCor, type ChaveFiltroServidor } from '../components/monitor/servidores';
import { useListaClientes } from '../components/monitor/useListaClientes';
import { useVersoesAgente } from '../components/monitor/versoesAgente';
import { useIsAdmin } from '../stores/authStore';
import { versaoMaisNova } from '../versaoAgente';
import type { EscopoVersaoAlvo, TokenAgenteResponse } from '../types/api';

const tomChip = {
  vermelho: { base: 'border-red-200 bg-red-50 text-red-700', ativo: 'border-red-600 bg-red-600 text-white' },
  ambar: { base: 'border-amber-200 bg-amber-50 text-amber-800', ativo: 'border-amber-600 bg-amber-600 text-white' },
  neutro: { base: 'border-neutral-300 bg-white text-neutral-700', ativo: 'border-neutral-800 bg-neutral-800 text-white' },
};

/** Suporte → Containers: o console dos servidores dos clientes. */
export default function SuporteContainers() {
  const queryClient = useQueryClient();
  const isAdmin = useIsAdmin();
  const [params, setParams] = useSearchParams();
  // Sem campos de filtro do backend: a tela filtra pelos chips, sobre a lista dos ativos
  const { ativos, voltar } = useListaClientes([]);
  const { data: todos, isLoading, error } = ativos;
  // /monitor/agente/versoes é só de ADMIN/DIRETORIA; o SUPORTE compara com a maior versão em uso
  const { data: versoes } = useVersoesAgente(isAdmin);
  const [novoAberto, setNovoAberto] = useState(false);
  const [atualizar, setAtualizar] = useState<{ versao?: string; escopo?: EscopoVersaoAlvo } | null>(null);
  const [tokenGerado, setTokenGerado] = useState<TokenAgenteResponse | null>(null);

  const referencia = versoes?.maisNova ?? (todos && versaoMaisNova(todos));
  const filtro = filtrosServidor.find((f) => f.chave === params.get('filtro'));
  const alternar = (chave: ChaveFiltroServidor) =>
    setParams(
      (p) => {
        const novo = new URLSearchParams(p);
        if (novo.get('filtro') === chave) novo.delete('filtro');
        else novo.set('filtro', chave);
        return novo;
      },
      { replace: true },
    );

  const linhas = (todos ?? [])
    .filter((c) => !filtro || filtro.teste(c, referencia))
    .map((c) => ({ c, cor: corServidor(c, referencia) }))
    .sort((a, b) => ordemCor[a.cor] - ordemCor[b.cor] || a.c.nome.localeCompare(b.c.nome))
    .map(({ c }) => c);

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Containers</h1>
          <p className="text-sm text-neutral-500 mt-1">Servidores dos clientes: containers, agente e atualizações</p>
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

      {todos && todos.length > 0 && (
        <div role="group" aria-label="Filtrar servidores" className="mb-4 flex flex-wrap gap-2">
          {filtrosServidor.map((f) => {
            const n = todos.filter((c) => f.teste(c, referencia)).length;
            const ativo = filtro?.chave === f.chave;
            const tom = tomChip[n > 0 ? f.tom : 'neutro'];
            return (
              <button
                key={f.chave}
                type="button"
                aria-pressed={ativo}
                onClick={() => alternar(f.chave)}
                title={f.chave === 'desatualizado' && referencia ? `Abaixo da ${referencia}` : undefined}
                className={`min-h-11 md:min-h-9 rounded-full border px-3.5 text-sm whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 focus-visible:ring-offset-1 ${
                  ativo ? tom.ativo : `${tom.base} hover:brightness-95`
                } ${n === 0 && !ativo ? 'opacity-60' : ''}`}
              >
                <span className="font-bold tabular-nums">{n}</span> {f.rotulo}
              </button>
            );
          })}
        </div>
      )}

      {isLoading && <p className="text-neutral-500">Carregando...</p>}
      {error && <ErrorAlert>{mensagemErro(error, 'Erro ao carregar os clientes')}</ErrorAlert>}

      {todos && linhas.length === 0 && (
        <Card>
          <div className="text-center py-8">
            <Server size={32} className="mx-auto text-neutral-300" aria-hidden="true" />
            <p className="text-neutral-500 mt-3">
              {filtro
                ? `Nenhum servidor com ${filtro.rotulo}.`
                : `Nenhum cliente monitorado ainda.${isAdmin ? ' Clique em "Novo cliente" para gerar o token do agente.' : ''}`}
            </p>
          </div>
        </Card>
      )}

      {linhas.length > 0 && <TabelaServidores clientes={linhas} referencia={referencia} lista={voltar} />}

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
