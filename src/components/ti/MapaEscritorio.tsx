import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Move, Pencil } from 'lucide-react';
import { tiApi } from '../../api/ti';
import { mensagemErro } from '../../api/erro';
import { toast } from '../../stores/toastStore';
import { Button } from '../Button';
import type { EquipamentoTi, MesaTi } from '../../types/ti';
import { chavesTi, rotuloStatus, statusEmOrdem } from './comum';
import { Bolinha } from './Partes';

interface Props {
  equipamentos: EquipamentoTi[];
  mesas: MesaTi[];
  /** Ids que o card de alerta deixou em destaque; null = sem filtro. */
  destaque: Set<number> | null;
  selecionado: number | null;
  onAbrir: (e: EquipamentoTi) => void;
}

type Posicoes = Map<number, { x: number; y: number }>;

interface Arrasto {
  id: number;
  origem: 'mapa' | 'bandeja';
  /** Distância do ponteiro ao centro do cartão, para ele não "pular" ao pegar. */
  dx: number;
  dy: number;
  px: number;
  py: number;
  /** Tamanho do cartão na tela, para o fantasma acompanhar o ponteiro do mesmo tamanho. */
  w: number;
  h: number;
  /** Onde o ponteiro desceu: sem sair do lugar, um clique na bandeja coloca no primeiro lugar livre. */
  sx: number;
  sy: number;
}

// Tamanho do cartão em % da área (que tem proporção fixa): o desenho fica igual em qualquer largura,
// inclusive com a bandeja aberta. A posição salva é o centro do cartão.
const CARTAO_W = 14;
const CARTAO_H = 11;

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const arredondar = (v: number) => Math.round(v * 100) / 100;

function comPosicao(r: Posicoes, id: number, p: { x: number; y: number } | null): Posicoes {
  const novo = new Map(r);
  if (p) novo.set(id, p);
  else novo.delete(id);
  return novo;
}

function paraMapa(mesas: MesaTi[]): Posicoes {
  return new Map(mesas.map((m) => [m.glpiId, { x: m.x, y: m.y }]));
}

/** Primeiro ponto de uma grade que não esteja ocupado (para "colocar" pela bandeja sem arrastar). */
function lugarLivre(ocupados: Posicoes) {
  const pontos = [...ocupados.values()];
  for (let y = 8; y <= 92; y += 12) {
    for (let x = 8; x <= 92; x += 15) {
      if (!pontos.some((p) => Math.abs(p.x - x) < CARTAO_W && Math.abs(p.y - y) < CARTAO_H)) return { x, y };
    }
  }
  return { x: 50, y: 50 };
}

/** Planta do escritório: cada PC é um cartão de mesa. Só se move no modo editar. */
export function MapaEscritorio({ equipamentos, mesas, destaque, selecionado, onAbrir }: Props) {
  const queryClient = useQueryClient();
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState<Posicoes>(() => paraMapa(mesas));
  const [arrasto, setArrasto] = useState<Arrasto | null>(null);
  const arrastoRef = useRef<Arrasto | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const bandejaRef = useRef<HTMLDivElement>(null);

  const salvar = useMutation({
    mutationFn: (lista: MesaTi[]) => tiApi.salvarMapa(lista),
    onSuccess: (salvo) => {
      queryClient.setQueryData(chavesTi.mapa, salvo);
      setEditando(false);
      toast('Mapa salvo');
    },
    onError: (e) => toast(mensagemErro(e, 'Erro ao salvar o mapa'), 'erro'),
  });

  const ids = new Set(equipamentos.map((e) => e.id));
  // Fora do modo editar vale o que está salvo; mesa de PC que saiu do GLPI não aparece
  const posicoes = editando ? rascunho : paraMapa(mesas);
  const noMapa = equipamentos.filter((e) => posicoes.has(e.id));
  const semLugar = equipamentos
    .filter((e) => !posicoes.has(e.id))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  const entrar = () => {
    setRascunho(paraMapa(mesas));
    setEditando(true);
  };
  const cancelar = () => {
    setRascunho(paraMapa(mesas));
    setEditando(false);
  };
  const confirmar = () => {
    const lista = [...rascunho.entries()]
      .filter(([id]) => ids.has(id))
      .map(([glpiId, p]) => ({ glpiId, x: arredondar(p.x), y: arredondar(p.y) }));
    salvar.mutate(lista);
  };

  const mover = (id: number, p: { x: number; y: number } | null) => setRascunho((r) => comPosicao(r, id, p));

  // Arrasto com pointer events: funciona com mouse e toque, e o cartão acompanha o ponteiro
  const ativo = arrasto !== null;
  useEffect(() => {
    if (!ativo) return;
    const aoMover = (ev: PointerEvent) => {
      setArrasto((a) => (a ? { ...a, px: ev.clientX, py: ev.clientY } : a));
    };
    const aoSoltar = (ev: PointerEvent) => {
      const a = arrastoRef.current;
      arrastoRef.current = null;
      setArrasto(null);
      if (!a) return;
      const area = areaRef.current?.getBoundingClientRect();
      const bandeja = bandejaRef.current?.getBoundingClientRect();
      const dentro = (r: DOMRect | undefined) =>
        !!r && ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
      const parado = Math.abs(ev.clientX - a.sx) < 4 && Math.abs(ev.clientY - a.sy) < 4;
      if (a.origem === 'bandeja' && parado) {
        setRascunho((r) => comPosicao(r, a.id, lugarLivre(r)));
      } else if (dentro(area) && area) {
        const x = limitar(((ev.clientX - a.dx - area.left) / area.width) * 100, CARTAO_W / 2, 100 - CARTAO_W / 2);
        const y = limitar(((ev.clientY - a.dy - area.top) / area.height) * 100, CARTAO_H / 2, 100 - CARTAO_H / 2);
        setRascunho((r) => comPosicao(r, a.id, { x, y }));
      } else if (dentro(bandeja) && a.origem === 'mapa') {
        setRascunho((r) => comPosicao(r, a.id, null));
      }
    };
    window.addEventListener('pointermove', aoMover);
    window.addEventListener('pointerup', aoSoltar);
    window.addEventListener('pointercancel', aoSoltar);
    return () => {
      window.removeEventListener('pointermove', aoMover);
      window.removeEventListener('pointerup', aoSoltar);
      window.removeEventListener('pointercancel', aoSoltar);
    };
  }, [ativo]);

  const pegar = (ev: ReactPointerEvent<HTMLElement>, id: number, origem: Arrasto['origem']) => {
    if (!editando || ev.button !== 0) return;
    ev.preventDefault();
    const r = ev.currentTarget.getBoundingClientRect();
    // Da bandeja o cartão sai centrado no ponteiro
    const dx = origem === 'mapa' ? ev.clientX - (r.left + r.width / 2) : 0;
    const dy = origem === 'mapa' ? ev.clientY - (r.top + r.height / 2) : 0;
    // Da bandeja o fantasma já sai do tamanho que o cartão terá no mapa
    const area = areaRef.current?.getBoundingClientRect();
    const w = origem === 'mapa' || !area ? r.width : (area.width * CARTAO_W) / 100;
    const h = origem === 'mapa' || !area ? r.height : (area.height * CARTAO_H) / 100;
    const a = { id, origem, dx, dy, w, h, px: ev.clientX, py: ev.clientY, sx: ev.clientX, sy: ev.clientY };
    arrastoRef.current = a;
    setArrasto(a);
  };

  // Teclado no modo editar: setas movem 1% (Shift, 5%); Delete devolve para a bandeja
  const teclado = (ev: KeyboardEvent<HTMLElement>, id: number) => {
    const p = rascunho.get(id);
    if (!p) return;
    const passo = ev.shiftKey ? 5 : 1;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-passo, 0],
      ArrowRight: [passo, 0],
      ArrowUp: [0, -passo],
      ArrowDown: [0, passo],
    };
    if (delta[ev.key]) {
      ev.preventDefault();
      const [dx, dy] = delta[ev.key];
      mover(id, {
        x: limitar(p.x + dx, CARTAO_W / 2, 100 - CARTAO_W / 2),
        y: limitar(p.y + dy, CARTAO_H / 2, 100 - CARTAO_H / 2),
      });
    } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
      ev.preventDefault();
      mover(id, null);
    }
  };

  const arrastado = arrasto ? equipamentos.find((e) => e.id === arrasto.id) : undefined;

  return (
    <div className="bg-white rounded-xl border border-neutral-200 shadow-card p-4 sm:p-5 min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-neutral-900">Mapa do escritório</h2>
          <p className="text-xs text-neutral-500">
            {editando
              ? 'Arraste os cartões. Pelo teclado: setas movem, Delete tira do mapa.'
              : semLugar.length > 0
                ? `${semLugar.length} sem lugar no mapa · clique numa mesa para abrir a ficha`
                : 'Clique numa mesa para abrir a ficha'}
          </p>
        </div>
        {editando ? (
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={cancelar} disabled={salvar.isPending}>
              Cancelar
            </Button>
            <Button size="sm" onClick={confirmar} loading={salvar.isPending}>
              Salvar
            </Button>
          </div>
        ) : (
          <Button variant="secondary" size="sm" onClick={entrar}>
            <Pencil size={14} aria-hidden="true" />
            Editar mapa
          </Button>
        )}
      </div>

      <div className="flex gap-3">
        {/* O mapa tem largura mínima e rola dentro do card; a página não */}
        <div className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-neutral-200">
          <div
            ref={areaRef}
            className={`relative min-w-[720px] aspect-[16/9] ${editando ? 'bg-vr-50/30' : 'bg-neutral-50'}`}
            style={{
              backgroundImage:
                'linear-gradient(to right, rgb(0 0 0 / 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgb(0 0 0 / 0.045) 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
          >
            {noMapa.length === 0 && !editando && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <p className="text-sm text-neutral-500">Nenhuma mesa no mapa ainda.</p>
                <Button size="sm" onClick={entrar}>
                  <Move size={14} aria-hidden="true" />
                  Montar o mapa
                </Button>
              </div>
            )}
            {noMapa.map((e) => {
              const p = posicoes.get(e.id)!;
              const apagado = destaque !== null && !destaque.has(e.id);
              const sendoArrastado = arrasto?.id === e.id;
              const classe = `absolute flex flex-col justify-center rounded-lg border bg-white px-2 text-left shadow-sm transition-[opacity,box-shadow] ${
                selecionado === e.id ? 'border-vr-500 ring-2 ring-vr-500' : 'border-neutral-200'
              } ${apagado ? 'opacity-25' : ''} ${sendoArrastado ? 'opacity-30' : ''}`;
              const estilo = {
                left: `${p.x}%`,
                top: `${p.y}%`,
                width: `${CARTAO_W}%`,
                height: `${CARTAO_H}%`,
                transform: 'translate(-50%, -50%)',
              };
              const miolo = <CartaoMiolo e={e} />;
              return editando ? (
                <div
                  key={e.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${e.nome}: arraste para mover`}
                  onPointerDown={(ev) => pegar(ev, e.id, 'mapa')}
                  onKeyDown={(ev) => teclado(ev, e.id)}
                  className={`${classe} cursor-grab touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500`}
                  style={estilo}
                >
                  {miolo}
                </div>
              ) : (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => onAbrir(e)}
                  aria-label={`${e.nome}, ${e.usuario ?? 'sem usuário'}: ${rotuloStatus[e.status]}`}
                  className={`${classe} hover:border-vr-300 hover:shadow-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500`}
                  style={estilo}
                >
                  {miolo}
                </button>
              );
            })}
          </div>
        </div>

        {editando && (
          <div
            ref={bandejaRef}
            className={`w-48 shrink-0 rounded-lg border border-dashed p-2 ${
              arrasto?.origem === 'mapa' ? 'border-vr-400 bg-vr-50' : 'border-neutral-300 bg-neutral-50'
            }`}
          >
            <p className="px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Sem lugar no mapa</p>
            {semLugar.length === 0 ? (
              <p className="px-1 text-xs text-neutral-500">Todos estão no mapa. Solte um cartão aqui para tirá-lo.</p>
            ) : (
              <ul className="space-y-1.5 max-h-[28rem] overflow-y-auto">
                {semLugar.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onPointerDown={(ev) => pegar(ev, e.id, 'bandeja')}
                      // Clique sem arrastar (ou Enter): vai para o primeiro lugar livre
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') {
                          ev.preventDefault();
                          mover(e.id, lugarLivre(rascunho));
                        }
                      }}
                      title="Arraste para o mapa, ou clique para pôr no primeiro lugar livre"
                      className={`flex w-full flex-col rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-left shadow-sm cursor-grab touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 ${
                        arrasto?.id === e.id ? 'opacity-30' : ''
                      }`}
                    >
                      <CartaoMiolo e={e} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600" aria-label="Legenda">
        {(['OK', 'ATENCAO', 'PROBLEMA', 'SEM_COLETA'] as const).map((s) => (
          <li key={s} className="flex items-center gap-1.5">
            <Bolinha status={s} />
            {rotuloStatus[s].toLowerCase()}
          </li>
        ))}
      </ul>

      {/* O cartão acompanha o ponteiro durante o arrasto */}
      {arrasto && arrastado && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-50 flex flex-col justify-center rounded-lg border border-vr-500 bg-white px-2.5 shadow-card-hover"
          style={{
            left: arrasto.px - arrasto.dx,
            top: arrasto.py - arrasto.dy,
            width: arrasto.w,
            height: arrasto.h,
            transform: 'translate(-50%, -50%) rotate(-1.5deg)',
          }}
        >
          <CartaoMiolo e={arrastado} />
        </div>
      )}
    </div>
  );
}

function CartaoMiolo({ e }: { e: EquipamentoTi }) {
  return (
    <>
      <span className="flex items-center justify-between gap-1.5">
        <span className="truncate text-xs font-bold text-neutral-900">{e.nome}</span>
        <Bolinha status={e.status} />
      </span>
      <span className="truncate text-xs text-neutral-500">{e.usuario ?? 'sem usuário'}</span>
    </>
  );
}

/** Celular: no lugar do mapa, a lista agrupada por status (do mais grave para o OK). */
export function ListaPorStatus({ equipamentos, onAbrir }: { equipamentos: EquipamentoTi[]; onAbrir: (e: EquipamentoTi) => void }) {
  return (
    <div className="space-y-5">
      {statusEmOrdem.map((s) => {
        const grupo = equipamentos.filter((e) => e.status === s).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        if (grupo.length === 0) return null;
        return (
          <section key={s}>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-neutral-700">
              <Bolinha status={s} />
              {rotuloStatus[s]}
              <span className="font-normal text-neutral-500 tabular-nums">{grupo.length}</span>
            </h2>
            <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white">
              {grupo.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => onAbrir(e)}
                    className="flex w-full min-h-14 items-center gap-3 px-3 py-2.5 text-left hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-vr-500"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-neutral-900">{e.nome}</span>
                      <span className="block truncate text-xs text-neutral-500">
                        {e.usuario ?? 'sem usuário'}
                        {e.alertas[0] && ` · ${e.alertas[0].mensagem}`}
                      </span>
                    </span>
                    <Bolinha status={e.status} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
