import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import { tiApi } from '../../api/ti';
import { Card } from '../../components/Card';
import { FichaEquipamento } from '../../components/ti/FichaEquipamento';
import { Carregando, ErroTi, FaixaGlpiFora, IconeGrupo } from '../../components/ti/Partes';
import {
  chavesTi,
  GRUPO_ACESSO_REMOTO,
  GRUPO_OUTROS,
  normalizar,
  retryTi,
  STALE_TI,
  useEquipamentosTi,
} from '../../components/ti/comum';
import type { EquipamentoTi, OcorrenciaSoftwareTi, VisaoGeralSoftwaresTi } from '../../types/ti';

const MINIMO = 2;
const TOPO = 3;

type Grupo = VisaoGeralSoftwaresTi['grupos'][number];
type Programa = Grupo['programas'][number];

/** TI Interna → Softwares: abre com a visão geral por grupo; a busca mostra em quais PCs está cada programa. */
export default function TiSoftwares() {
  const [params, setParams] = useSearchParams();
  const [texto, setTexto] = useState(params.get('q') ?? '');
  const [incluirSistema, setIncluirSistema] = useState(params.get('sistema') === '1');
  const [programa, setPrograma] = useState<string | null>(params.get('programa'));
  const [abertoId, setAbertoId] = useState<{ id: number; o: OcorrenciaSoftwareTi } | null>(null);
  const lista = useEquipamentosTi();
  const painelRef = useRef<HTMLDivElement>(null);

  // Debounce de 300 ms: a busca só muda quando a pessoa para de digitar
  const [busca, setBusca] = useState(texto.trim());
  useEffect(() => {
    const t = setTimeout(() => setBusca(texto.trim()), 300);
    return () => clearTimeout(t);
  }, [texto]);

  // A URL guarda o estado (para voltar a ele); só regrava quando muda, senão entra em loop
  useEffect(() => {
    const desejado = new URLSearchParams();
    if (busca) desejado.set('q', busca);
    if (incluirSistema) desejado.set('sistema', '1');
    if (programa) desejado.set('programa', programa);
    if (desejado.toString() !== params.toString()) setParams(desejado, { replace: true });
  }, [busca, incluirSistema, programa, params, setParams]);

  const buscando = busca.length >= MINIMO;
  const visao = useQuery({
    queryKey: chavesTi.visaoGeral(incluirSistema),
    queryFn: () => tiApi.visaoGeralSoftwares(incluirSistema),
    staleTime: STALE_TI,
    retry: retryTi,
    placeholderData: keepPreviousData,
  });
  // A mesma chamada serve para a busca do topo e para o programa clicado na visão geral
  const termoApi = buscando ? busca : programa ?? '';
  const ocorrencias = useQuery({
    queryKey: chavesTi.softwares(termoApi, incluirSistema),
    queryFn: () => tiApi.softwares(termoApi, incluirSistema),
    enabled: termoApi.length >= MINIMO,
    staleTime: STALE_TI,
    retry: retryTi,
    placeholderData: keepPreviousData,
  });
  // Na busca o resultado anterior fica (esmaecido) enquanto o novo chega; no programa clicado, não
  const resultado = buscando ? ocorrencias.data : undefined;
  const doPrograma = !buscando && programa && !ocorrencias.isPlaceholderData ? ocorrencias.data : undefined;

  const escolher = (nome: string) => {
    setPrograma(nome);
    requestAnimationFrame(() => painelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  };

  const abrir = (o: OcorrenciaSoftwareTi) => setAbertoId({ id: o.equipamentoId, o });
  const itemAberto = abertoId ? (lista.data?.itens.find((e) => e.id === abertoId.id) ?? minimo(abertoId.o)) : null;

  const v = visao.data;
  const fonte = resultado ?? doPrograma ?? v;

  return (
    <div className="min-w-0">
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-neutral-900">Softwares</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {v
            ? [
                `${v.totalProgramas.toLocaleString('pt-BR')} programas em ${v.totalComputadores} ${v.totalComputadores === 1 ? 'computador' : 'computadores'}`,
                incluirSistema ? 'com os componentes do sistema' : 'componentes do sistema ocultos',
              ].join(' · ')
            : 'Em quais computadores cada programa está instalado'}
        </p>
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
          <input
            type="search"
            value={texto}
            onChange={(ev) => setTexto(ev.target.value)}
            placeholder="Buscar programa (AnyDesk, Office, Chrome...)"
            aria-label="Buscar programa"
            className="w-full min-h-11 rounded-lg border border-neutral-300 bg-white pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-vr-500"
          />
        </div>
        <label className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 text-sm text-neutral-700">
          <input
            type="checkbox"
            checked={incluirSistema}
            onChange={(ev) => setIncluirSistema(ev.target.checked)}
            className="h-4 w-4 rounded border-neutral-300 text-vr-600 focus:ring-vr-500"
          />
          Incluir componentes do sistema
        </label>
      </div>

      {fonte && <FaixaGlpiFora fonteDisponivel={fonte.fonteDisponivel} atualizadoEm={fonte.atualizadoEm} />}

      {texto.trim().length > 0 && texto.trim().length < MINIMO && (
        <p className="mb-3 text-sm text-neutral-500">Digite pelo menos {MINIMO} letras para buscar.</p>
      )}

      {buscando ? (
        <>
          {!resultado && ocorrencias.isFetching && <Carregando texto="Buscando..." />}
          {ocorrencias.error && <ErroTi erro={ocorrencias.error} fallback="Erro ao buscar os softwares" />}
          {resultado && resultado.itens.length === 0 && (
            <Card>
              <p className="py-8 text-center text-neutral-500">
                Nenhum computador com “{busca}”{incluirSistema ? '' : ' (fora os componentes do sistema)'}.
              </p>
            </Card>
          )}
          {resultado && resultado.itens.length > 0 && (
            <div className={`space-y-3 ${ocorrencias.isFetching ? 'opacity-60' : ''}`}>
              {porPrograma(resultado.itens).map(([nome, itens]) => (
                <BlocoPrograma key={nome} nome={nome} itens={itens} total={v?.totalComputadores} onAbrir={abrir} />
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          {visao.isLoading && <Carregando />}
          {visao.error && <ErroTi erro={visao.error} fallback="Erro ao carregar os softwares" />}

          <div ref={painelRef}>
            {programa && (
              <div className="mb-4">
                {!doPrograma && ocorrencias.isFetching && <Carregando texto={`Carregando ${programa}...`} />}
                {ocorrencias.error && <ErroTi erro={ocorrencias.error} fallback="Erro ao carregar o programa" />}
                {doPrograma && (
                  <BlocoPrograma
                    nome={programa}
                    itens={doPrograma.itens.filter((o) => normalizar(o.programa) === normalizar(programa))}
                    total={v?.totalComputadores}
                    onAbrir={abrir}
                    onFechar={() => setPrograma(null)}
                  />
                )}
              </div>
            )}
          </div>

          {v && v.grupos.length === 0 && (
            <Card>
              <p className="py-8 text-center text-neutral-500">Nenhum software no inventário ainda.</p>
            </Card>
          )}
          {v && v.grupos.length > 0 && (
            <div className={visao.isPlaceholderData ? 'opacity-60' : ''}>
              <div className="grid gap-3 md:grid-cols-2">
                {v.grupos
                  .filter((g) => g.grupo !== GRUPO_OUTROS)
                  .map((g) => (
                    <CardGrupo key={g.grupo} g={g} total={v.totalComputadores} selecionado={programa} onEscolher={escolher} />
                  ))}
              </div>
              {v.grupos
                .filter((g) => g.grupo === GRUPO_OUTROS)
                .map((g) => (
                  <CardOutros key={g.grupo} g={g} total={v.totalComputadores} selecionado={programa} onEscolher={escolher} />
                ))}
            </div>
          )}
        </>
      )}

      <FichaEquipamento equipamento={itemAberto} onClose={() => setAbertoId(null)} />
    </div>
  );
}

/** Sem a lista (ou PC que saiu dela): a ficha abre com o mínimo e completa ao carregar. */
function minimo(o: OcorrenciaSoftwareTi): EquipamentoTi {
  return {
    id: o.equipamentoId,
    nome: o.equipamento,
    responsavel: o.responsavel ? { nome: o.responsavel, desde: null, observacao: null } : null,
    usuarioLogado: null,
    tipo: null,
    fabricante: null,
    modelo: null,
    serie: null,
    patrimonio: null,
    estado: null,
    local: null,
    sala: null,
    ultimaColeta: null,
    ultimoBoot: null,
    sistema: null,
    discoUsoPct: null,
    garantiaAte: null,
    idadeAnos: null,
    idadeOrigem: null,
    status: 'OK',
    alertas: [],
  };
}

function porPrograma(itens: OcorrenciaSoftwareTi[]) {
  const mapa = new Map<string, OcorrenciaSoftwareTi[]>();
  for (const o of itens) mapa.set(o.programa, [...(mapa.get(o.programa) ?? []), o]);
  const pcs = (l: OcorrenciaSoftwareTi[]) => new Set(l.map((o) => o.equipamentoId)).size;
  return [...mapa.entries()].sort((a, b) => pcs(b[1]) - pcs(a[1]) || a[0].localeCompare(b[0], 'pt-BR'));
}

function pcsTexto(n: number, total?: number) {
  return total && total > 1 ? `${n} de ${total} PCs` : `${n} ${n === 1 ? 'PC' : 'PCs'}`;
}

/** A tabela PC · versão · responsável de um programa. */
function BlocoPrograma({
  nome,
  itens,
  total,
  onAbrir,
  onFechar,
}: {
  nome: string;
  itens: OcorrenciaSoftwareTi[];
  total?: number;
  onAbrir: (o: OcorrenciaSoftwareTi) => void;
  onFechar?: () => void;
}) {
  const grupo = itens[0]?.grupo;
  const remoto = grupo === GRUPO_ACESSO_REMOTO;
  const pcs = new Set(itens.map((o) => o.equipamentoId)).size;
  const linhas = [...itens].sort((a, b) => Number(a.versaoMaisAntiga) - Number(b.versaoMaisAntiga) || a.equipamento.localeCompare(b.equipamento, 'pt-BR'));
  return (
    <section className={`rounded-xl border bg-white shadow-card ${remoto ? 'border-amber-300' : 'border-neutral-200'}`}>
      <div className={`flex items-center gap-2 border-b px-4 py-3 ${remoto ? 'border-amber-200 bg-amber-50' : 'border-neutral-100'}`}>
        {grupo && <IconeGrupo grupo={grupo} size={16} className={remoto ? 'text-amber-700' : 'text-neutral-500'} />}
        <h2 className="min-w-0 flex-1 break-words font-semibold text-neutral-900">
          {nome} <span className="font-normal text-neutral-500">em {pcsTexto(pcs, total)}</span>
        </h2>
        {onFechar && (
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar o programa"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-50 hover:text-neutral-600"
          >
            <X size={16} />
          </button>
        )}
      </div>
      {linhas.length === 0 ? (
        <p className="px-4 py-3 text-sm text-neutral-500">Nenhum computador com este programa agora.</p>
      ) : (
        <div role="table" aria-label={`Computadores com ${nome}`}>
          <div role="row" className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
            <span role="columnheader">PC</span>
            <span role="columnheader">Versão</span>
            <span role="columnheader">Responsável</span>
          </div>
          {linhas.map((o, i) => (
            <button
              key={`${o.equipamentoId}-${o.software}-${o.versao}-${i}`}
              type="button"
              role="row"
              onClick={() => onAbrir(o)}
              className="grid w-full grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-3 border-t border-neutral-100 px-4 py-2 text-left text-sm hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-vr-500"
            >
              <span role="cell" className="min-w-0 truncate font-medium text-neutral-900" title={o.software}>
                {o.equipamento}
              </span>
              <span role="cell" className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="truncate font-mono text-xs text-neutral-700">{o.versao ?? '—'}</span>
                {o.versaoMaisAntiga && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800" title="Há uma versão mais nova em outro PC">
                    antiga
                  </span>
                )}
              </span>
              <span role="cell" className={`min-w-0 truncate ${o.responsavel ? 'text-neutral-700' : 'text-neutral-400'}`}>
                {o.responsavel ?? '—'}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function LinhaPrograma({
  p,
  total,
  remoto,
  selecionado,
  onEscolher,
}: {
  p: Programa;
  total: number;
  remoto: boolean;
  selecionado: boolean;
  onEscolher: (nome: string) => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onEscolher(p.nome)}
        aria-pressed={selecionado}
        className={`flex w-full min-h-10 items-baseline justify-between gap-3 rounded-md px-2 py-1 text-left text-sm hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 ${
          selecionado ? 'bg-vr-50' : ''
        }`}
      >
        <span className={`min-w-0 break-words ${remoto ? 'font-semibold text-neutral-900' : 'text-neutral-800'}`}>{p.nome}</span>
        <span className={`shrink-0 text-xs tabular-nums ${remoto ? 'rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900' : 'text-neutral-500'}`}>
          {pcsTexto(p.computadores, total)}
          {p.versoes.length > 1 && ` · ${p.versoes.length} versões`}
        </span>
      </button>
    </li>
  );
}

function CardGrupo({
  g,
  total,
  selecionado,
  onEscolher,
}: {
  g: Grupo;
  total: number;
  selecionado: string | null;
  onEscolher: (nome: string) => void;
}) {
  const [todos, setTodos] = useState(false);
  const remoto = g.grupo === GRUPO_ACESSO_REMOTO;
  const visiveis = todos ? g.programas : g.programas.slice(0, TOPO);
  const resto = g.programas.length - TOPO;
  return (
    <section className={`min-w-0 rounded-xl border p-4 shadow-card ${remoto ? 'border-amber-300 bg-amber-50/50' : 'border-neutral-200 bg-white'}`}>
      <div className="mb-1 flex items-center gap-2 px-2">
        <IconeGrupo grupo={g.grupo} size={16} className={remoto ? 'text-amber-700' : 'text-neutral-500'} />
        <h2 className="flex-1 font-semibold text-neutral-900">{g.grupo}</h2>
        <span className="text-sm tabular-nums text-neutral-500">
          {g.totalProgramas} {g.totalProgramas === 1 ? 'programa' : 'programas'}
        </span>
      </div>
      <ul>
        {visiveis.map((p) => (
          <LinhaPrograma key={p.nome} p={p} total={total} remoto={remoto} selecionado={selecionado === p.nome} onEscolher={onEscolher} />
        ))}
      </ul>
      {resto > 0 && (
        <button type="button" onClick={() => setTodos((t) => !t)} className="mt-1 min-h-10 px-2 text-sm font-medium text-vr-700 hover:underline">
          {todos ? 'mostrar menos' : `+ ${resto}`}
        </button>
      )}
    </section>
  );
}

const PAGINA_OUTROS = 60;

function CardOutros({
  g,
  total,
  selecionado,
  onEscolher,
}: {
  g: Grupo;
  total: number;
  selecionado: string | null;
  onEscolher: (nome: string) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [limite, setLimite] = useState(PAGINA_OUTROS);
  return (
    <section className="mt-3 rounded-xl border border-neutral-200 bg-white shadow-card">
      <button
        type="button"
        aria-expanded={aberto}
        onClick={() => setAberto((a) => !a)}
        className="flex w-full min-h-12 items-center gap-2 px-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-vr-500"
      >
        <span className="flex-1 font-semibold text-neutral-900">{g.grupo}</span>
        <span className="text-sm tabular-nums text-neutral-500">
          {g.totalProgramas} · {aberto ? 'aberto' : 'recolhido'}
        </span>
        {aberto ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
      </button>
      {aberto && (
        <div className="border-t border-neutral-100 p-2">
          <ul className="grid md:grid-cols-2 md:gap-x-4">
            {g.programas.slice(0, limite).map((p) => (
              <LinhaPrograma key={p.nome} p={p} total={total} remoto={false} selecionado={selecionado === p.nome} onEscolher={onEscolher} />
            ))}
          </ul>
          {g.programas.length > limite && (
            <button type="button" onClick={() => setLimite((l) => l + PAGINA_OUTROS)} className="mt-1 min-h-10 px-2 text-sm font-medium text-vr-700 hover:underline">
              mostrar mais {Math.min(PAGINA_OUTROS, g.programas.length - limite)} de {g.programas.length - limite}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
