import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, X } from 'lucide-react';
import { tempoDesde } from '../../labels';
import { Card } from '../../components/Card';
import { FichaEquipamento } from '../../components/ti/FichaEquipamento';
import { ListaPorStatus, MapaEscritorio } from '../../components/ti/MapaEscritorio';
import { Carregando, ErroTi, FaixaGlpiFora } from '../../components/ti/Partes';
import { rotuloAlerta, tomAlerta, useAlertasTi, useEquipamentosTi, useMapaTi } from '../../components/ti/comum';
import type { EquipamentoTi, GrupoAlertaTi } from '../../types/ti';

/** TI Interna → Escritório: alertas no topo e a planta com as mesas. */
export default function TiEscritorio() {
  const [params, setParams] = useSearchParams();
  const lista = useEquipamentosTi();
  const alertas = useAlertasTi();
  const mapa = useMapaTi();
  const [aberto, setAberto] = useState<EquipamentoTi | null>(null);

  const equipamentos = lista.data?.itens ?? [];
  const grupos = alertas.data?.grupos ?? [];
  const tipoFiltro = params.get('alerta');
  const grupoFiltro = grupos.find((g) => g.tipo === tipoFiltro) ?? null;
  const destaque = grupoFiltro ? new Set(grupoFiltro.itens.map((i) => i.equipamentoId)) : null;
  const filtrados = destaque ? equipamentos.filter((e) => destaque.has(e.id)) : equipamentos;

  const alternar = (tipo: string) =>
    setParams(
      (p) => {
        const novo = new URLSearchParams(p);
        if (novo.get('alerta') === tipo) novo.delete('alerta');
        else novo.set('alerta', tipo);
        return novo;
      },
      { replace: true },
    );

  const erro = lista.error ?? mapa.error;
  const carregando = lista.isLoading || mapa.isLoading;
  const pronto = lista.data && mapa.data;

  return (
    <div className="min-w-0">
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-neutral-900">Escritório</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {lista.data
            ? [
                `${equipamentos.length} ${equipamentos.length === 1 ? 'computador' : 'computadores'}`,
                'inventário do GLPI',
                lista.data.atualizadoEm && `lido ${tempoDesde(lista.data.atualizadoEm)}`,
              ]
                .filter(Boolean)
                .join(' · ')
            : 'Inventário dos PCs da empresa, lido do GLPI'}
        </p>
      </div>

      {lista.data && <FaixaGlpiFora fonteDisponivel={lista.data.fonteDisponivel} atualizadoEm={lista.data.atualizadoEm} />}

      {carregando && <Carregando />}
      {erro && <ErroTi erro={erro} fallback="Erro ao carregar o inventário" />}

      {pronto && (
        <>
          <CardsAlertas grupos={grupos} ativo={tipoFiltro} onAlternar={alternar} carregando={alertas.isLoading} />

          {grupoFiltro && (
            <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-neutral-600">
              Mostrando {grupoFiltro.total} {rotuloAlerta(grupoFiltro.tipo, grupoFiltro.total)}
              <button
                type="button"
                onClick={() => alternar(grupoFiltro.tipo)}
                className="inline-flex min-h-11 md:min-h-0 items-center gap-1 rounded-full border border-neutral-300 bg-white px-2.5 py-0.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              >
                <X size={12} aria-hidden="true" />
                Limpar filtro
              </button>
            </p>
          )}

          {equipamentos.length === 0 ? (
            <Card>
              <p className="py-8 text-center text-neutral-500">
                Nenhum computador no GLPI ainda. Instale o GLPI Agent nos PCs para eles aparecerem aqui.
              </p>
            </Card>
          ) : (
            <>
              <div className="hidden md:block">
                <MapaEscritorio
                  equipamentos={equipamentos}
                  mesas={mapa.data}
                  destaque={destaque}
                  selecionado={aberto?.id ?? null}
                  onAbrir={setAberto}
                />
              </div>
              <div className="md:hidden">
                <ListaPorStatus equipamentos={filtrados} onAbrir={setAberto} />
              </div>
            </>
          )}
        </>
      )}

      <FichaEquipamento equipamento={aberto} onClose={() => setAberto(null)} />
    </div>
  );
}

function CardsAlertas({
  grupos,
  ativo,
  onAlternar,
  carregando,
}: {
  grupos: GrupoAlertaTi[];
  ativo: string | null;
  onAlternar: (tipo: string) => void;
  carregando: boolean;
}) {
  if (carregando) return null;
  if (grupos.length === 0) {
    return (
      <p className="mb-4 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2.5 text-sm text-green-800">
        <CheckCircle2 size={18} aria-hidden="true" />
        Nenhum alerta nos computadores.
      </p>
    );
  }
  return (
    <div role="group" aria-label="Alertas" className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-5">
      {grupos.map((g) => {
        const tom = tomAlerta(g.nivel);
        const pressionado = ativo === g.tipo;
        return (
          <button
            key={g.tipo}
            type="button"
            aria-pressed={pressionado}
            onClick={() => onAlternar(g.tipo)}
            className={`rounded-xl border p-3 text-left transition-shadow sm:p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 focus-visible:ring-offset-1 ${tom.base} ${
              pressionado ? tom.ativo : 'hover:shadow-card-hover'
            }`}
          >
            <span className="block text-2xl font-bold tabular-nums sm:text-3xl">{g.total}</span>
            <span className="block text-sm leading-snug">{rotuloAlerta(g.tipo, g.total)}</span>
          </button>
        );
      })}
    </div>
  );
}
