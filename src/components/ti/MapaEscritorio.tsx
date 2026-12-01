import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, EllipsisVertical, Info, Pencil, Plus, SquareDashed, TriangleAlert, X } from 'lucide-react';
import { tiApi } from '../../api/ti';
import { mensagemErro } from '../../api/erro';
import { toast } from '../../stores/toastStore';
import { Button } from '../Button';
import { Modal } from '../Modal';
import type { DepartamentoRequest, DepartamentoTi, EquipamentoTi } from '../../types/ti';
import { pessoaDe, rotuloStatus, statusEmOrdem } from './comum';
import { Bolinha } from './Partes';

interface Props {
  equipamentos: EquipamentoTi[];
  departamentos: DepartamentoTi[];
  /** Ids que o card do resumo deixou em destaque; null = sem filtro. */
  destaque: Set<number> | null;
  selecionado: number | null;
  onAbrir: (e: EquipamentoTi) => void;
}

/** Arrasto de um retângulo (mover ou redimensionar) ou o desenho de um novo, no modo editar. */
type GestoDepto =
  | { tipo: 'mover' | 'redim'; id: number; inicio: DepartamentoTi; sx: number; sy: number; areaW: number; areaH: number }
  | { tipo: 'desenhar'; x0: number; y0: number; x1: number; y1: number };

/** Arrasto de um PC para outro departamento (fora do modo editar). */
interface GestoPc {
  id: number;
  sx: number;
  sy: number;
  px: number;
  py: number;
  w: number;
  h: number;
  /** Passou de 5 px: virou arrasto (o clique não abre a ficha). */
  andou: boolean;
}

const DEPTO_MIN = 8;
const SEM = 'sem';
const CARTAO_H = 46;

/** Cores dos departamentos (#RRGGBB, como o backend pede). */
const coresDepto = ['#F97316', '#8B5CF6', '#3B82F6', '#10B981', '#EC4899', '#14B8A6', '#F59E0B', '#64748B', '#EF4444'];
const COR_PADRAO = '#64748B';

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const arredondar = (v: number) => Math.round(v * 100) / 100;

function igual(a: DepartamentoTi, b: DepartamentoTi) {
  return a.nome === b.nome && a.cor === b.cor && a.x === b.x && a.y === b.y && a.largura === b.largura && a.altura === b.altura;
}

function corpo(d: DepartamentoTi): DepartamentoRequest {
  const x = arredondar(limitar(d.x, 0, 100 - DEPTO_MIN));
  const y = arredondar(limitar(d.y, 0, 100 - DEPTO_MIN));
  return {
    nome: d.nome.trim(),
    x,
    y,
    largura: arredondar(limitar(d.largura, DEPTO_MIN, 100 - x)),
    altura: arredondar(limitar(d.altura, DEPTO_MIN, 100 - y)),
    cor: d.cor,
  };
}

const porNome = (a: EquipamentoTi, b: EquipamentoTi) => a.nome.localeCompare(b.nome, 'pt-BR');

/**
 * Planta por departamentos: cada retângulo tem os PCs dele numa grade automática. O departamento do PC vem do
 * colaborador responsável; só o PC sem responsável pode ser arrastado (PUT .../departamento). No modo editar, os
 * retângulos se movem, mudam de tamanho, de nome e de cor.
 */
export function MapaEscritorio({ equipamentos, departamentos, destaque, selecionado, onAbrir }: Props) {
  const queryClient = useQueryClient();
  const [editando, setEditando] = useState(false);
  const [desenhando, setDesenhando] = useState(false);
  const [rascunho, setRascunho] = useState<DepartamentoTi[]>(departamentos);
  const [gesto, setGesto] = useState<GestoDepto | null>(null);
  const gestoRef = useRef<GestoDepto | null>(null);
  const [arrasto, setArrasto] = useState<GestoPc | null>(null);
  const arrastoRef = useRef<GestoPc | null>(null);
  const suprimirClique = useRef(false);
  const [alvo, setAlvo] = useState<string | null>(null);
  // Mudanças de departamento já pedidas, até a lista recarregar (o PC muda de lugar na hora)
  const [pendentes, setPendentes] = useState<Map<number, number | null>>(() => new Map());
  const [aviso, setAviso] = useState<{ pc: string; nome: string; colaboradorId: number | null | undefined; departamento: string | null } | null>(null);
  const [dialogo, setDialogo] = useState<{ depto: DepartamentoTi; nova: boolean } | null>(null);
  const [apagar, setApagar] = useState<DepartamentoTi | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const proximoId = useRef(-1);
  const areaRef = useRef<HTMLDivElement>(null);

  const visiveis = editando ? rascunho : departamentos;
  const deptoDe = (e: EquipamentoTi) => (pendentes.has(e.id) ? pendentes.get(e.id)! : (e.departamento?.id ?? null));
  const existentes = new Set(departamentos.map((d) => d.id));
  const pcsDe = (id: number) => equipamentos.filter((e) => deptoDe(e) === id).sort(porNome);
  const semDepto = equipamentos.filter((e) => {
    const d = deptoDe(e);
    return d == null || !existentes.has(d);
  }).sort(porNome);

  const salvar = useMutation({
    mutationFn: async () => {
      const atuais = new Map(departamentos.map((d) => [d.id, d]));
      for (const d of departamentos) if (!rascunho.some((r) => r.id === d.id)) await tiApi.apagarDepartamento(d.id);
      for (const d of rascunho) {
        if (d.id < 0) await tiApi.criarDepartamento(corpo(d));
        else if (!igual(atuais.get(d.id) ?? d, d)) await tiApi.atualizarDepartamento(d.id, corpo(d));
      }
    },
    onSuccess: () => {
      setEditando(false);
      setDesenhando(false);
      toast('Departamentos salvos');
    },
    onError: (e) => toast(mensagemErro(e, 'Erro ao salvar os departamentos'), 'erro'),
    // Mesmo com falha no meio, recarrega o que ficou gravado (apagar um departamento mexe nos bens)
    onSettled: () => {
      for (const k of ['departamentos', 'equipamentos', 'resumo', 'patrimonio', 'colaboradores', 'colaborador']) {
        queryClient.invalidateQueries({ queryKey: ['ti', k] });
      }
    },
  });

  const mover = useMutation({
    mutationFn: ({ pc, departamentoId }: { pc: EquipamentoTi; departamentoId: number | null }) =>
      tiApi.departamentoDoItem('computador', pc.id, departamentoId),
    onMutate: ({ pc, departamentoId }) => setPendentes((m) => new Map(m).set(pc.id, departamentoId)),
    onSuccess: (_r, { pc, departamentoId }) => {
      const nome = departamentos.find((d) => d.id === departamentoId)?.nome;
      toast(nome ? `${pc.nome} em ${nome}` : `${pc.nome} sem departamento`);
    },
    onError: (e, { pc }) => {
      setPendentes((m) => {
        const n = new Map(m);
        n.delete(pc.id);
        return n;
      });
      toast(mensagemErro(e, 'Erro ao mudar o departamento'), 'erro');
    },
    onSettled: async (_r, _e, { pc }) => {
      await Promise.all(['equipamentos', 'resumo', 'patrimonio'].map((k) => queryClient.invalidateQueries({ queryKey: ['ti', k] })));
      setPendentes((m) => {
        const n = new Map(m);
        n.delete(pc.id);
        return n;
      });
    },
  });

  const entrar = () => {
    setRascunho(departamentos);
    setEditando(true);
    setAviso(null);
  };
  const cancelar = () => {
    setRascunho(departamentos);
    setEditando(false);
    setDesenhando(false);
    setMenu(null);
  };

  // ---------- retângulos (modo editar) ----------
  const ativoDepto = gesto !== null;
  useEffect(() => {
    if (!ativoDepto) return;
    const aoMover = (ev: PointerEvent) => {
      const g = gestoRef.current;
      if (!g) return;
      if (g.tipo === 'desenhar') {
        const r = areaRef.current?.getBoundingClientRect();
        if (!r) return;
        const novo = {
          ...g,
          x1: limitar(((ev.clientX - r.left) / r.width) * 100, 0, 100),
          y1: limitar(((ev.clientY - r.top) / r.height) * 100, 0, 100),
        };
        gestoRef.current = novo;
        setGesto(novo);
        return;
      }
      const dx = ((ev.clientX - g.sx) / g.areaW) * 100;
      const dy = ((ev.clientY - g.sy) / g.areaH) * 100;
      const s = g.inicio;
      const nova =
        g.tipo === 'mover'
          ? { ...s, x: limitar(s.x + dx, 0, 100 - s.largura), y: limitar(s.y + dy, 0, 100 - s.altura) }
          : { ...s, largura: limitar(s.largura + dx, DEPTO_MIN, 100 - s.x), altura: limitar(s.altura + dy, DEPTO_MIN, 100 - s.y) };
      setRascunho((lista) => lista.map((x) => (x.id === g.id ? nova : x)));
    };
    const aoSoltar = () => {
      const g = gestoRef.current;
      gestoRef.current = null;
      setGesto(null);
      if (g?.tipo !== 'desenhar') return;
      const x = Math.min(g.x0, g.x1);
      const y = Math.min(g.y0, g.y1);
      const largura = Math.abs(g.x1 - g.x0);
      const altura = Math.abs(g.y1 - g.y0);
      setDesenhando(false);
      if (largura >= DEPTO_MIN && altura >= DEPTO_MIN) {
        const id = proximoId.current--;
        setDialogo({ nova: true, depto: { id, nome: '', x, y, largura, altura, cor: coresDepto[(-id - 1) % coresDepto.length] } });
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
  }, [ativoDepto]);

  const pegarDepto = (ev: ReactPointerEvent<HTMLElement>, d: DepartamentoTi, tipo: 'mover' | 'redim') => {
    if (!editando || desenhando || ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    const area = areaRef.current?.getBoundingClientRect();
    if (!area) return;
    setMenu(null);
    const g: GestoDepto = { tipo, id: d.id, inicio: d, sx: ev.clientX, sy: ev.clientY, areaW: area.width, areaH: area.height };
    gestoRef.current = g;
    setGesto(g);
  };

  const comecarDesenho = (ev: ReactPointerEvent<HTMLElement>) => {
    if (!desenhando || ev.button !== 0) return;
    ev.preventDefault();
    const r = areaRef.current?.getBoundingClientRect();
    if (!r) return;
    const x = limitar(((ev.clientX - r.left) / r.width) * 100, 0, 100);
    const y = limitar(((ev.clientY - r.top) / r.height) * 100, 0, 100);
    const g: GestoDepto = { tipo: 'desenhar', x0: x, y0: y, x1: x, y1: y };
    gestoRef.current = g;
    setGesto(g);
  };

  // ---------- PCs (fora do modo editar) ----------
  const ativoPc = arrasto !== null;
  useEffect(() => {
    if (!ativoPc) return;
    const zona = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest('[data-depto]') as HTMLElement | null)?.dataset.depto ?? null;
    const aoMover = (ev: PointerEvent) => {
      const g = arrastoRef.current;
      if (!g) return;
      const andou = g.andou || Math.abs(ev.clientX - g.sx) > 5 || Math.abs(ev.clientY - g.sy) > 5;
      if (andou && !g.andou) {
        // Com responsável o departamento vem do colaborador: avisa e não arrasta
        const pc = equipamentos.find((e) => e.id === g.id);
        if (pc?.responsavel?.nome) {
          setAviso({ pc: pc.nome, nome: pc.responsavel.nome, colaboradorId: pc.responsavel.colaboradorId, departamento: pc.departamento?.nome ?? null });
          suprimirClique.current = true;
          arrastoRef.current = null;
          setArrasto(null);
          return;
        }
        setAviso(null);
      }
      const novo = { ...g, px: ev.clientX, py: ev.clientY, andou };
      arrastoRef.current = novo;
      setArrasto(novo);
      if (andou) setAlvo(zona(ev.clientX, ev.clientY));
    };
    const aoSoltar = (ev: PointerEvent) => {
      const g = arrastoRef.current;
      arrastoRef.current = null;
      setArrasto(null);
      setAlvo(null);
      if (!g?.andou) return;
      suprimirClique.current = true;
      const z = ev.type === 'pointerup' ? zona(ev.clientX, ev.clientY) : null;
      const pc = equipamentos.find((e) => e.id === g.id);
      if (!z || !pc) return;
      const destino = z === SEM ? null : Number(z);
      if (destino !== deptoDe(pc)) mover.mutate({ pc, departamentoId: destino });
    };
    // Perto da borda de cima ou de baixo a página rola: "Sem departamento" fica abaixo da planta em notebook
    let quadro = 0;
    const rolar = () => {
      const g = arrastoRef.current;
      if (g?.andou) {
        const margem = 48;
        const v = g.py > window.innerHeight - margem ? 14 : g.py < margem ? -14 : 0;
        if (v) {
          window.scrollBy(0, v);
          setAlvo(zona(g.px, g.py));
        }
      }
      quadro = requestAnimationFrame(rolar);
    };
    quadro = requestAnimationFrame(rolar);
    window.addEventListener('pointermove', aoMover);
    window.addEventListener('pointerup', aoSoltar);
    window.addEventListener('pointercancel', aoSoltar);
    return () => {
      cancelAnimationFrame(quadro);
      window.removeEventListener('pointermove', aoMover);
      window.removeEventListener('pointerup', aoSoltar);
      window.removeEventListener('pointercancel', aoSoltar);
    };
    // equipamentos e pendentes podem mudar no meio do arrasto: o efeito lê pelos refs e pela lista atual
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativoPc]);

  const pegarPc = (ev: ReactPointerEvent<HTMLElement>, e: EquipamentoTi) => {
    if (editando || ev.button !== 0) return;
    const r = ev.currentTarget.getBoundingClientRect();
    suprimirClique.current = false;
    const g = { id: e.id, sx: ev.clientX, sy: ev.clientY, px: ev.clientX, py: ev.clientY, w: r.width, h: r.height, andou: false };
    arrastoRef.current = g;
    setArrasto(g);
  };
  const clicarPc = (e: EquipamentoTi) => {
    if (suprimirClique.current) {
      suprimirClique.current = false;
      return;
    }
    onAbrir(e);
  };

  const arrastado = arrasto?.andou ? equipamentos.find((e) => e.id === arrasto.id) : undefined;

  const cartao = (e: EquipamentoTi) => (
    <CartaoPc
      key={e.id}
      e={e}
      selecionado={selecionado === e.id}
      apagado={destaque !== null && !destaque.has(e.id)}
      arrastando={arrasto?.andou === true && arrasto.id === e.id}
      inerte={editando}
      onPointerDown={(ev) => pegarPc(ev, e)}
      onClick={() => clicarPc(e)}
    />
  );

  return (
    <div className="min-w-0">
      <div className="min-w-0 rounded-xl border border-neutral-200 bg-white p-4 shadow-card sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-semibold text-neutral-900">Mapa do escritório</h2>
            <p className="text-xs text-neutral-500">
              {desenhando
                ? 'Arraste na planta para desenhar o departamento.'
                : editando
                  ? 'Arraste os departamentos pelo título; o canto redimensiona. O menu ⋮ muda nome e cor.'
                  : 'Clique num PC para abrir a ficha · arraste um PC sem responsável para outro departamento'}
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
                Departamento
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
              Editar departamentos
            </Button>
          )}
        </div>

        {aviso && (
          <div role="status" className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="min-w-0 flex-1">
              <strong>{aviso.pc}</strong> é de <strong>{aviso.nome}</strong>: o departamento
              {aviso.departamento ? ` (${aviso.departamento})` : ''} vem do cadastro do colaborador.{' '}
              {aviso.colaboradorId ? (
                <Link to={`/ti/colaboradores?c=${aviso.colaboradorId}`} className="font-semibold text-vr-700 underline">
                  Mudar no cadastro de {aviso.nome.split(' ')[0]}
                </Link>
              ) : (
                'Mude no cadastro dele.'
              )}
            </p>
            <button
              type="button"
              onClick={() => setAviso(null)}
              aria-label="Fechar o aviso"
              className="-my-1 flex h-8 w-8 shrink-0 items-center justify-center rounded text-amber-800 hover:bg-amber-100"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* A planta tem largura mínima e rola dentro do card; a página não */}
        <div className="overflow-x-auto rounded-lg border border-neutral-200">
          <div
            ref={areaRef}
            onPointerDown={comecarDesenho}
            className={`relative h-[clamp(420px,64vh,640px)] min-w-[720px] select-none ${editando ? 'bg-vr-50/30' : 'bg-neutral-50'} ${
              desenhando ? 'cursor-crosshair touch-none' : ''
            }`}
            style={{
              backgroundImage:
                'linear-gradient(to right, rgb(0 0 0 / 0.035) 1px, transparent 1px), linear-gradient(to bottom, rgb(0 0 0 / 0.035) 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
          >
            {visiveis.map((d) => (
              <Departamento
                key={d.id}
                d={d}
                pcs={d.id > 0 ? pcsDe(d.id) : []}
                editando={editando && !desenhando}
                desenhando={desenhando}
                alvo={alvo === String(d.id)}
                menuAberto={menu === d.id}
                onMenu={(aberto) => setMenu(aberto ? d.id : null)}
                onPegar={(ev, tipo) => pegarDepto(ev, d, tipo)}
                onEditar={() => {
                  setMenu(null);
                  setDialogo({ depto: d, nova: false });
                }}
                onApagar={() => {
                  setMenu(null);
                  setApagar(d);
                }}
                cartao={cartao}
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

            {visiveis.length === 0 && !editando && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <p className="text-sm text-neutral-500">Nenhum departamento na planta ainda.</p>
                <Button size="sm" onClick={entrar}>
                  <SquareDashed size={14} aria-hidden="true" />
                  Desenhar os departamentos
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Os PCs sem departamento: também é onde se solta um PC para tirá-lo do departamento */}
        <section
          data-depto={SEM}
          aria-label="Sem departamento"
          className={`mt-3 rounded-lg border border-dashed p-3 transition-colors ${
            alvo === SEM ? 'border-vr-500 bg-vr-50' : 'border-neutral-300 bg-white'
          }`}
        >
          <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
            Sem departamento <span className="font-normal tabular-nums">{semDepto.length}</span>
          </h3>
          {semDepto.length === 0 ? (
            <p className="text-xs text-neutral-500">Todos os PCs estão num departamento. Solte um PC sem responsável aqui para tirá-lo.</p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-1.5">{semDepto.map(cartao)}</div>
          )}
        </section>

        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600" aria-label="Legenda">
          {(['OK', 'ATENCAO', 'PROBLEMA', 'SEM_COLETA'] as const).map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <Bolinha status={s} />
              {rotuloStatus[s].toLowerCase()}
            </li>
          ))}
        </ul>
      </div>

      {/* O cartão acompanha o ponteiro durante o arrasto */}
      {arrasto && arrastado && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-50 flex flex-col justify-center rounded-lg border border-vr-500 bg-white px-2.5 shadow-card-hover"
          style={{
            left: arrasto.px,
            top: arrasto.py,
            width: arrasto.w,
            height: arrasto.h,
            transform: 'translate(-50%, -50%) rotate(-1.5deg)',
          }}
        >
          <CartaoMiolo e={arrastado} />
        </div>
      )}

      {dialogo && (
        <DialogoDepartamento
          depto={dialogo.depto}
          nova={dialogo.nova}
          onCancelar={() => setDialogo(null)}
          onConfirmar={(d) => {
            setRascunho((lista) => (lista.some((s) => s.id === d.id) ? lista.map((s) => (s.id === d.id ? d : s)) : [...lista, d]));
            setDialogo(null);
          }}
        />
      )}
      {apagar && (
        <Modal title={`Apagar ${apagar.nome}?`} onClose={() => setApagar(null)}>
          <div className="space-y-4 p-4 sm:p-6">
            <p className="text-sm text-neutral-700">
              Os colaboradores de <strong>{apagar.nome}</strong> ficam sem departamento, e o departamento definido nos itens é apagado. Isso
              acontece ao clicar em Salvar.
            </p>
            <div className="acoes-modal flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setApagar(null)}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setRascunho((lista) => lista.filter((x) => x.id !== apagar.id));
                  setApagar(null);
                }}
              >
                Apagar
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function contagem(pcs: EquipamentoTi[]) {
  const problemas = pcs.filter((e) => e.status === 'PROBLEMA' || e.status === 'SEM_COLETA').length;
  const atencao = pcs.filter((e) => e.status === 'ATENCAO').length;
  return { problemas, atencao };
}

function Departamento({
  d,
  pcs,
  editando,
  desenhando,
  alvo,
  menuAberto,
  onMenu,
  onPegar,
  onEditar,
  onApagar,
  cartao,
}: {
  d: DepartamentoTi;
  pcs: EquipamentoTi[];
  editando: boolean;
  desenhando: boolean;
  /** Um PC está sendo arrastado por cima. */
  alvo: boolean;
  menuAberto: boolean;
  onMenu: (aberto: boolean) => void;
  onPegar: (ev: ReactPointerEvent<HTMLElement>, tipo: 'mover' | 'redim') => void;
  onEditar: () => void;
  onApagar: () => void;
  cartao: (e: EquipamentoTi) => ReactNode;
}) {
  const cor = d.cor ?? COR_PADRAO;
  const { problemas, atencao } = contagem(pcs);
  return (
    <section
      data-depto={d.id > 0 ? d.id : undefined}
      aria-label={`${d.nome}: ${pcs.length} ${pcs.length === 1 ? 'PC' : 'PCs'}`}
      className={`absolute flex flex-col rounded-lg border-2 transition-[box-shadow] ${editando ? 'border-dashed' : ''} ${
        desenhando ? 'pointer-events-none' : ''
      } ${alvo ? 'ring-4 ring-offset-0' : ''}`}
      style={{
        left: `${d.x}%`,
        top: `${d.y}%`,
        width: `${d.largura}%`,
        height: `${d.altura}%`,
        borderColor: alvo ? cor : `${cor}66`,
        backgroundColor: alvo ? `${cor}22` : `${cor}0D`,
        ['--tw-ring-color' as string]: `${cor}40`,
      }}
    >
      <header
        onPointerDown={editando ? (ev) => onPegar(ev, 'mover') : undefined}
        className={`flex min-w-0 shrink-0 items-center gap-1.5 py-1.5 pl-2.5 ${editando ? 'cursor-move touch-none pr-9' : 'pr-2'}`}
        title={editando ? 'Arraste para mover o departamento' : undefined}
      >
        <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: cor }} />
        <span className="truncate text-xs font-bold uppercase tracking-wide" style={{ color: cor }}>
          {d.nome}
        </span>
        <span className="shrink-0 text-xs font-medium tabular-nums text-neutral-500">· {pcs.length} {pcs.length === 1 ? 'PC' : 'PCs'}</span>
        <span className="ml-auto flex shrink-0 items-center gap-1">
          {/* Compactos: o nome do departamento tem a prioridade no cabeçalho */}
          {problemas > 0 && (
            <span
              className="inline-flex items-center gap-0.5 rounded-full bg-red-100 px-1.5 text-[11px] font-semibold leading-[1.125rem] text-red-700"
              title={`${problemas} com problema ou sem coleta`}
            >
              <TriangleAlert size={11} aria-hidden="true" />
              {problemas}
              <span className="sr-only">{problemas === 1 ? 'problema' : 'problemas'}</span>
            </span>
          )}
          {atencao > 0 && (
            <span
              className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold leading-[1.125rem] text-amber-800"
              title={`${atencao} em atenção`}
            >
              <CircleAlert size={11} aria-hidden="true" />
              {atencao}
              <span className="sr-only">em atenção</span>
            </span>
          )}
        </span>
      </header>

      {/* Grade automática; o que não cabe rola dentro do departamento */}
      <div className={`min-h-0 flex-1 overflow-y-auto px-2 pb-2 ${editando ? 'pointer-events-none opacity-60' : ''}`}>
        {pcs.length === 0 ? (
          <p className="px-0.5 text-xs text-neutral-400">Nenhum PC</p>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-1.5">{pcs.map(cartao)}</div>
        )}
      </div>

      {editando && (
        <>
          <div className="absolute right-0.5 top-0.5 z-20">
            <button
              type="button"
              onClick={() => onMenu(!menuAberto)}
              aria-label={`Opções de ${d.nome}`}
              aria-expanded={menuAberto}
              className="flex h-8 w-8 items-center justify-center rounded text-neutral-500 hover:bg-white/80 hover:text-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
            >
              <EllipsisVertical size={15} />
            </button>
            {menuAberto && (
              <div role="menu" className="absolute right-0 z-30 mt-1 w-40 rounded-lg border border-neutral-200 bg-white py-1 shadow-card-hover">
                <button type="button" role="menuitem" onClick={onEditar} className="block w-full px-3 py-2 text-left text-sm hover:bg-neutral-50">
                  Nome e cor
                </button>
                <button type="button" role="menuitem" onClick={onApagar} className="block w-full px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50">
                  Apagar
                </button>
              </div>
            )}
          </div>
          <span
            role="presentation"
            onPointerDown={(ev) => onPegar(ev, 'redim')}
            title="Arraste para redimensionar"
            className="absolute -bottom-1.5 -right-1.5 z-20 h-4 w-4 cursor-nwse-resize touch-none rounded-sm border-2 bg-white"
            style={{ borderColor: cor }}
          />
        </>
      )}
    </section>
  );
}

function CartaoPc({
  e,
  selecionado,
  apagado,
  arrastando,
  inerte,
  onPointerDown,
  onClick,
}: {
  e: EquipamentoTi;
  selecionado: boolean;
  apagado: boolean;
  arrastando: boolean;
  inerte: boolean;
  onPointerDown: (ev: ReactPointerEvent<HTMLElement>) => void;
  onClick: () => void;
}) {
  const pessoa = pessoaDe(e);
  return (
    <button
      type="button"
      data-mesa={e.id}
      onPointerDown={onPointerDown}
      onClick={onClick}
      tabIndex={inerte ? -1 : 0}
      aria-label={`${e.nome}, ${pessoa ? `${pessoa.nome}${pessoa.logado ? ' (logado)' : ''}` : 'sem responsável'}: ${rotuloStatus[e.status]}`}
      title={e.responsavel?.nome ? undefined : 'Sem responsável: arraste para outro departamento'}
      className={`flex min-w-0 flex-col justify-center rounded-md border bg-white px-2 text-left shadow-sm transition-[opacity,box-shadow] hover:border-vr-300 hover:shadow-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 ${
        selecionado ? 'border-vr-500 ring-2 ring-vr-500' : 'border-neutral-200'
      } ${apagado ? 'opacity-25' : ''} ${arrastando ? 'opacity-30' : ''} ${e.responsavel?.nome ? '' : 'cursor-grab'}`}
      style={{ height: CARTAO_H }}
    >
      <CartaoMiolo e={e} />
    </button>
  );
}

function DialogoDepartamento({
  depto,
  nova,
  onCancelar,
  onConfirmar,
}: {
  depto: DepartamentoTi;
  nova: boolean;
  onCancelar: () => void;
  onConfirmar: (d: DepartamentoTi) => void;
}) {
  const id = useId();
  const [nome, setNome] = useState(depto.nome);
  const [cor, setCor] = useState(depto.cor ?? COR_PADRAO);
  const valido = nome.trim().length > 0;
  return (
    <Modal title={nova ? 'Novo departamento' : 'Editar departamento'} onClose={onCancelar}>
      <form
        className="space-y-4 p-4 sm:p-6"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (valido) onConfirmar({ ...depto, nome: nome.trim(), cor });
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
            {coresDepto.map((c) => (
              <label key={c} className="cursor-pointer">
                <input type="radio" name={`${id}-cor`} value={c} checked={cor === c} onChange={() => setCor(c)} className="peer sr-only" />
                <span
                  aria-label={c}
                  className="flex h-11 w-11 items-center justify-center rounded-lg border-2 border-transparent peer-checked:border-neutral-900 peer-focus-visible:ring-2 peer-focus-visible:ring-vr-500"
                  style={{ backgroundColor: `${c}26` }}
                >
                  <span className="h-4 w-4 rounded-full" style={{ backgroundColor: c }} />
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="acoes-modal flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onCancelar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={!valido}>
            <SquareDashed size={14} aria-hidden="true" />
            {nova ? 'Criar departamento' : 'Aplicar'}
          </Button>
        </div>
        <p className="text-xs text-neutral-500">O departamento é gravado ao clicar em Salvar.</p>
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
        const grupo = equipamentos.filter((e) => e.status === s).sort(porNome);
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
                          {e.departamento && <span className="font-normal text-neutral-500"> · {e.departamento.nome}</span>}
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
