import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { EllipsisVertical, Move, Pencil, Plus, SquareDashed } from 'lucide-react';
import { tiApi } from '../../api/ti';
import { mensagemErro } from '../../api/erro';
import { toast } from '../../stores/toastStore';
import { Button } from '../Button';
import { Modal } from '../Modal';
import type { EquipamentoTi, MesaTi, SalaRequest, SalaTi } from '../../types/ti';
import { chavesTi, pessoaDe, rotuloStatus, statusEmOrdem } from './comum';
import { Bolinha } from './Partes';

interface Props {
  equipamentos: EquipamentoTi[];
  mesas: MesaTi[];
  salas: SalaTi[];
  /** Ids que o card do resumo deixou em destaque; null = sem filtro. */
  destaque: Set<number> | null;
  selecionado: number | null;
  onAbrir: (e: EquipamentoTi) => void;
  /** Coluna de ~420px à direita (a ficha aberta, no desktop). Sem ela o mapa usa a largura toda. */
  lateral?: ReactNode;
}

type Ponto = { x: number; y: number };
type Posicoes = Map<number, Ponto>;

/** Um arrasto em andamento: mesa, sala (mover ou redimensionar) ou o retângulo de uma sala nova. */
type Gesto =
  | {
      tipo: 'mesa';
      id: number;
      origem: 'mapa' | 'bandeja';
      /** Distância do ponteiro ao centro do cartão, para ele não "pular" ao pegar. */
      dx: number;
      dy: number;
      w: number;
      h: number;
      px: number;
      py: number;
      /** Onde o ponteiro desceu: sem sair do lugar, um clique na bandeja coloca no primeiro lugar livre. */
      sx: number;
      sy: number;
    }
  | { tipo: 'sala-mover' | 'sala-redim'; id: number; inicio: SalaTi; sx: number; sy: number; areaW: number; areaH: number }
  | { tipo: 'desenhar'; x0: number; y0: number; x1: number; y1: number };

// Cartão de mesa: largura entre 112 e 152 px (13% da planta), altura fixa; legível em qualquer largura.
// A posição salva é o centro do cartão, em % da planta.
const CARTAO_MIN = 112;
const CARTAO_MAX = 152;
const CARTAO_PCT = 13;
const CARTAO_H = 46;
const SALA_MIN = 4;

/** Cores suaves para as salas (#RRGGBB, como o backend pede). */
const coresSala = ['#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#14B8A6', '#64748B', '#EF4444'];
const COR_PADRAO = '#64748B';

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const arredondar = (v: number) => Math.round(v * 100) / 100;

function larguraCartao(areaW: number) {
  return limitar((areaW * CARTAO_PCT) / 100, CARTAO_MIN, CARTAO_MAX);
}

function comPosicao(r: Posicoes, id: number, p: Ponto | null): Posicoes {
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
  for (let y = 10; y <= 90; y += 12) {
    for (let x = 9; x <= 91; x += 14) {
      if (!pontos.some((p) => Math.abs(p.x - x) < 13 && Math.abs(p.y - y) < 11)) return { x, y };
    }
  }
  return { x: 50, y: 50 };
}

function igualSala(a: SalaTi, b: SalaTi) {
  return a.nome === b.nome && a.cor === b.cor && a.x === b.x && a.y === b.y && a.largura === b.largura && a.altura === b.altura;
}

function corpoSala(s: SalaTi): SalaRequest {
  const x = arredondar(limitar(s.x, 0, 100 - SALA_MIN));
  const y = arredondar(limitar(s.y, 0, 100 - SALA_MIN));
  return {
    nome: s.nome.trim(),
    x,
    y,
    largura: arredondar(limitar(s.largura, SALA_MIN, 100 - x)),
    altura: arredondar(limitar(s.altura, SALA_MIN, 100 - y)),
    cor: s.cor,
  };
}

/** Planta do escritório: salas por baixo, mesas por cima. Só se move no modo editar. */
export function MapaEscritorio({ equipamentos, mesas, salas, destaque, selecionado, onAbrir, lateral }: Props) {
  const queryClient = useQueryClient();
  const [editando, setEditando] = useState(false);
  const [desenhando, setDesenhando] = useState(false);
  const [rascunho, setRascunho] = useState<Posicoes>(() => paraMapa(mesas));
  const [rascunhoSalas, setRascunhoSalas] = useState<SalaTi[]>(salas);
  const [gesto, setGesto] = useState<Gesto | null>(null);
  const gestoRef = useRef<Gesto | null>(null);
  const [dialogo, setDialogo] = useState<{ sala: SalaTi; nova: boolean } | null>(null);
  const [menuSala, setMenuSala] = useState<number | null>(null);
  const proximoId = useRef(-1);
  const areaRef = useRef<HTMLDivElement>(null);
  const bandejaRef = useRef<HTMLDivElement>(null);

  const ids = new Set(equipamentos.map((e) => e.id));

  const salvar = useMutation({
    // Salas primeiro (a sala de cada PC sai da posição da mesa), depois o mapa inteiro
    mutationFn: async () => {
      const atuais = new Map(salas.map((s) => [s.id, s]));
      for (const s of salas) if (!rascunhoSalas.some((r) => r.id === s.id)) await tiApi.apagarSala(s.id);
      for (const s of rascunhoSalas) {
        if (s.id < 0) await tiApi.criarSala(corpoSala(s));
        else if (!igualSala(atuais.get(s.id) ?? s, s)) await tiApi.atualizarSala(s.id, corpoSala(s));
      }
      const lista = [...rascunho.entries()]
        .filter(([id]) => ids.has(id))
        .map(([glpiId, p]) => ({ glpiId, x: arredondar(p.x), y: arredondar(p.y) }));
      return tiApi.salvarMapa(lista);
    },
    onSuccess: (salvo) => {
      queryClient.setQueryData(chavesTi.mapa, salvo);
      setEditando(false);
      setDesenhando(false);
      toast('Mapa salvo');
    },
    onError: (e) => toast(mensagemErro(e, 'Erro ao salvar o mapa'), 'erro'),
    // Mesmo com falha no meio, recarrega o que ficou gravado
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: chavesTi.salas });
      queryClient.invalidateQueries({ queryKey: chavesTi.mapa });
      queryClient.invalidateQueries({ queryKey: chavesTi.equipamentos });
      queryClient.invalidateQueries({ queryKey: chavesTi.resumo });
    },
  });

  // Fora do modo editar vale o que está salvo; mesa de PC que saiu do GLPI não aparece
  const posicoes = editando ? rascunho : paraMapa(mesas);
  const salasVisiveis = editando ? rascunhoSalas : salas;
  const noMapa = equipamentos.filter((e) => posicoes.has(e.id));
  const semLugar = equipamentos.filter((e) => !posicoes.has(e.id)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  const entrar = () => {
    setRascunho(paraMapa(mesas));
    setRascunhoSalas(salas);
    setEditando(true);
  };
  const cancelar = () => {
    setRascunho(paraMapa(mesas));
    setRascunhoSalas(salas);
    setEditando(false);
    setDesenhando(false);
    setMenuSala(null);
  };
  const mover = (id: number, p: Ponto | null) => setRascunho((r) => comPosicao(r, id, p));

  const iniciar = (g: Gesto) => {
    gestoRef.current = g;
    setGesto(g);
  };

  // Arrasto com pointer events: mouse e toque; o cartão (ou a sala) acompanha o ponteiro
  const ativo = gesto !== null;
  useEffect(() => {
    if (!ativo) return;
    const pct = (ev: PointerEvent) => {
      const r = areaRef.current?.getBoundingClientRect();
      if (!r) return null;
      return {
        x: limitar(((ev.clientX - r.left) / r.width) * 100, 0, 100),
        y: limitar(((ev.clientY - r.top) / r.height) * 100, 0, 100),
      };
    };
    const aoMover = (ev: PointerEvent) => {
      const g = gestoRef.current;
      if (!g) return;
      if (g.tipo === 'mesa') {
        const novo = { ...g, px: ev.clientX, py: ev.clientY };
        gestoRef.current = novo;
        setGesto(novo);
      } else if (g.tipo === 'desenhar') {
        const p = pct(ev);
        if (!p) return;
        const novo = { ...g, x1: p.x, y1: p.y };
        gestoRef.current = novo;
        setGesto(novo);
      } else {
        const dx = ((ev.clientX - g.sx) / g.areaW) * 100;
        const dy = ((ev.clientY - g.sy) / g.areaH) * 100;
        const s = g.inicio;
        const nova =
          g.tipo === 'sala-mover'
            ? { ...s, x: limitar(s.x + dx, 0, 100 - s.largura), y: limitar(s.y + dy, 0, 100 - s.altura) }
            : { ...s, largura: limitar(s.largura + dx, SALA_MIN, 100 - s.x), altura: limitar(s.altura + dy, SALA_MIN, 100 - s.y) };
        setRascunhoSalas((lista) => lista.map((x) => (x.id === g.id ? nova : x)));
      }
    };
    const aoSoltar = (ev: PointerEvent) => {
      const g = gestoRef.current;
      gestoRef.current = null;
      setGesto(null);
      if (!g) return;
      if (g.tipo === 'desenhar') {
        const x = Math.min(g.x0, g.x1);
        const y = Math.min(g.y0, g.y1);
        const largura = Math.abs(g.x1 - g.x0);
        const altura = Math.abs(g.y1 - g.y0);
        setDesenhando(false);
        if (largura >= SALA_MIN && altura >= SALA_MIN) {
          const id = proximoId.current--;
          setDialogo({ nova: true, sala: { id, nome: '', x, y, largura, altura, cor: coresSala[(-id - 1) % coresSala.length] } });
        }
        return;
      }
      if (g.tipo !== 'mesa') return;
      const area = areaRef.current?.getBoundingClientRect();
      const bandeja = bandejaRef.current?.getBoundingClientRect();
      const dentro = (r: DOMRect | undefined) =>
        !!r && ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
      const parado = Math.abs(ev.clientX - g.sx) < 4 && Math.abs(ev.clientY - g.sy) < 4;
      if (g.origem === 'bandeja' && parado) {
        setRascunho((r) => comPosicao(r, g.id, lugarLivre(r)));
      } else if (dentro(area) && area) {
        const meiaW = (larguraCartao(area.width) / 2 / area.width) * 100;
        const meiaH = (CARTAO_H / 2 / area.height) * 100;
        const x = limitar(((ev.clientX - g.dx - area.left) / area.width) * 100, meiaW, 100 - meiaW);
        const y = limitar(((ev.clientY - g.dy - area.top) / area.height) * 100, meiaH, 100 - meiaH);
        setRascunho((r) => comPosicao(r, g.id, { x, y }));
      } else if (dentro(bandeja) && g.origem === 'mapa') {
        setRascunho((r) => comPosicao(r, g.id, null));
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

  const pegarMesa = (ev: ReactPointerEvent<HTMLElement>, id: number, origem: 'mapa' | 'bandeja') => {
    if (!editando || desenhando || ev.button !== 0) return;
    ev.preventDefault();
    const r = ev.currentTarget.getBoundingClientRect();
    const area = areaRef.current?.getBoundingClientRect();
    // Da bandeja o cartão sai centrado no ponteiro e já do tamanho que terá no mapa
    const daBandeja = origem === 'bandeja';
    iniciar({
      tipo: 'mesa',
      id,
      origem,
      dx: daBandeja ? 0 : ev.clientX - (r.left + r.width / 2),
      dy: daBandeja ? 0 : ev.clientY - (r.top + r.height / 2),
      w: daBandeja && area ? larguraCartao(area.width) : r.width,
      h: daBandeja ? CARTAO_H : r.height,
      px: ev.clientX,
      py: ev.clientY,
      sx: ev.clientX,
      sy: ev.clientY,
    });
  };

  const pegarSala = (ev: ReactPointerEvent<HTMLElement>, sala: SalaTi, tipo: 'sala-mover' | 'sala-redim') => {
    if (!editando || desenhando || ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    const area = areaRef.current?.getBoundingClientRect();
    if (!area) return;
    setMenuSala(null);
    iniciar({ tipo, id: sala.id, inicio: sala, sx: ev.clientX, sy: ev.clientY, areaW: area.width, areaH: area.height });
  };

  const comecarDesenho = (ev: ReactPointerEvent<HTMLElement>) => {
    if (!desenhando || ev.button !== 0) return;
    ev.preventDefault();
    const r = areaRef.current?.getBoundingClientRect();
    if (!r) return;
    const x = limitar(((ev.clientX - r.left) / r.width) * 100, 0, 100);
    const y = limitar(((ev.clientY - r.top) / r.height) * 100, 0, 100);
    iniciar({ tipo: 'desenhar', x0: x, y0: y, x1: x, y1: y });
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
      mover(id, { x: limitar(p.x + dx, 5, 95), y: limitar(p.y + dy, 4, 96) });
    } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
      ev.preventDefault();
      mover(id, null);
    }
  };

  const confirmarDialogo = (sala: SalaTi) => {
    setRascunhoSalas((lista) => (lista.some((s) => s.id === sala.id) ? lista.map((s) => (s.id === sala.id ? sala : s)) : [...lista, sala]));
    setDialogo(null);
  };

  // Com a ficha ao lado a planta rola dentro do card: leva a mesa escolhida para a vista
  useEffect(() => {
    if (selecionado == null) return;
    areaRef.current
      ?.querySelector(`[data-mesa="${selecionado}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [selecionado, lateral]);

  const comLateral = !!lateral && !editando;
  const arrastado = gesto?.tipo === 'mesa' ? equipamentos.find((e) => e.id === gesto.id) : undefined;
  const largura = `clamp(${CARTAO_MIN}px, ${CARTAO_PCT}%, ${CARTAO_MAX}px)`;

  return (
    <div className={`min-w-0 ${comLateral ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_420px] xl:items-start xl:gap-4' : ''}`}>
      <div className="min-w-0 rounded-xl border border-neutral-200 bg-white p-4 shadow-card sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-semibold text-neutral-900">Mapa do escritório</h2>
            <p className="text-xs text-neutral-500">
              {desenhando
                ? 'Arraste na planta para desenhar a sala.'
                : editando
                  ? 'Arraste as mesas e as salas (pelo título; o canto redimensiona). Setas movem a mesa, Delete tira do mapa.'
                  : semLugar.length > 0
                    ? `${semLugar.length} sem lugar no mapa · clique numa mesa para abrir a ficha`
                    : 'Clique numa mesa para abrir a ficha'}
            </p>
          </div>
          {editando ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDesenhando((d) => !d)}
                aria-pressed={desenhando}
                className={desenhando ? 'border-vr-500 text-vr-700' : ''}
              >
                <Plus size={14} aria-hidden="true" />
                Sala
              </Button>
              <Button variant="secondary" size="sm" onClick={cancelar} disabled={salvar.isPending}>
                Cancelar
              </Button>
              <Button size="sm" onClick={() => salvar.mutate()} loading={salvar.isPending}>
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

        {/* A planta tem largura mínima e rola dentro do card; a página não */}
        <div className="overflow-x-auto rounded-lg border border-neutral-200">
          <div
            ref={areaRef}
            onPointerDown={comecarDesenho}
            className={`relative h-[clamp(360px,58vh,560px)] min-w-[720px] select-none ${editando ? 'bg-vr-50/30' : 'bg-neutral-50'} ${
              desenhando ? 'cursor-crosshair touch-none' : ''
            }`}
            style={{
              backgroundImage:
                'linear-gradient(to right, rgb(0 0 0 / 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgb(0 0 0 / 0.04) 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
          >
            {salasVisiveis.map((s) => (
              <Sala
                key={s.id}
                sala={s}
                editando={editando && !desenhando}
                menuAberto={menuSala === s.id}
                onMenu={(aberto) => setMenuSala(aberto ? s.id : null)}
                onPegar={(ev, tipo) => pegarSala(ev, s, tipo)}
                onEditar={() => {
                  setMenuSala(null);
                  setDialogo({ sala: s, nova: false });
                }}
                onApagar={() => {
                  setMenuSala(null);
                  setRascunhoSalas((lista) => lista.filter((x) => x.id !== s.id));
                }}
              />
            ))}

            {gesto?.tipo === 'desenhar' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute rounded-md border-2 border-dashed border-vr-500 bg-vr-500/10"
                style={{
                  left: `${Math.min(gesto.x0, gesto.x1)}%`,
                  top: `${Math.min(gesto.y0, gesto.y1)}%`,
                  width: `${Math.abs(gesto.x1 - gesto.x0)}%`,
                  height: `${Math.abs(gesto.y1 - gesto.y0)}%`,
                }}
              />
            )}

            {noMapa.length === 0 && salasVisiveis.length === 0 && !editando && (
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
              const sendoArrastado = gesto?.tipo === 'mesa' && gesto.id === e.id;
              const classe = `absolute z-10 flex flex-col justify-center rounded-lg border bg-white px-2.5 text-left shadow-sm transition-[opacity,box-shadow] ${
                selecionado === e.id ? 'border-vr-500 ring-2 ring-vr-500' : 'border-neutral-200'
              } ${apagado ? 'opacity-25' : ''} ${sendoArrastado ? 'opacity-30' : ''} ${desenhando ? 'pointer-events-none' : ''}`;
              const estilo = { left: `${p.x}%`, top: `${p.y}%`, width: largura, height: CARTAO_H, transform: 'translate(-50%, -50%)' };
              const pessoa = pessoaDe(e);
              return editando ? (
                <div
                  key={e.id}
                  data-mesa={e.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${e.nome}: arraste para mover`}
                  onPointerDown={(ev) => pegarMesa(ev, e.id, 'mapa')}
                  onKeyDown={(ev) => teclado(ev, e.id)}
                  className={`${classe} cursor-grab touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500`}
                  style={estilo}
                >
                  <CartaoMiolo e={e} />
                </div>
              ) : (
                <button
                  key={e.id}
                  data-mesa={e.id}
                  type="button"
                  onClick={() => onAbrir(e)}
                  aria-label={`${e.nome}, ${pessoa ? `${pessoa.nome}${pessoa.logado ? ' (logado)' : ''}` : 'sem responsável'}: ${rotuloStatus[e.status]}`}
                  className={`${classe} hover:border-vr-300 hover:shadow-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500`}
                  style={estilo}
                >
                  <CartaoMiolo e={e} />
                </button>
              );
            })}
          </div>
        </div>

        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600" aria-label="Legenda">
          {(['OK', 'ATENCAO', 'PROBLEMA', 'SEM_COLETA'] as const).map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <Bolinha status={s} />
              {rotuloStatus[s].toLowerCase()}
            </li>
          ))}
        </ul>
      </div>

      {/* No modo editar a bandeja fica embaixo e o mapa usa a largura toda */}
      {editando && (
          <div
            ref={bandejaRef}
            className={`mt-4 rounded-xl border border-dashed p-3 ${
              gesto?.tipo === 'mesa' && gesto.origem === 'mapa' ? 'border-vr-400 bg-vr-50' : 'border-neutral-300 bg-white'
            }`}
          >
            <p className="pb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
              Sem lugar no mapa <span className="font-normal tabular-nums">{semLugar.length}</span>
            </p>
            {semLugar.length === 0 ? (
              <p className="text-xs text-neutral-500">Todos estão no mapa. Solte uma mesa aqui para tirá-la.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
                {semLugar.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onPointerDown={(ev) => pegarMesa(ev, e.id, 'bandeja')}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') {
                          ev.preventDefault();
                          mover(e.id, lugarLivre(rascunho));
                        }
                      }}
                      title="Arraste para o mapa, ou clique para pôr no primeiro lugar livre"
                      className={`flex w-full touch-none select-none flex-col rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-left shadow-sm cursor-grab focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 ${
                        gesto?.tipo === 'mesa' && gesto.id === e.id ? 'opacity-30' : ''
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

      {comLateral && (
        <aside className="hidden min-w-0 xl:sticky xl:top-4 xl:block xl:max-h-[calc(100dvh-2rem)] xl:overflow-y-auto">{lateral}</aside>
      )}

      {/* O cartão acompanha o ponteiro durante o arrasto */}
      {gesto?.tipo === 'mesa' && arrastado && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-50 flex flex-col justify-center rounded-lg border border-vr-500 bg-white px-2.5 shadow-card-hover"
          style={{
            left: gesto.px - gesto.dx,
            top: gesto.py - gesto.dy,
            width: gesto.w,
            height: gesto.h,
            transform: 'translate(-50%, -50%) rotate(-1.5deg)',
          }}
        >
          <CartaoMiolo e={arrastado} />
        </div>
      )}

      {dialogo && (
        <DialogoSala
          sala={dialogo.sala}
          nova={dialogo.nova}
          onCancelar={() => setDialogo(null)}
          onConfirmar={confirmarDialogo}
        />
      )}
    </div>
  );
}

function Sala({
  sala,
  editando,
  menuAberto,
  onMenu,
  onPegar,
  onEditar,
  onApagar,
}: {
  sala: SalaTi;
  editando: boolean;
  menuAberto: boolean;
  onMenu: (aberto: boolean) => void;
  onPegar: (ev: ReactPointerEvent<HTMLElement>, tipo: 'sala-mover' | 'sala-redim') => void;
  onEditar: () => void;
  onApagar: () => void;
}) {
  const cor = sala.cor ?? COR_PADRAO;
  return (
    <div
      className="absolute rounded-md border-2 border-dashed"
      style={{
        left: `${sala.x}%`,
        top: `${sala.y}%`,
        width: `${sala.largura}%`,
        height: `${sala.altura}%`,
        borderColor: `${cor}80`,
        backgroundColor: `${cor}12`,
      }}
    >
      <div
        onPointerDown={editando ? (ev) => onPegar(ev, 'sala-mover') : undefined}
        className={`flex max-w-full items-center gap-1.5 px-2 pt-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-600 ${
          editando ? 'cursor-move touch-none' : ''
        }`}
        title={editando ? 'Arraste para mover a sala' : undefined}
      >
        <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: cor }} />
        <span className="truncate">{sala.nome}</span>
      </div>

      {editando && (
        <>
          <div className="absolute right-0.5 top-0.5 z-20">
            <button
              type="button"
              onClick={() => onMenu(!menuAberto)}
              aria-label={`Opções da sala ${sala.nome}`}
              aria-expanded={menuAberto}
              className="flex h-7 w-7 items-center justify-center rounded text-neutral-500 hover:bg-white/80 hover:text-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
            >
              <EllipsisVertical size={15} />
            </button>
            {menuAberto && (
              <div role="menu" className="absolute right-0 z-30 mt-1 w-32 rounded-lg border border-neutral-200 bg-white py-1 shadow-card-hover">
                <button type="button" role="menuitem" onClick={onEditar} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-neutral-50">
                  Editar
                </button>
                <button type="button" role="menuitem" onClick={onApagar} className="block w-full px-3 py-1.5 text-left text-sm text-red-700 hover:bg-red-50">
                  Apagar
                </button>
              </div>
            )}
          </div>
          <span
            role="presentation"
            onPointerDown={(ev) => onPegar(ev, 'sala-redim')}
            title="Arraste para redimensionar"
            className="absolute -bottom-1 -right-1 z-20 h-4 w-4 cursor-nwse-resize touch-none rounded-sm border-2 bg-white"
            style={{ borderColor: cor }}
          />
        </>
      )}
    </div>
  );
}

function DialogoSala({
  sala,
  nova,
  onCancelar,
  onConfirmar,
}: {
  sala: SalaTi;
  nova: boolean;
  onCancelar: () => void;
  onConfirmar: (s: SalaTi) => void;
}) {
  const id = useId();
  const [nome, setNome] = useState(sala.nome);
  const [cor, setCor] = useState(sala.cor ?? COR_PADRAO);
  const valido = nome.trim().length > 0;
  return (
    <Modal title={nova ? 'Nova sala' : 'Editar sala'} onClose={onCancelar}>
      <form
        className="space-y-4 p-4 sm:p-6"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (valido) onConfirmar({ ...sala, nome: nome.trim(), cor });
        }}
      >
        <div>
          <label htmlFor={`${id}-nome`} className="mb-1 block text-sm font-medium text-neutral-700">
            Nome
          </label>
          <input
            id={`${id}-nome`}
            autoFocus
            value={nome}
            maxLength={80}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex.: Suporte"
            className="w-full min-h-11 rounded-lg border border-neutral-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-vr-500"
          />
        </div>
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-neutral-700">Cor</legend>
          <div className="flex flex-wrap gap-2">
            {coresSala.map((c) => (
              <label key={c} className="cursor-pointer">
                <input type="radio" name={`${id}-cor`} value={c} checked={cor === c} onChange={() => setCor(c)} className="peer sr-only" />
                <span
                  aria-label={c}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-transparent peer-checked:border-neutral-900 peer-focus-visible:ring-2 peer-focus-visible:ring-vr-500"
                  style={{ backgroundColor: `${c}26` }}
                >
                  <span className="h-4 w-4 rounded-full" style={{ backgroundColor: c }} />
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onCancelar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={!valido}>
            <SquareDashed size={14} aria-hidden="true" />
            {nova ? 'Criar sala' : 'Aplicar'}
          </Button>
        </div>
        <p className="text-xs text-neutral-500">A sala é gravada junto com o mapa, ao clicar em Salvar.</p>
      </form>
    </Modal>
  );
}

function CartaoMiolo({ e }: { e: EquipamentoTi }) {
  const pessoa = pessoaDe(e);
  return (
    <>
      <span className="flex items-center justify-between gap-1.5">
        <span className="truncate text-xs font-bold text-neutral-900">{e.nome}</span>
        <Bolinha status={e.status} />
      </span>
      <span className={`truncate text-xs ${pessoa && !pessoa.logado ? 'text-neutral-600' : 'text-neutral-400'}`}>
        {pessoa ? `${pessoa.nome}${pessoa.logado ? ' (logado)' : ''}` : 'sem responsável'}
      </span>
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
              <span className="font-normal tabular-nums text-neutral-500">{grupo.length}</span>
            </h2>
            <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white">
              {grupo.map((e) => {
                const pessoa = pessoaDe(e);
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => onAbrir(e)}
                      className="flex w-full min-h-14 items-center gap-3 px-3 py-2.5 text-left hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-vr-500"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-neutral-900">
                          {e.nome}
                          {e.sala && <span className="font-normal text-neutral-500"> · {e.sala.nome}</span>}
                        </span>
                        <span className="block truncate text-xs text-neutral-500">
                          {pessoa ? `${pessoa.nome}${pessoa.logado ? ' (logado)' : ''}` : 'sem responsável'}
                          {e.alertas[0] && ` · ${e.alertas[0].mensagem}`}
                        </span>
                      </span>
                      <Bolinha status={e.status} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
