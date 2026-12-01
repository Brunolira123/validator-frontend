import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AppWindow,
  Battery,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Cpu,
  Gpu,
  HardDrive,
  Lock,
  LockOpen,
  MemoryStick,
  Monitor,
  Pencil,
  Search,
  ShieldCheck,
  Tag,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { tiApi } from '../../api/ti';
import { formatarData } from '../../labels';
import type { EquipamentoTi, FichaEquipamentoTi, StatusEquipamento, TipoEventoTi, VolumeTi } from '../../types/ti';
import {
  chavesTi,
  formatarColeta,
  formatarMb,
  formatarMoeda,
  GRUPO_ACESSO_REMOTO,
  GRUPO_OUTROS,
  IDADE_TROCA,
  normalizar,
  origemIdadeTexto,
  pessoaDe,
  retryTi,
  rotuloIdade,
  rotuloStatus,
  seloStatus,
  STALE_TI,
} from './comum';
import { BotaoEtiqueta, BotaoTermo } from './Documentos';
import { EditarPatrimonio } from './EditarPatrimonio';
import { alvoDaFicha } from './patrimonioForm';
import { AbaPerifericos } from './Perifericos';
import { BarraUso, Bolinha, Carregando, ErroTi, FaixaGlpiFora, IconeGrupo, NomeDepartamento, NomeResponsavel, UltimaColeta } from './Partes';
import { documentoTexto } from './documento';

interface Props {
  /** O item da lista: o cabeçalho aparece na hora, enquanto a ficha carrega. */
  equipamento: EquipamentoTi | null;
  onClose: () => void;
}

/**
 * Ficha num modal grande e centralizado (até 1100px e 90% da altura, rolagem interna); tela cheia no celular.
 * Portal para o body: quem abre (mapa, tabela) não prende o modal no seu contexto de empilhamento.
 */
export function FichaEquipamento({ equipamento, onClose }: Props) {
  if (!equipamento) return null;
  // key: trocar de PC zera a aba, a busca e o "mostrar do sistema"
  return createPortal(<FichaModal key={equipamento.id} resumo={equipamento} onClose={onClose} />, document.body);
}

function FichaModal({ resumo, onClose }: { resumo: EquipamentoTi; onClose: () => void }) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    // Fase de bolha: o editor e as confirmações abertos por cima pegam o Esc na captura e param a propagação
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', esc);
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', esc);
      document.body.style.overflow = overflowAnterior;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center sm:p-4">
      <div className="absolute inset-0 bg-neutral-950/50 animate-fade-in" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Ficha de ${resumo.nome}`}
        className="relative flex h-dvh w-full flex-col bg-white pt-safe shadow-2xl motion-safe:animate-slide-up sm:h-[90vh] sm:pt-0 sm:max-w-[1100px] sm:rounded-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar a ficha"
          className="absolute right-2 top-[calc(env(safe-area-inset-top)+0.5rem)] z-10 flex h-11 w-11 items-center justify-center rounded-lg bg-white/90 text-neutral-400 hover:bg-neutral-50 hover:text-neutral-600 sm:right-3 sm:top-3"
        >
          <X size={20} />
        </button>
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
          <FichaConteudo resumo={resumo} />
        </div>
      </div>
    </div>
  );
}

type Aba = 'resumo' | 'hardware' | 'perifericos' | 'softwares' | 'rede' | 'historico';

function FichaConteudo({ resumo }: { resumo: EquipamentoTi }) {
  const queryClient = useQueryClient();
  const [incluirSistema, setIncluirSistema] = useState(false);
  const [aba, setAba] = useState<Aba>('resumo');
  const [editando, setEditando] = useState(false);
  const { data: ficha, isLoading, error, isPlaceholderData } = useQuery({
    queryKey: chavesTi.ficha(resumo.id, incluirSistema),
    queryFn: () => tiApi.ficha(resumo.id, incluirSistema),
    staleTime: STALE_TI,
    retry: retryTi,
    // Ao pedir os do sistema, a ficha atual fica na tela até a nova chegar
    placeholderData: (anterior) => anterior,
  });
  const e = ficha ?? resumo;

  // A resposta é a ficha sem os softwares do sistema: aparece na hora (o editor invalida o resto)
  const salvo = (nova?: FichaEquipamentoTi) => {
    if (nova) queryClient.setQueryData(chavesTi.ficha(resumo.id, false), nova);
    queryClient.invalidateQueries({ queryKey: ['ti', 'softwares'] });
  };

  const abas: { id: Aba; rotulo: string }[] = [
    { id: 'resumo', rotulo: 'Resumo' },
    { id: 'hardware', rotulo: 'Hardware' },
    { id: 'perifericos', rotulo: ficha ? `Periféricos · ${ficha.perifericos.length}` : 'Periféricos' },
    { id: 'softwares', rotulo: ficha ? `Softwares · ${ficha.softwares.length}` : 'Softwares' },
    { id: 'rede', rotulo: 'Rede' },
    { id: 'historico', rotulo: 'Histórico' },
  ];

  return (
    <div className="space-y-4">
      <Cabecalho e={e} onEditar={ficha ? () => setEditando(true) : undefined} documentos={!!ficha} />
      {ficha && <FaixaGlpiFora fonteDisponivel={ficha.fonteDisponivel} atualizadoEm={ficha.atualizadoEm} />}
      <MiniCards e={e} />
      <Alertas e={e} />

      {isLoading && <Carregando texto="Carregando a ficha..." />}
      {error && <ErroTi erro={error} fallback="Erro ao carregar a ficha" />}

      {ficha && (
        <>
          <div role="tablist" aria-label="Partes da ficha" className="flex flex-wrap gap-1.5">
            {abas.map((a) => (
              <button
                key={a.id}
                type="button"
                role="tab"
                id={`aba-${a.id}`}
                aria-selected={aba === a.id}
                aria-controls={`painel-${a.id}`}
                onClick={() => setAba(a.id)}
                className={`min-h-11 rounded-lg border px-3 text-sm font-medium transition-colors md:min-h-9 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 ${
                  aba === a.id
                    ? 'border-neutral-900 bg-neutral-900 text-white'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                {a.rotulo}
              </button>
            ))}
          </div>

          <div role="tabpanel" id={`painel-${aba}`} aria-labelledby={`aba-${aba}`} className="space-y-5">
            {aba === 'resumo' && (
              <AbaResumo f={ficha} onSoftwares={() => setAba('softwares')} onEditar={() => setEditando(true)} />
            )}
            {aba === 'hardware' && <AbaHardware f={ficha} />}
            {aba === 'perifericos' && <AbaPerifericos f={ficha} />}
            {aba === 'softwares' && (
              <AbaSoftwares
                f={ficha}
                incluirSistema={incluirSistema}
                carregando={isPlaceholderData}
                onIncluirSistema={setIncluirSistema}
              />
            )}
            {aba === 'rede' && <AbaRede f={ficha} />}
            {aba === 'historico' && <AbaHistorico f={ficha} />}
          </div>
        </>
      )}

      {editando && ficha && <EditarPatrimonio alvo={alvoDaFicha(ficha)} onClose={() => setEditando(false)} onSalvo={salvo} />}
    </div>
  );
}

// ---------- Partes comuns ----------

function Titulo({ children }: { children: ReactNode }) {
  return <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">{children}</h3>;
}

/** Linha rótulo/valor; some sem valor. */
function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  if (children == null || children === '' || children === false) return null;
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 py-1 text-sm">
      <dt className="text-neutral-500">{rotulo}</dt>
      <dd className="break-words text-neutral-900">{children}</dd>
    </div>
  );
}

function Vazio({ children }: { children: ReactNode }) {
  return <p className="text-sm text-neutral-500">{children}</p>;
}

function Selo({ tom, children, title }: { tom: string; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-semibold ${tom}`}>
      {children}
    </span>
  );
}

function StatusSelo({ status }: { status: StatusEquipamento }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${seloStatus[status]}`}>
      <Bolinha status={status} className="h-2 w-2" />
      {rotuloStatus[status]}
    </span>
  );
}

// ---------- Cabeçalho ----------

function Cabecalho({ e, onEditar, documentos }: { e: EquipamentoTi; onEditar?: () => void; documentos: boolean }) {
  const modelo = [e.fabricante, e.modelo].filter(Boolean).join(' ');
  const partes = [modelo || null, e.serie && `série ${e.serie}`].filter(Boolean).join(' · ');
  return (
    <div className="pr-10">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="break-all text-xl font-bold text-neutral-900">{e.nome}</h2>
        <StatusSelo status={e.status} />
        {e.estado && <span className="text-xs text-neutral-500">{e.estado}</span>}
      </div>
      <p className="mt-1 text-sm text-neutral-600">
        {partes}
        {partes && ' · '}
        {e.patrimonio ? (
          <span>patrimônio {e.patrimonio}</span>
        ) : (
          <span className="font-semibold text-amber-700">sem patrimônio</span>
        )}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {onEditar && (
          <button
            type="button"
            onClick={onEditar}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-neutral-100 px-3 text-sm font-semibold text-neutral-800 hover:bg-neutral-200 md:min-h-8 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
          >
            <Pencil size={14} aria-hidden="true" />
            Editar patrimônio
          </button>
        )}
        {/* Depois da ficha carregada: o responsável da lista pode estar desatualizado */}
        {documentos && (
          <>
            <BotaoEtiqueta tipo="computador" id={e.id} nome={e.nome} />
            <BotaoTermo tipo="computador" id={e.id} nome={e.nome} responsavel={e.responsavel} />
          </>
        )}
      </div>
    </div>
  );
}

function MiniCard({ rotulo, children, title }: { rotulo: string; children: ReactNode; title?: string }) {
  return (
    <div title={title} className="min-w-0 rounded-lg border border-neutral-200 px-3 py-2">
      <p className="text-xs text-neutral-500">{rotulo}</p>
      <div className="mt-0.5 truncate text-sm font-semibold text-neutral-900">{children}</div>
    </div>
  );
}

function MiniCards({ e }: { e: EquipamentoTi }) {
  const navigate = useNavigate();
  const pessoa = pessoaDe(e);
  const colaboradorId = e.responsavel?.colaboradorId;
  const detalheResponsavel = e.responsavel
    ? [documentoTexto(e.responsavel), e.responsavel.desde && `desde ${formatarData(e.responsavel.desde)}`, e.responsavel.observacao]
        .filter(Boolean)
        .join(' · ')
    : pessoa?.logado
      ? 'Sem responsável cadastrado: último usuário logado'
      : '';
  return (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <MiniCard rotulo="Responsável" title={detalheResponsavel || undefined}>
        {pessoa ? (
          pessoa.logado ? (
            <span className="font-normal text-neutral-500">
              {pessoa.nome} <span className="text-xs">(logado)</span>
            </span>
          ) : colaboradorId ? (
            // A ficha fecha com a troca de página (ou a tela de Colaboradores fecha ao ver o ?c=)
            <button
              type="button"
              onClick={() => navigate(`/ti/colaboradores?c=${colaboradorId}`)}
              className="flex min-h-6 max-w-full items-center rounded text-left text-vr-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
              aria-label={`Abrir o colaborador ${e.responsavel?.nome}`}
            >
              <NomeResponsavel responsavel={e.responsavel} />
            </button>
          ) : (
            <NomeResponsavel responsavel={e.responsavel} />
          )
        ) : (
          <span className="font-normal text-neutral-400">—</span>
        )}
      </MiniCard>
      <MiniCard rotulo="Departamento">
        <NomeDepartamento departamento={e.departamento} vazio="sem departamento" />
      </MiniCard>
      <MiniCard rotulo="Idade" title={e.idadeOrigem ? origemIdadeTexto[e.idadeOrigem] : undefined}>
        {e.idadeAnos != null ? (
          <span className="flex items-center gap-1.5">
            {rotuloIdade(e.idadeAnos)}
            {e.idadeAnos >= IDADE_TROCA && <Selo tom="bg-amber-100 text-amber-800">trocar</Selo>}
          </span>
        ) : (
          <span className="font-normal text-neutral-400">desconhecida</span>
        )}
      </MiniCard>
      <MiniCard rotulo="Última coleta">
        <UltimaColeta quando={e.ultimaColeta} />
      </MiniCard>
    </div>
  );
}

function Alertas({ e }: { e: EquipamentoTi }) {
  if (e.alertas.length === 0) return null;
  return (
    <ul className="space-y-1.5" aria-label="Alertas">
      {e.alertas.map((a) => (
        <li
          key={`${a.tipo}-${a.mensagem}`}
          className={`rounded-lg border px-3 py-2 text-sm ${
            a.nivel === 'PROBLEMA' ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          {a.mensagem}
        </li>
      ))}
    </ul>
  );
}

// ---------- Aba Resumo ----------

function CardIcone({
  icone: Icone,
  titulo,
  title,
  children,
}: {
  icone: LucideIcon;
  titulo: ReactNode;
  title?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span className="shrink-0 rounded-lg bg-vr-50 p-2 text-vr-600">
        <Icone size={18} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="break-words text-sm font-semibold text-neutral-900" title={title}>
          {titulo}
        </p>
        {children && <div className="mt-0.5 text-xs text-neutral-500">{children}</div>}
      </div>
    </div>
  );
}

function SimNao({ valor, sim, nao }: { valor: boolean | null; sim: string; nao: string }) {
  if (valor == null) return null;
  return <Selo tom={valor ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'}>{valor ? sim : nao}</Selo>;
}

/** "DDR4 - 3200 - SODIMM" → "DDR4". */
function tipoMemoria(tipo: string | null | undefined) {
  return tipo?.split(' - ')[0]?.trim() || null;
}

function ghz(mhz: number) {
  return `${(mhz / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} GHz`;
}

function AbaResumo({ f, onSoftwares, onEditar }: { f: FichaEquipamentoTi; onSoftwares: () => void; onEditar: () => void }) {
  const cpu = f.hardware?.processador;
  const mem = f.hardware?.memoria;
  const pentes = mem?.pentes ?? [];
  const so = f.sistemaOperacional;
  const av = f.antivirus[0];
  const videos = f.hardware?.placasVideo ?? [];
  const mesmoTamanho = pentes.length > 0 && pentes.every((p) => p.tamanhoMb === pentes[0].tamanhoMb);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cpu?.modelo && (
          <CardIcone icone={Cpu} titulo={cpu.modeloCurto || cpu.modelo} title={cpu.modeloCurto ? cpu.modelo ?? undefined : undefined}>
            {[cpu.nucleos && `${cpu.nucleos} núcleos`, cpu.frequenciaMhz && ghz(cpu.frequenciaMhz)].filter(Boolean).join(' · ')}
          </CardIcone>
        )}
        {mem?.totalMb != null && (
          <CardIcone icone={MemoryStick} titulo={[formatarMb(mem.totalMb), tipoMemoria(pentes[0]?.tipo)].filter(Boolean).join(' ')}>
            {pentes.length > 0 &&
              [
                mesmoTamanho ? `${pentes.length} × ${formatarMb(pentes[0].tamanhoMb)}` : pentes.map((p) => formatarMb(p.tamanhoMb)).join(' + '),
                `${pentes.length} ${pentes.length === 1 ? 'slot ocupado' : 'slots ocupados'}`,
              ].join(' · ')}
          </CardIcone>
        )}
        {(so?.nome || f.sistema) && (
          <CardIcone
            icone={AppWindow}
            titulo={so?.nome ? [[so.nome, so.edicao].filter(Boolean).join(' '), so.versao].filter(Boolean).join(' · ') : f.sistema}
          >
            {so && [so.build && `build ${so.build}`, so.instaladoEm && `instalado ${formatarData(so.instaladoEm)}`].filter(Boolean).join(' · ')}
          </CardIcone>
        )}
        {av ? (
          <CardIcone icone={ShieldCheck} titulo={av.nome ?? 'Antivírus'}>
            <span className="mt-0.5 flex flex-wrap gap-1">
              <SimNao valor={av.ativo} sim="ativo" nao="inativo" />
              <SimNao valor={av.atualizado} sim="atualizado" nao="desatualizado" />
            </span>
          </CardIcone>
        ) : (
          <CardIcone icone={ShieldCheck} titulo="Sem antivírus informado" />
        )}
        {videos.length > 0 && (
          <CardIcone icone={Gpu} titulo={videos[0].modelo ?? 'Placa de vídeo'}>
            {[videos[0].memoriaMb != null && formatarMb(videos[0].memoriaMb), videos.length > 1 && `+${videos.length - 1} placa`]
              .filter(Boolean)
              .join(' · ')}
          </CardIcone>
        )}
      </div>

      <section>
        <Titulo>Discos</Titulo>
        <Discos discos={f.discos} sistema={f.discosSistema ?? []} />
      </section>

      <SoftwaresQueImportam f={f} onSoftwares={onSoftwares} />

      <section>
        <Titulo>Aquisição</Titulo>
        <Aquisicao f={f} onEditar={onEditar} />
      </section>
    </>
  );
}

function ordemVolume(v: VolumeTi) {
  return v.monitorado ? 0 : v.nuvem ? 1 : 2;
}

/** Os monitorados e a nuvem; os do sistema (recuperação, OEM, pequenos) ficam atrás de um botão. */
function Discos({ discos, sistema }: { discos: VolumeTi[]; sistema: VolumeTi[] }) {
  const [verSistema, setVerSistema] = useState(false);
  if (discos.length === 0 && sistema.length === 0) return <Vazio>Nenhum volume informado.</Vazio>;
  const lista = [...discos].sort((a, b) => ordemVolume(a) - ordemVolume(b));
  return (
    <>
      {lista.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map((v, i) => (
            <DiscoCard key={`${v.nome}-${v.pontoMontagem}-${i}`} v={v} />
          ))}
        </ul>
      )}
      {sistema.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setVerSistema((v) => !v)}
            aria-expanded={verSistema}
            className="mt-2 inline-flex min-h-9 items-center gap-1 rounded text-xs font-medium text-neutral-600 hover:text-neutral-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
          >
            {verSistema ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
            {verSistema
              ? 'ocultar os volumes do sistema'
              : `mostrar ${sistema.length} ${sistema.length === 1 ? 'volume do sistema' : 'volumes do sistema'}`}
          </button>
          {verSistema && (
            <ul className="mt-1 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {sistema.map((v, i) => (
                <DiscoCard key={`s-${v.nome}-${v.pontoMontagem}-${i}`} v={v} />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

function tomPct(pct: number, neutro: boolean) {
  if (neutro) return 'bg-neutral-100 text-neutral-600';
  if (pct >= 90) return 'bg-red-100 text-red-700';
  if (pct >= 75) return 'bg-amber-100 text-amber-800';
  return 'bg-neutral-100 text-neutral-700';
}

function DiscoCard({ v }: { v: VolumeTi }) {
  // Nuvem e não monitorados não alertam: barra e número neutros
  const neutro = !v.monitorado;
  const apagado = neutro && !v.nuvem;
  const pct = v.usoPct;
  const rotulo = v.pontoMontagem ?? v.nome ?? 'Volume';
  return (
    <li className={`min-w-0 rounded-lg border border-neutral-200 p-3 ${apagado ? 'bg-neutral-50' : ''}`}>
      <p className="flex flex-wrap items-center gap-1.5 text-sm">
        <span className={`font-bold ${apagado ? 'text-neutral-500' : 'text-neutral-900'}`}>{rotulo}</span>
        {v.nome && v.pontoMontagem && v.nome !== v.pontoMontagem && <span className="min-w-0 truncate text-neutral-600">{v.nome}</span>}
        {pct != null && <Selo tom={tomPct(pct, neutro)}>{pct}%</Selo>}
        <Cripto v={v} />
        {v.nuvem && <Selo tom="bg-sky-100 text-sky-800">nuvem</Selo>}
      </p>
      {pct != null && <BarraUso pct={pct} cinza={neutro} className="mt-2" />}
      <p className={`mt-1 text-xs tabular-nums ${apagado ? 'text-neutral-400' : 'text-neutral-500'}`}>
        {v.livreMb != null && v.totalMb != null
          ? `${formatarMb(v.livreMb)} livres de ${formatarMb(v.totalMb)}`
          : v.totalMb != null
            ? formatarMb(v.totalMb)
            : '—'}
        {apagado && ' · não monitorado'}
      </p>
    </li>
  );
}

function Cripto({ v }: { v: VolumeTi }) {
  const c = v.criptografia;
  if (!c?.status) return null;
  const nome = c.ferramenta ?? 'BitLocker';
  if (c.status === 'NAO_CRIPTOGRAFADO') {
    return (
      <Selo tom="bg-neutral-100 font-normal text-neutral-600">
        <LockOpen size={11} aria-hidden="true" />
        sem {nome}
      </Selo>
    );
  }
  const parcial = c.status === 'PARCIAL';
  return (
    <Selo tom={parcial ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'} title={c.algoritmo ?? undefined}>
      <Lock size={11} aria-hidden="true" />
      {nome}
      {parcial && ' parcial'}
    </Selo>
  );
}

function SoftwaresQueImportam({ f, onSoftwares }: { f: FichaEquipamentoTi; onSoftwares: () => void }) {
  // 1.14: o backend dá os grupos e a ordem (gruposQueImportam); o resto entra no "+ N outros"
  const ordem = f.gruposQueImportam ?? Object.keys(f.contagemPorGrupo).filter((g) => g !== GRUPO_OUTROS);
  const grupos = ordem.map((g) => [g, f.contagemPorGrupo[g] ?? 0] as const).filter(([, n]) => n > 0);
  const nosGrupos = new Set(grupos.map(([g]) => g));
  const outros = Object.entries(f.contagemPorGrupo)
    .filter(([g]) => !nosGrupos.has(g))
    .reduce((s, [, n]) => s + n, 0);
  if (grupos.length === 0 && outros === 0) return null;
  const remotos = [...new Set(f.softwares.filter((s) => s.grupo === GRUPO_ACESSO_REMOTO).map((s) => s.nome))];
  const chip =
    'inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500';
  return (
    <section>
      <Titulo>Softwares que importam</Titulo>
      <div className="flex flex-wrap gap-1.5">
        {grupos.map(([g, n]) => {
          const remoto = g === GRUPO_ACESSO_REMOTO;
          return (
            <button
              key={g}
              type="button"
              onClick={onSoftwares}
              className={`${chip} ${remoto ? 'border-amber-300 bg-amber-50 font-semibold text-amber-900' : 'border-neutral-200 bg-neutral-50 text-neutral-700'}`}
            >
              <IconeGrupo grupo={g} size={13} className="shrink-0" />
              <span className="truncate">
                {g} · {remoto && remotos.length > 0 ? remotos.join(', ') : n}
              </span>
            </button>
          );
        })}
        {outros > 0 && (
          <button type="button" onClick={onSoftwares} className={`${chip} border-neutral-200 bg-white text-neutral-600`}>
            + {outros} outros
          </button>
        )}
      </div>
    </section>
  );
}

function aquisicaoVazia(f: FichaEquipamentoTi) {
  const a = f.aquisicao;
  return (
    !a ||
    (!a.dataCompra && !a.fornecedor && !a.notaFiscal && a.valor == null && !a.garantiaInicio && !a.garantiaMeses && !a.garantiaVitalicia)
  );
}

function Aquisicao({ f, onEditar }: { f: FichaEquipamentoTi; onEditar: () => void }) {
  const a = f.aquisicao;
  if (!a || aquisicaoVazia(f)) {
    return (
      <p className="rounded-lg border border-dashed border-neutral-300 px-3 py-2.5 text-sm text-neutral-600">
        Sem dados de compra.{' '}
        <button type="button" onClick={onEditar} className="font-semibold text-vr-700 hover:underline">
          Cadastrar patrimônio →
        </button>
      </p>
    );
  }
  return (
    <dl>
      <Linha rotulo="Compra">{a.dataCompra && formatarData(a.dataCompra)}</Linha>
      <Linha rotulo="Fornecedor">{a.fornecedor}</Linha>
      <Linha rotulo="Nota fiscal">{a.notaFiscal}</Linha>
      <Linha rotulo="Valor">{a.valor != null && formatarMoeda(a.valor)}</Linha>
      <Linha rotulo="Garantia">
        {a.garantiaVitalicia
          ? 'vitalícia'
          : a.garantiaAte
            ? `até ${formatarData(a.garantiaAte)}${a.garantiaMeses ? ` (${a.garantiaMeses} meses)` : ''}`
            : a.garantiaMeses
              ? `${a.garantiaMeses} meses`
              : null}
      </Linha>
    </dl>
  );
}

// ---------- Aba Hardware ----------

function AbaHardware({ f }: { f: FichaEquipamentoTi }) {
  const h = f.hardware;
  if (!h) return <Vazio>O agente ainda não mandou o hardware.</Vazio>;
  const { processador: cpu, memoria: mem, bateria: bat, firmware: bios } = h;
  return (
    <dl>
      <Linha rotulo="Processador">
        {cpu?.modelo && (
          <>
            {cpu.modelo}
            <span className="block text-xs text-neutral-500">
              {[cpu.nucleos && `${cpu.nucleos} núcleos`, cpu.frequenciaMhz && ghz(cpu.frequenciaMhz)].filter(Boolean).join(' · ')}
            </span>
          </>
        )}
      </Linha>
      <Linha rotulo="Memória">
        {mem?.totalMb != null && (
          <>
            {formatarMb(mem.totalMb)}
            {mem.pentes.length > 0 && (
              <ul className="mt-0.5 text-xs text-neutral-500">
                {mem.pentes.map((p, i) => (
                  <li key={i}>
                    {formatarMb(p.tamanhoMb)}
                    {p.tipo && ` · ${p.tipo}`}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Linha>
      <Linha rotulo={h.discosFisicos.length > 1 ? 'Discos físicos' : 'Disco físico'}>
        {h.discosFisicos.length > 0 && (
          <ul className="space-y-0.5">
            {h.discosFisicos.map((d, i) => (
              <li key={i} className="flex flex-wrap items-center gap-1.5">
                <HardDrive size={13} className="text-neutral-400" aria-hidden="true" />
                {formatarMb(d.capacidadeMb)}
                {d.tipo && <Selo tom="bg-neutral-100 text-neutral-700">{d.tipo}</Selo>}
                {d.modelo && <span className="text-neutral-500">{d.modelo}</span>}
              </li>
            ))}
          </ul>
        )}
      </Linha>
      <Linha rotulo="Vídeo">
        {h.placasVideo.length > 0 && (
          <ul>
            {h.placasVideo.map((v, i) => (
              <li key={i}>
                {v.modelo ?? 'Placa de vídeo'}
                {v.memoriaMb != null && <span className="text-neutral-500"> · {formatarMb(v.memoriaMb)}</span>}
              </li>
            ))}
          </ul>
        )}
      </Linha>
      <Linha rotulo="BIOS">
        {bios && (bios.versao || bios.data || bios.nome) && (
          <>
            {[bios.fabricante, bios.versao ?? bios.nome].filter(Boolean).join(' ')}
            {bios.data && <span className="block text-xs text-neutral-500">de {formatarData(bios.data)}</span>}
          </>
        )}
      </Linha>
      <Linha rotulo="Bateria">
        {bat && (
          <span className="flex items-start gap-1.5">
            <Battery size={14} className="mt-0.5 shrink-0 text-neutral-400" aria-hidden="true" />
            <span>
              {bat.modelo ?? 'Bateria'}
              <span className="block text-xs text-neutral-500">
                {[
                  bat.capacidadeRealMwh != null && `${bat.capacidadeRealMwh.toLocaleString('pt-BR')} mWh reais`,
                  bat.fabricadaEm && `fabricada em ${formatarData(bat.fabricadaEm)}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
          </span>
        )}
      </Linha>
      <Linha rotulo={h.monitores.length > 1 ? 'Monitores' : 'Monitor'}>
        {h.monitores.length > 0 && (
          <ul>
            {h.monitores.map((m, i) => (
              <li key={i} className="flex items-center gap-1.5">
                <Monitor size={13} className="text-neutral-400" aria-hidden="true" />
                {[m.fabricante, m.nome].filter(Boolean).join(' ') || 'Monitor'}
                {m.polegadas != null && <span className="text-neutral-500"> · {m.polegadas.toLocaleString('pt-BR')}"</span>}
              </li>
            ))}
          </ul>
        )}
      </Linha>
    </dl>
  );
}

// ---------- Aba Softwares ----------

function AbaSoftwares({
  f,
  incluirSistema,
  carregando,
  onIncluirSistema,
}: {
  f: FichaEquipamentoTi;
  incluirSistema: boolean;
  carregando: boolean;
  onIncluirSistema: (v: boolean) => void;
}) {
  const [busca, setBusca] = useState('');
  // Recolhido por padrão só o Outros; a escolha da pessoa vale enquanto a ficha estiver aberta
  const [abertos, setAbertos] = useState<Record<string, boolean>>({});
  const termo = normalizar(busca.trim());
  const filtrados = f.softwares.filter((s) => !termo || normalizar(s.nome).includes(termo));

  // Ordem dos grupos: a do backend (contagemPorGrupo), depois algum que só apareceu na lista, Outros por último
  const ordem = [...Object.keys(f.contagemPorGrupo)];
  for (const s of f.softwares) if (!ordem.includes(s.grupo)) ordem.push(s.grupo);
  ordem.sort((a, b) => Number(a === GRUPO_OUTROS) - Number(b === GRUPO_OUTROS));
  const grupos = ordem
    .map((g) => ({ g, itens: filtrados.filter((s) => s.grupo === g).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) }))
    .filter((x) => x.itens.length > 0);

  return (
    <>
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
        <input
          type="search"
          value={busca}
          onChange={(ev) => setBusca(ev.target.value)}
          placeholder="Buscar programa"
          aria-label="Buscar programa nesta máquina"
          className="w-full min-h-11 rounded-lg border border-neutral-300 pl-9 pr-3 text-sm md:min-h-9 focus:outline-none focus:ring-2 focus:ring-vr-500"
        />
      </div>
      <p className="text-xs tabular-nums text-neutral-500">
        {termo ? `${filtrados.length} de ${f.softwares.length} programas` : `${f.softwares.length} programas`}
        {!incluirSistema && f.softwaresOcultos > 0 && ' · componentes do sistema ocultos'}
      </p>

      {grupos.length === 0 ? (
        <Vazio>{termo ? 'Nenhum programa com esse nome.' : 'Nenhum programa informado.'}</Vazio>
      ) : (
        <div className={`space-y-2 ${carregando ? 'opacity-60' : ''}`}>
          {grupos.map(({ g, itens }) => {
            const aberto = termo ? true : (abertos[g] ?? g !== GRUPO_OUTROS);
              const remoto = g === GRUPO_ACESSO_REMOTO;
            return (
              <div key={g} className={`rounded-lg border ${remoto ? 'border-amber-300 bg-amber-50/60' : 'border-neutral-200'}`}>
                <button
                  type="button"
                  aria-expanded={aberto}
                  onClick={() => setAbertos((a) => ({ ...a, [g]: !aberto }))}
                  className="flex w-full min-h-11 items-center gap-2 px-3 text-left text-sm font-semibold text-neutral-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-vr-500"
                >
                  {aberto ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                  <IconeGrupo grupo={g} size={15} className={remoto ? 'text-amber-700' : 'text-neutral-500'} />
                  <span className="flex-1">{g}</span>
                  <span className="text-xs font-normal tabular-nums text-neutral-500">{itens.length}</span>
                </button>
                {aberto && (
                  <ul className="divide-y divide-neutral-100 border-t border-neutral-100">
                    {itens.map((s, i) => (
                      <li key={`${s.nome}-${s.versao}-${i}`} className="flex items-baseline justify-between gap-3 px-3 py-1.5 text-sm">
                        <span className="min-w-0 break-words text-neutral-800">{s.nome}</span>
                        <span className="shrink-0 font-mono text-xs text-neutral-500">{s.versao ?? ''}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!incluirSistema && f.softwaresOcultos > 0 && (
        <button type="button" onClick={() => onIncluirSistema(true)} className="min-h-11 text-sm font-medium text-vr-700 hover:underline md:min-h-0">
          mostrar {f.softwaresOcultos} do sistema
        </button>
      )}
      {incluirSistema && (
        <button
          type="button"
          onClick={() => onIncluirSistema(false)}
          disabled={carregando}
          className="min-h-11 text-sm font-medium text-vr-700 hover:underline disabled:opacity-50 md:min-h-0"
        >
          {carregando ? 'Carregando os do sistema...' : 'ocultar os do sistema'}
        </button>
      )}
    </>
  );
}

// ---------- Aba Rede ----------

function AbaRede({ f }: { f: FichaEquipamentoTi }) {
  if (f.rede.length === 0) return <Vazio>Nenhuma interface com IP informada.</Vazio>;
  return (
    <ul className="space-y-3">
      {f.rede.map((r, i) => (
        <li key={i} className="rounded-lg border border-neutral-200 p-3 text-sm">
          <p className="break-words font-semibold text-neutral-900">
            {r.nome ?? 'Interface'}
            {r.tipo && <span className="font-normal text-neutral-500"> · {r.tipo}</span>}
          </p>
          <p className="mt-0.5 break-all font-mono text-sm text-neutral-800">
            {r.ipv4.length > 0 ? r.ipv4.join(', ') : <span className="font-sans text-neutral-500">sem IPv4</span>}
          </p>
          {/* IPv6 e MAC ficam escondidos: quase nunca é o que se procura */}
          {(r.mac || r.ipv6.length > 0) && (
            <details className="mt-1 text-xs text-neutral-500">
              <summary className="cursor-pointer select-none py-1 hover:text-neutral-700">detalhes</summary>
              <dl className="mt-1 space-y-0.5 break-all font-mono">
                {r.mac && (
                  <div>
                    <dt className="inline font-sans">MAC </dt>
                    <dd className="inline">{r.mac}</dd>
                  </div>
                )}
                {r.ipv6.map((ip) => (
                  <div key={ip}>
                    <dt className="inline font-sans">IPv6 </dt>
                    <dd className="inline">{ip}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}

// ---------- Aba Histórico ----------

const iconeEvento: Record<TipoEventoTi, LucideIcon> = {
  COMPONENTE: Cpu,
  USUARIO: UserRound,
  PATRIMONIO: Tag,
  OUTRO: CircleDot,
};

function AbaHistorico({ f }: { f: FichaEquipamentoTi }) {
  if (f.historico.length === 0) return <Vazio>Nenhum evento registrado.</Vazio>;
  return (
    <ol className="space-y-4 border-l border-neutral-200 pl-5 ml-2.5">
      {f.historico.map((h, i) => {
        const Icone = iconeEvento[h.tipo] ?? CircleDot;
        return (
          <li key={`${h.em}-${i}`} className="relative">
            <span className="absolute -left-[31px] top-0 flex h-5 w-5 items-center justify-center rounded-full bg-vr-50 text-vr-600 ring-4 ring-white">
              <Icone size={12} aria-hidden="true" />
            </span>
            <p className="break-words text-sm text-neutral-900">{h.descricao}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
              <time dateTime={h.em}>{formatarColeta(h.em)}</time>
              {h.origem === 'PORTAL' ? (
                <Selo tom="bg-vr-50 text-vr-700">Portal{h.usuario ? ` · ${h.usuario}` : ''}</Selo>
              ) : (
                h.usuario && <span>· {h.usuario}</span>
              )}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
