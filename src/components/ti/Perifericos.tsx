import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Eye, EyeOff, Pencil, Plus, Unplug } from 'lucide-react';
import { tiApi } from '../../api/ti';
import { mensagemErro } from '../../api/erro';
import { toast } from '../../stores/toastStore';
import { Button } from '../Button';
import { ConfirmarExclusao } from '../ConfirmarExclusao';
import { ErrorAlert } from '../ErrorAlert';
import { Modal } from '../Modal';
import type { FichaEquipamentoTi, ItemtypeTi, PerifericoTi } from '../../types/ti';
import { chavesTi, invalidarBens, normalizar, retryTi, STALE_TI } from './comum';
import { Campo, EditarPatrimonio } from './EditarPatrimonio';
import { alvoDoPeriferico, mensagemGlpi } from './patrimonioForm';
import { NovoPeriferico, SeletorComputador, type RefComputador } from './NovoPeriferico';
import { Carregando, IconeBem } from './Partes';

/** Aba "Periféricos" da ficha: o que está ligado ao PC, monitores inclusive. */
export function AbaPerifericos({ f }: { f: FichaEquipamentoTi }) {
  const [verOcultos, setVerOcultos] = useState(false);
  const [editando, setEditando] = useState<PerifericoTi | null>(null);
  const [desligando, setDesligando] = useState<PerifericoTi | null>(null);
  const [movendo, setMovendo] = useState<PerifericoTi | null>(null);
  const [novo, setNovo] = useState(false);

  // Os ocultos não vêm na ficha (só a contagem): saem da lista geral com incluirOcultos
  const ocultos = useQuery({
    queryKey: chavesTi.perifericos(true),
    queryFn: () => tiApi.perifericos(true),
    enabled: verOcultos,
    staleTime: STALE_TI,
    retry: retryTi,
  });
  const listaOcultos = (ocultos.data?.itens ?? []).filter((p) => p.oculto && p.computador?.id === f.id);
  const ordenar = (l: PerifericoTi[]) =>
    [...l].sort((a, b) => Number(b.itemtype === 'Monitor') - Number(a.itemtype === 'Monitor') || a.nome.localeCompare(b.nome, 'pt-BR'));

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-neutral-600">
          {f.perifericos.length === 0
            ? 'Nenhum periférico ligado a este PC.'
            : `${f.perifericos.length} ${f.perifericos.length === 1 ? 'item ligado' : 'itens ligados'} a este PC`}
        </p>
        <Button type="button" size="sm" variant="secondary" onClick={() => setNovo(true)}>
          <Plus size={16} aria-hidden="true" />
          Periférico
        </Button>
      </div>

      {f.perifericos.length > 0 && (
        <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200">
          {ordenar(f.perifericos).map((p) => (
            <LinhaPeriferico
              key={`${p.itemtype}-${p.id}`}
              p={p}
              onEditar={() => setEditando(p)}
              onDesligar={() => setDesligando(p)}
              onMover={() => setMovendo(p)}
            />
          ))}
        </ul>
      )}

      {f.perifericosOcultos > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setVerOcultos((v) => !v)}
            aria-expanded={verOcultos}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-neutral-600 hover:text-neutral-900 hover:underline md:min-h-0"
          >
            {verOcultos ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
            {verOcultos ? 'esconder os ocultos' : `mostrar ${f.perifericosOcultos} ${f.perifericosOcultos === 1 ? 'oculto' : 'ocultos'}`}
          </button>
          {verOcultos && (
            <div className="mt-2">
              <p className="mb-2 text-xs text-neutral-500">
                Ruído do inventário (leitor de cartão, hub USB...) e a tela embutida do notebook: não contam no patrimônio.
              </p>
              {ocultos.isLoading && <Carregando texto="Carregando os ocultos..." />}
              {ocultos.error && <ErrorAlert>{mensagemErro(ocultos.error, 'Erro ao carregar os ocultos')}</ErrorAlert>}
              {ocultos.data && listaOcultos.length === 0 && <p className="text-sm text-neutral-500">Nenhum oculto encontrado.</p>}
              {listaOcultos.length > 0 && (
                <ul className="divide-y divide-neutral-100 rounded-xl border border-dashed border-neutral-200 opacity-80">
                  {ordenar(listaOcultos).map((p) => (
                    <LinhaPeriferico key={`${p.itemtype}-${p.id}`} p={p} />
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {editando && <EditarPatrimonio alvo={alvoDoPeriferico(editando)} onClose={() => setEditando(null)} />}
      {desligando && <DesligarPeriferico p={desligando} onClose={() => setDesligando(null)} />}
      {movendo && <MoverPeriferico p={movendo} onClose={() => setMovendo(null)} />}
      {novo && <NovoPeriferico computador={{ id: f.id, nome: f.nome }} onClose={() => setNovo(false)} />}
    </section>
  );
}

function SeloOrigem({ origem }: { origem: PerifericoTi['origem'] }) {
  return (
    <span
      title={origem === 'AGENTE' ? 'Criado pelo inventário automático (GLPI Agent)' : 'Cadastrado à mão'}
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
        origem === 'AGENTE' ? 'bg-sky-50 text-sky-700' : 'bg-violet-50 text-violet-700'
      }`}
    >
      {origem === 'AGENTE' ? 'agente' : 'manual'}
    </span>
  );
}

const acao =
  'inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 md:min-h-8 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500';

function LinhaPeriferico({
  p,
  onEditar,
  onDesligar,
  onMover,
}: {
  p: PerifericoTi;
  onEditar?: () => void;
  onDesligar?: () => void;
  onMover?: () => void;
}) {
  // O agente costuma dar ao item o nome "fabricante modelo": aí não repete
  const fabModelo = [p.fabricante, p.modelo].filter(Boolean).join(' ');
  const modelo = normalizar(fabModelo) === normalizar(p.nome) ? '' : fabModelo;
  // Série zerada ("000000") é a falta dela: o selo já diz isso
  const serie = p.serieNaoInformada ? null : p.serie;
  return (
    <li className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:gap-3 sm:px-4">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-600" title={p.tipo ?? undefined}>
          <IconeBem tipo={p.tipo} itemtype={p.itemtype} size={18} />
        </span>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="break-words font-semibold text-neutral-900">{p.nome}</span>
            {p.tipo && <span className="text-xs text-neutral-500">{p.tipo}</span>}
            <SeloOrigem origem={p.origem} />
            {p.serieNaoInformada && !p.oculto && (
              <span
                title="O inventário não leu a série deste monitor: confira a etiqueta"
                className="inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200"
              >
                série não informada
              </span>
            )}
            {p.oculto && p.motivoOculto && (
              <span className="inline-flex items-center rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] font-semibold text-neutral-600">
                {p.motivoOculto}
              </span>
            )}
          </p>
          <p className="mt-0.5 text-sm text-neutral-600">
            {[modelo || null, serie && `série ${serie}`].filter(Boolean).join(' · ')}
            {(modelo || serie) && ' · '}
            {p.patrimonio ? <span>patrimônio {p.patrimonio}</span> : <span className="text-neutral-400">sem patrimônio</span>}
          </p>
        </div>
      </div>
      {onEditar && (
        <div className="flex flex-wrap gap-1 pl-12 sm:shrink-0 sm:pl-0">
          <button type="button" onClick={onEditar} className={acao}>
            <Pencil size={14} aria-hidden="true" />
            Patrimônio
          </button>
          <button type="button" onClick={onMover} className={acao}>
            <ArrowRightLeft size={14} aria-hidden="true" />
            Mover
          </button>
          <button type="button" onClick={onDesligar} className={`${acao} text-red-700 hover:bg-red-50`}>
            <Unplug size={14} aria-hidden="true" />
            Desligar
          </button>
        </div>
      )}
    </li>
  );
}

/** Troca de PC (computadorId) ou desliga (null): o item continua no GLPI. */
function useVincular(p: PerifericoTi, onClose: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (computadorId: number | null) => tiApi.vincularPeriferico(p.itemtype, p.id, computadorId),
    onSuccess: (novo, computadorId) => {
      invalidarBens(queryClient);
      toast(computadorId == null ? `${p.nome} desligado do PC` : `${p.nome} movido para ${novo.computador?.nome ?? 'o outro PC'}`);
      onClose();
    },
  });
}

function DesligarPeriferico({ p, onClose }: { p: PerifericoTi; onClose: () => void }) {
  const desligar = useVincular(p, onClose);
  return createPortal(
    <ConfirmarExclusao
      titulo={`Desligar ${p.nome} deste PC?`}
      rotuloConfirmar="Desligar"
      aviso="Só a ligação é apagada no GLPI: o item continua cadastrado e aparece no Patrimônio sem computador."
      excluindo={desligar.isPending}
      erro={desligar.error ? mensagemGlpi(desligar.error, 'Erro ao desligar') : null}
      onConfirmar={() => desligar.mutate(null)}
      onCancelar={onClose}
    >
      <p>
        {p.nome} deixa de aparecer na ficha de <strong className="font-semibold">{p.computador?.nome ?? 'este PC'}</strong>.
      </p>
    </ConfirmarExclusao>,
    document.body,
  );
}

function MoverPeriferico({ p, onClose }: { p: PerifericoTi; onClose: () => void }) {
  const ids = useId();
  const [destino, setDestino] = useState<RefComputador | null>(null);
  const mover = useVincular(p, onClose);
  return createPortal(
    <Modal title={`Mover ${p.nome}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (destino) mover.mutate(destino.id);
        }}
        className="space-y-4 p-4 sm:p-6"
      >
        <p className="text-sm text-neutral-600">
          Hoje em <strong className="font-semibold text-neutral-900">{p.computador?.nome ?? 'nenhum PC'}</strong>.
        </p>
        <Campo rotulo="Para o computador" id={`${ids}-pc`}>
          <SeletorComputador id={`${ids}-pc`} valor={destino} onChange={setDestino} excluir={p.computador?.id} />
        </Campo>
        {mover.error && <ErrorAlert>{mensagemGlpi(mover.error, 'Erro ao mover')}</ErrorAlert>}
        <div className="acoes-modal flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose} disabled={mover.isPending}>
            Cancelar
          </Button>
          <Button type="submit" loading={mover.isPending} disabled={!destino}>
            Mover
          </Button>
        </div>
      </form>
    </Modal>,
    document.body,
  );
}

/** Editor de um bem que não é PC aberto de fora da ficha (tela Patrimônio): busca o item completo antes. */
export function EditarItem({ itemtype, id, nome, onClose }: { itemtype: ItemtypeTi; id: number; nome: string; onClose: () => void }) {
  const { data, error } = useQuery({
    queryKey: chavesTi.periferico(itemtype, id),
    queryFn: () => tiApi.periferico(itemtype, id),
    staleTime: STALE_TI,
    retry: retryTi,
  });
  if (data) return <EditarPatrimonio alvo={alvoDoPeriferico(data)} onClose={onClose} />;
  return createPortal(
    <Modal title={`Patrimônio · ${nome}`} onClose={onClose} size="2xl">
      <div className="p-4 sm:p-6">
        {error ? <ErrorAlert>{mensagemGlpi(error, 'Erro ao carregar o item')}</ErrorAlert> : <Carregando texto="Carregando o item..." />}
      </div>
    </Modal>,
    document.body,
  );
}
