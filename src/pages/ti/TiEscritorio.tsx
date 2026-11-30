import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { tempoDesde } from '../../labels';
import { Card } from '../../components/Card';
import { FichaEquipamento } from '../../components/ti/FichaEquipamento';
import { ListaPorStatus, MapaEscritorio } from '../../components/ti/MapaEscritorio';
import { Carregando, ErroTi, FaixaGlpiFora } from '../../components/ti/Partes';
import {
  formatarMoedaCurta,
  IDADE_TROCA,
  useEquipamentosTi,
  useLarguraMinima,
  useMapaTi,
  useMudarParams,
  useResumoTi,
  useSalasTi,
} from '../../components/ti/comum';
import type { EquipamentoTi, ResumoTi, TipoAlertaTi } from '../../types/ti';

type ChaveFiltro = 'disco' | 'coleta' | 'garantia' | 'patrimonio' | 'idade';

interface FiltroResumo {
  chave: ChaveFiltro;
  rotulo: string;
  teste: (e: EquipamentoTi) => boolean;
}

const porAlerta = (tipo: TipoAlertaTi) => (e: EquipamentoTi) => e.alertas.some((a) => a.tipo === tipo);

const filtros: Record<ChaveFiltro, FiltroResumo> = {
  disco: { chave: 'disco', rotulo: 'com disco cheio', teste: porAlerta('DISCO_CHEIO') },
  coleta: { chave: 'coleta', rotulo: 'sem coleta há mais de 3 dias', teste: porAlerta('SEM_COLETA') },
  garantia: { chave: 'garantia', rotulo: 'com garantia vencendo ou vencida', teste: porAlerta('GARANTIA') },
  patrimonio: { chave: 'patrimonio', rotulo: 'sem patrimônio', teste: porAlerta('SEM_PATRIMONIO') },
  idade: { chave: 'idade', rotulo: `com mais de ${IDADE_TROCA} anos`, teste: (e) => (e.idadeAnos ?? 0) >= IDADE_TROCA },
};

/** TI Interna → Escritório: o resumo do parque no topo e a planta com as salas e as mesas. */
export default function TiEscritorio() {
  const [params] = useSearchParams();
  const mudarParams = useMudarParams();
  const lista = useEquipamentosTi();
  const resumo = useResumoTi();
  const mapa = useMapaTi();
  const salas = useSalasTi();
  // Monta só o que aparece: o mapa a partir de 768px, a lista no celular
  const comMapa = useLarguraMinima(768);
  const [abertoId, setAbertoId] = useState<number | null>(null);

  const equipamentos = lista.data?.itens ?? [];
  // Pelo id: depois de salvar o patrimônio a lista recarrega e a ficha pega o item novo
  const aberto = equipamentos.find((e) => e.id === abertoId) ?? null;
  const chave = params.get('filtro') as ChaveFiltro | null;
  const filtro = chave ? filtros[chave] : undefined;
  const filtrados = filtro ? equipamentos.filter(filtro.teste) : equipamentos;
  const destaque = filtro ? new Set(filtrados.map((e) => e.id)) : null;

  // Lê a URL atual, não a do último render (mesma correção dos filtros de Equipamentos e Patrimônio)
  const alternar = (c: ChaveFiltro) =>
    mudarParams({ filtro: new URLSearchParams(window.location.search).get('filtro') === c ? null : c });

  const erro = lista.error ?? mapa.error ?? salas.error;
  const carregando = lista.isLoading || mapa.isLoading || salas.isLoading;
  const pronto = lista.data && mapa.data && salas.data;
  const abrir = (e: EquipamentoTi) => setAbertoId(e.id);

  return (
    <div className="min-w-0">
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-neutral-900">Escritório</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {lista.data
            ? [
                `${equipamentos.length} ${equipamentos.length === 1 ? 'computador' : 'computadores'}`,
                'inventário automático pelo GLPI Agent',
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
          {resumo.data && <CardsResumo r={resumo.data} ativo={chave} onAlternar={alternar} />}

          {filtro && (
            <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-neutral-600">
              Mostrando {filtrados.length} {filtrados.length === 1 ? 'computador' : 'computadores'} {filtro.rotulo}
              <button
                type="button"
                onClick={() => alternar(filtro.chave)}
                className="inline-flex min-h-11 items-center gap-1 rounded-full border border-neutral-300 bg-white px-2.5 py-0.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 md:min-h-0"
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
            comMapa ? (
                <MapaEscritorio
                  equipamentos={equipamentos}
                  mesas={mapa.data}
                  salas={salas.data}
                  destaque={destaque}
                  selecionado={aberto?.id ?? null}
                  onAbrir={abrir}
                />
            ) : (
              <ListaPorStatus equipamentos={filtrados} onAbrir={abrir} />
            )
          )}
        </>
      )}

      {/* Modal centralizado; tela cheia no celular */}
      <FichaEquipamento equipamento={aberto} onClose={() => setAbertoId(null)} />
    </div>
  );
}

function CardsResumo({ r, ativo, onAlternar }: { r: ResumoTi; ativo: ChaveFiltro | null; onAlternar: (c: ChaveFiltro) => void }) {
  const garantia = r.garantiaVencendo60d + r.garantiaVencida;
  const cards: { chave: ChaveFiltro; valor: ReactValor; rotulo: string; detalhe?: string; tom: 'vermelho' | 'ambar' | 'neutro'; n: number }[] = [
    { chave: 'disco', n: r.discoCheio, valor: r.discoCheio, rotulo: r.discoCheio === 1 ? 'PC com disco cheio' : 'PCs com disco cheio', tom: 'vermelho' },
    { chave: 'coleta', n: r.semColeta3d, valor: r.semColeta3d, rotulo: 'sem coleta há mais de 3 dias', tom: 'ambar' },
    {
      chave: 'garantia',
      n: garantia,
      valor: garantia,
      rotulo: 'garantia vencendo ou vencida',
      detalhe: r.garantiaVencida > 0 ? `${r.garantiaVencida} já ${r.garantiaVencida === 1 ? 'vencida' : 'vencidas'}` : 'vence em até 60 dias',
      tom: 'ambar',
    },
    { chave: 'patrimonio', n: r.semPatrimonio, valor: r.semPatrimonio, rotulo: 'sem patrimônio', tom: 'ambar' },
    {
      chave: 'idade',
      n: r.comMaisDe5Anos,
      // PCs mais periféricos, monitores e impressoras (null com o GLPI fora e sem cache)
      valor: r.valorParque != null || r.valorPerifericos != null ? formatarMoedaCurta((r.valorParque ?? 0) + (r.valorPerifericos ?? 0)) : '—',
      rotulo: 'valor do parque',
      detalhe: [
        r.perifericos != null &&
          `inclui ${r.perifericos} ${r.perifericos === 1 ? 'periférico' : 'periféricos'} (${formatarMoedaCurta(r.valorPerifericos ?? 0)})`,
        `${r.comMaisDe5Anos} ${r.comMaisDe5Anos === 1 ? 'PC' : 'PCs'} com mais de ${IDADE_TROCA} anos`,
      ]
        .filter(Boolean)
        .join('\n'),
      tom: 'neutro',
    },
  ];
  const tons = {
    vermelho: { base: 'border-red-200 bg-red-50 text-red-700', ativo: 'border-red-600 ring-2 ring-red-600' },
    ambar: { base: 'border-amber-200 bg-amber-50 text-amber-800', ativo: 'border-amber-600 ring-2 ring-amber-600' },
    neutro: { base: 'border-neutral-200 bg-white text-neutral-900', ativo: 'border-neutral-800 ring-2 ring-neutral-800' },
    zerado: { base: 'border-neutral-200 bg-white text-neutral-500', ativo: 'border-neutral-800 ring-2 ring-neutral-800' },
  };
  return (
    <div role="group" aria-label="Resumo do parque" className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-5">
      {cards.map((c) => {
        // Zerado fica neutro; o valor do parque é sempre neutro
        const tom = tons[c.tom === 'neutro' ? 'neutro' : c.n > 0 ? c.tom : 'zerado'];
        const pressionado = ativo === c.chave;
        return (
          <button
            key={c.chave}
            type="button"
            aria-pressed={pressionado}
            disabled={c.n === 0 && !pressionado}
            onClick={() => onAlternar(c.chave)}
            className={`min-w-0 rounded-xl border p-3 text-left transition-shadow sm:p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 focus-visible:ring-offset-1 disabled:cursor-default ${tom.base} ${
              pressionado ? tom.ativo : 'enabled:hover:shadow-card-hover'
            } ${c.chave === 'idade' ? 'col-span-2 sm:col-span-1' : ''}`}
          >
            {/* O valor em reais é mais comprido: fonte menor para não cortar */}
            <span className={`block truncate font-bold tabular-nums ${typeof c.valor === 'string' ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'}`}>{c.valor}</span>
            <span className="block text-sm leading-snug">{c.rotulo}</span>
            {c.detalhe && <span className="mt-0.5 block whitespace-pre-line text-xs leading-snug opacity-80">{c.detalhe}</span>}
          </button>
        );
      })}
    </div>
  );
}

type ReactValor = string | number;
