import { useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Download, Package, Plus, Printer, Search, SlidersHorizontal, X } from 'lucide-react';
import { tiApi } from '../../api/ti';
import { mensagemErroBlob } from '../../api/projetos';
import { formatarData } from '../../labels';
import { toast } from '../../stores/toastStore';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ErrorAlert } from '../../components/ErrorAlert';
import { FichaEquipamento } from '../../components/ti/FichaEquipamento';
import { NovoPeriferico } from '../../components/ti/NovoPeriferico';
import { EditarItem } from '../../components/ti/Perifericos';
import { Carregando, ErroTi, FaixaGlpiFora, IconeBem, NomeDepartamento, NomeResponsavel } from '../../components/ti/Partes';
import {
  baixarArquivo,
  equipamentoMinimo,
  formatarMoeda,
  formatarMoedaCurta,
  hojeIso,
  normalizar,
  rotuloSlug,
  slugDe,
  useEquipamentosTi,
  useLarguraMinima,
  useMudarParams,
  usePatrimonioTi,
  useDepartamentosTi,
} from '../../components/ti/comum';
import type { FiltroPatrimonioTi, ItemPatrimonioTi, RefItemTi, SlugItemTi } from '../../types/ti';

const SLUGS: SlugItemTi[] = ['computador', 'monitor', 'periferico', 'impressora'];
const ITEMTYPE = { computador: 'Computer', monitor: 'Monitor', periferico: 'Peripheral', impressora: 'Printer' } as const;
const ehSlug = (v: string | null): v is SlugItemTi => !!v && (SLUGS as string[]).includes(v);

const hoje = hojeIso;

/** "computador:14": a chave da seleção, o formato das etiquetas e o ?item= do link direto (QR). */
const chaveDe = (i: { itemtype: ItemPatrimonioTi['itemtype']; id: number }) => `${slugDe[i.itemtype]}:${i.id}`;

function lerItem(v: string | null): RefItemTi | null {
  const m = v?.match(/^([a-z]+):(\d{1,9})$/);
  return m && ehSlug(m[1]) ? { tipo: m[1], id: Number(m[2]) } : null;
}

/** TI Interna → Patrimônio: todos os bens do GLPI (PCs, monitores, periféricos e impressoras). */
export default function TiPatrimonio() {
  const [params] = useSearchParams();
  const mudarParams = useMudarParams();
  const { data, isLoading, error } = usePatrimonioTi();
  const equipamentos = useEquipamentosTi();
  const departamentos = useDepartamentosTi();
  const [novo, setNovo] = useState(false);
  const [selecionados, setSelecionados] = useState<ReadonlySet<string>>(() => new Set());

  const tipo = params.get('tipo');
  const depto = params.get('departamento');
  const responsavel = params.get('resp') ?? '';
  const semPatrimonio = params.get('sem') === '1';

  // Parte da URL atual, não dos params do último render: dois filtros mudados em seguida não se apagam
  const mudar = (chave: string, valor: string | null) => mudarParams({ [chave]: valor });

  const todos = data?.itens ?? [];
  const termo = normalizar(responsavel.trim());
  const linhas = todos
    .filter((i) => !tipo || (ehSlug(tipo) ? slugDe[i.itemtype] === tipo : i.tipo === tipo))
    .filter((i) => !depto || (depto === 'sem' ? !i.departamento : String(i.departamento?.id) === depto))
    .filter((i) => !termo || normalizar(i.responsavel?.nome).includes(termo))
    .filter((i) => !semPatrimonio || !i.patrimonio)
    .sort((a, b) => SLUGS.indexOf(slugDe[a.itemtype]) - SLUGS.indexOf(slugDe[b.itemtype]) || a.nome.localeCompare(b.nome, 'pt-BR'));
  const filtrando = !!(tipo || depto || termo || semPatrimonio);
  const valorFiltrado = linhas.reduce((s, i) => s + (i.valor ?? 0), 0);

  // Tipos do bem (Notebook, Mouse...) que aparecem, para o filtro fino
  const tiposDoBem = [...new Set(todos.map((i) => i.tipo).filter((t): t is string => !!t))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

  // Mesmos filtros da tela, no formato do backend
  const filtroApi: FiltroPatrimonioTi = {
    tipo: tipo ?? undefined,
    departamento: depto ?? undefined,
    responsavel: responsavel.trim() || undefined,
    semPatrimonio: semPatrimonio || undefined,
  };
  const exportar = useMutation({
    mutationFn: () => tiApi.patrimonioCsv(filtroApi),
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `patrimonio-${hoje()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Planilha baixada');
    },
  });
  const [erroExportar, setErroExportar] = useState<string | null>(null);

  // O item aberto fica na URL (?item=computador:14): é o que o QR das etiquetas abre, via /ti/item/:tipo/:id
  const aberto = lerItem(params.get('item'));
  const abrir = (i: ItemPatrimonioTi) => mudar('item', chaveDe(i));
  const fechar = () => mudar('item', null);
  const daLista = aberto ? todos.find((i) => slugDe[i.itemtype] === aberto.tipo && i.id === aberto.id) : undefined;
  // Pelo link, a ficha e o editor abrem antes da lista chegar (ou com o item fora dela): o nome vem depois
  const nomeAberto = daLista?.nome ?? (aberto ? `${rotuloSlug[aberto.tipo].um[0].toUpperCase()}${rotuloSlug[aberto.tipo].um.slice(1)} #${aberto.id}` : '');
  const pc =
    aberto?.tipo === 'computador'
      ? (equipamentos.data?.itens.find((e) => e.id === aberto.id) ??
        equipamentoMinimo(aberto.id, nomeAberto, daLista?.responsavel?.nome ?? null))
      : null;

  // Seleção para as etiquetas: sobrevive aos filtros; sai na ordem da tela
  const selecionadosEmOrdem = todos
    .filter((i) => selecionados.has(chaveDe(i)))
    .sort((a, b) => SLUGS.indexOf(slugDe[a.itemtype]) - SLUGS.indexOf(slugDe[b.itemtype]) || a.nome.localeCompare(b.nome, 'pt-BR'));
  const foraDoFiltro = selecionadosEmOrdem.filter((i) => !linhas.includes(i)).length;
  const alternar = (i: ItemPatrimonioTi) =>
    setSelecionados((s) => {
      const n = new Set(s);
      const k = chaveDe(i);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const todosFiltradosMarcados = linhas.length > 0 && linhas.every((i) => selecionados.has(chaveDe(i)));
  const alternarFiltrados = () =>
    setSelecionados((s) => {
      const n = new Set(s);
      for (const i of linhas) {
        if (todosFiltradosMarcados) n.delete(chaveDe(i));
        else n.add(chaveDe(i));
      }
      return n;
    });
  const etiquetas = useMutation({
    mutationFn: () => tiApi.etiquetasPdf(selecionadosEmOrdem.map((i) => ({ tipo: slugDe[i.itemtype], id: i.id }))),
    onSuccess: (blob) => {
      baixarArquivo(blob, `etiquetas-${hoje()}.pdf`);
      toast(`PDF com ${selecionadosEmOrdem.length} ${selecionadosEmOrdem.length === 1 ? 'etiqueta' : 'etiquetas'} baixado`);
    },
    onError: async (e) => toast(await mensagemErroBlob(e, 'Erro ao gerar as etiquetas'), 'erro'),
  });

  return (
    <div className={`min-w-0 ${selecionadosEmOrdem.length > 0 ? 'pb-20 md:pb-0' : ''}`}>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-neutral-900">Patrimônio</h1>
          <p className="mt-1 text-sm text-neutral-500">Computadores, monitores, periféricos e impressoras do GLPI, sem os baixados</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => setNovo(true)}>
            <Plus size={16} aria-hidden="true" />
            Periférico
          </Button>
          <Button
            type="button"
            variant="secondary"
            loading={exportar.isPending}
            disabled={!data}
            onClick={() => {
              setErroExportar(null);
              exportar.mutate(undefined, { onError: async (e) => setErroExportar(await mensagemErroBlob(e, 'Erro ao exportar')) });
            }}
          >
            <Download size={16} aria-hidden="true" />
            Exportar Excel
          </Button>
        </div>
      </div>

      {erroExportar && (
        <div className="mb-4">
          <ErrorAlert>{erroExportar}</ErrorAlert>
        </div>
      )}
      {data && <FaixaGlpiFora fonteDisponivel={data.fonteDisponivel} atualizadoEm={data.atualizadoEm} />}
      {isLoading && <Carregando texto="Carregando o patrimônio..." />}
      {error && <ErroTi erro={error} fallback="Erro ao carregar o patrimônio" />}

      {data && (
        <>
          <Totais
            data={data}
            semPatrimonio={todos.filter((i) => !i.patrimonio).length}
            tipo={tipo}
            semAtivo={semPatrimonio}
            onTipo={(t) => mudar('tipo', tipo === t ? null : t)}
            onSem={() => mudar('sem', semPatrimonio ? null : '1')}
          />

          <Filtros
            tipo={tipo}
            depto={depto}
            responsavel={responsavel}
            semPatrimonio={semPatrimonio}
            tiposDoBem={tiposDoBem}
            departamentos={departamentos.data ?? []}
            ativos={[tipo, depto, termo, semPatrimonio].filter(Boolean).length}
            onMudar={mudar}
            // O item aberto (?item=) fica: só os filtros saem
            onLimpar={() => mudarParams({ tipo: null, departamento: null, resp: null, sem: null })}
          />

          {linhas.length === 0 ? (
            <Card>
              <div className="py-8 text-center">
                <Package size={32} className="mx-auto text-neutral-300" aria-hidden="true" />
                <p className="mt-3 text-neutral-500">{todos.length === 0 ? 'Nenhum bem no GLPI ainda.' : 'Nenhum bem com esse filtro.'}</p>
              </div>
            </Card>
          ) : (
            <>
              <BarraSelecao
                marcados={selecionadosEmOrdem.length}
                foraDoFiltro={foraDoFiltro}
                todos={todosFiltradosMarcados}
                algum={linhas.some((i) => selecionados.has(chaveDe(i)))}
                imprimindo={etiquetas.isPending}
                onTodos={alternarFiltrados}
                onLimpar={() => setSelecionados(new Set())}
                onImprimir={() => etiquetas.mutate()}
              />
              <Tabela linhas={linhas} onAbrir={abrir} selecionados={selecionados} onSelecionar={alternar} />
              <Cartoes linhas={linhas} onAbrir={abrir} selecionados={selecionados} onSelecionar={alternar} />
              <AcaoSelecaoMobile
                marcados={selecionadosEmOrdem.length}
                imprimindo={etiquetas.isPending}
                onLimpar={() => setSelecionados(new Set())}
                onImprimir={() => etiquetas.mutate()}
              />
              <p className="mt-3 text-sm text-neutral-500">
                {linhas.length} {linhas.length === 1 ? 'bem' : 'bens'}
                {filtrando && ` de ${todos.length}`} · {formatarMoeda(valorFiltrado)}
              </p>
            </>
          )}
        </>
      )}

      <FichaEquipamento equipamento={pc} onClose={fechar} />
      {aberto && aberto.tipo !== 'computador' && (
        <EditarItem key={`${aberto.tipo}-${aberto.id}`} itemtype={ITEMTYPE[aberto.tipo]} id={aberto.id} nome={nomeAberto} onClose={fechar} />
      )}
      {novo && <NovoPeriferico onClose={() => setNovo(false)} />}
    </div>
  );
}

/** Uma faixa só: total, valor e sem patrimônio em destaque; a contagem por tipo em chips que filtram. */
function Totais({
  data,
  semPatrimonio,
  tipo,
  semAtivo,
  onTipo,
  onSem,
}: {
  data: NonNullable<ReturnType<typeof usePatrimonioTi>['data']>;
  semPatrimonio: number;
  tipo: string | null;
  semAtivo: boolean;
  onTipo: (t: SlugItemTi) => void;
  onSem: () => void;
}) {
  const t = data.totais;
  return (
    <section
      aria-label="Totais"
      className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-3 rounded-xl border border-neutral-200 bg-white px-4 py-3 shadow-card sm:justify-start sm:gap-x-5"
    >
      {/* No celular: os três números lado a lado, rótulo embaixo; a partir de sm, tudo numa linha */}
      <p className="flex min-w-0 flex-col whitespace-nowrap sm:flex-row sm:items-baseline sm:gap-1.5">
        <span className="text-lg font-bold tabular-nums sm:text-xl text-neutral-900">{t.quantidade}</span>
        <span className="text-sm text-neutral-600">{t.quantidade === 1 ? 'bem' : 'bens'}</span>
      </p>
      <span aria-hidden="true" className="hidden h-6 w-px bg-neutral-200 sm:block" />
      <p className="flex min-w-0 flex-col whitespace-nowrap sm:flex-row sm:items-baseline sm:gap-1.5" title={t.valor != null ? `${formatarMoeda(t.valor)}, dos bens com valor no GLPI` : undefined}>
        <span className="text-lg font-bold tabular-nums sm:text-xl text-neutral-900">{t.valor != null ? formatarMoedaCurta(t.valor) : '—'}</span>
        <span className="text-sm text-neutral-600">valor total</span>
      </p>
      <span aria-hidden="true" className="hidden h-6 w-px bg-neutral-200 sm:block" />
      <button
        type="button"
        aria-pressed={semAtivo}
        disabled={semPatrimonio === 0 && !semAtivo}
        onClick={onSem}
        className={`-mx-2 flex min-h-11 min-w-0 flex-col items-start justify-center whitespace-nowrap rounded-lg px-2 text-left sm:flex-row sm:items-baseline sm:gap-1.5 md:min-h-9 md:items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 disabled:cursor-default ${
          semPatrimonio > 0 ? 'text-amber-800 enabled:hover:bg-amber-50' : 'text-neutral-500'
        } ${semAtivo ? 'bg-amber-50 ring-2 ring-amber-600' : ''}`}
      >
        <span className="text-lg font-bold tabular-nums sm:text-xl">{semPatrimonio}</span>
        <span className="text-sm">sem patrimônio</span>
      </button>
      <div role="group" aria-label="Filtrar por categoria" className="flex w-full flex-wrap gap-1.5 lg:ml-auto lg:w-auto lg:justify-end">
        {SLUGS.map((s) => {
          const total = t.porTipo[s];
          const n = total?.quantidade ?? 0;
          const ativo = tipo === s;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={ativo}
              disabled={n === 0 && !ativo}
              onClick={() => onTipo(s)}
              title={total?.valor ? `${formatarMoeda(total.valor)} em ${rotuloSlug[s].varios}` : 'sem valor no GLPI'}
              className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm transition-colors md:min-h-8 md:px-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 disabled:cursor-default disabled:opacity-50 ${
                ativo ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200 bg-neutral-50 text-neutral-700 enabled:hover:border-neutral-300 enabled:hover:bg-white'
              }`}
            >
              <IconeBem tipo={null} itemtype={ITEMTYPE[s]} size={14} className={ativo ? 'text-white/80' : 'text-neutral-500'} />
              <span className="font-semibold tabular-nums">{n}</span>
              {n === 1 ? rotuloSlug[s].um : rotuloSlug[s].varios}
            </button>
          );
        })}
      </div>
    </section>
  );
}

const campoFiltro =
  'min-h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm md:min-h-9 focus:outline-none focus:ring-2 focus:ring-vr-500';

/**
 * Filtros numa linha só a partir de lg; abaixo, um botão "Filtros" abre o painel com os mesmos campos.
 * Tudo fica na URL (useMudarParams).
 */
function Filtros({
  tipo,
  depto,
  responsavel,
  semPatrimonio,
  tiposDoBem,
  departamentos,
  ativos,
  onMudar,
  onLimpar,
}: {
  tipo: string | null;
  depto: string | null;
  responsavel: string;
  semPatrimonio: boolean;
  tiposDoBem: string[];
  departamentos: { id: number; nome: string }[];
  ativos: number;
  onMudar: (chave: string, valor: string | null) => void;
  onLimpar: () => void;
}) {
  const largo = useLarguraMinima(1024);
  const [aberto, setAberto] = useState(false);
  const painelId = useId();

  const campos = (
    <>
      <select value={tipo ?? ''} onChange={(e) => onMudar('tipo', e.target.value || null)} aria-label="Filtrar por tipo" className={`${campoFiltro} lg:w-44`}>
        <option value="">Todos os tipos</option>
        <optgroup label="Categoria">
          {SLUGS.map((s) => (
            <option key={s} value={s}>
              {rotuloSlug[s].varios[0].toUpperCase() + rotuloSlug[s].varios.slice(1)}
            </option>
          ))}
        </optgroup>
        {tiposDoBem.length > 0 && (
          <optgroup label="Tipo do bem">
            {tiposDoBem.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <select
        value={depto ?? ''}
        onChange={(e) => onMudar('departamento', e.target.value || null)}
        aria-label="Filtrar por departamento"
        className={`${campoFiltro} lg:w-48`}
      >
        <option value="">Todos os departamentos</option>
        {departamentos
          .slice()
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
          .map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome}
            </option>
          ))}
        <option value="sem">Sem departamento</option>
      </select>
      <div className="relative min-w-0 lg:w-56 lg:shrink">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
        <input
          type="search"
          value={responsavel}
          onChange={(e) => onMudar('resp', e.target.value || null)}
          placeholder="Responsável"
          aria-label="Filtrar por responsável"
          className={`${campoFiltro} pl-9`}
        />
      </div>
      <label className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap text-sm text-neutral-700 md:min-h-9">
        <input
          type="checkbox"
          checked={semPatrimonio}
          onChange={(e) => onMudar('sem', e.target.checked ? '1' : null)}
          className="h-4 w-4 rounded border-neutral-300 text-vr-600 focus:ring-vr-500"
        />
        Só sem patrimônio
      </label>
    </>
  );
  const limpar = ativos > 0 && (
    <button type="button" onClick={onLimpar} className="min-h-11 shrink-0 whitespace-nowrap text-sm font-medium text-vr-700 hover:underline md:min-h-9">
      Limpar filtros
    </button>
  );

  if (largo) {
    return (
      <div className="mb-3 flex flex-nowrap items-center gap-2">
        {campos}
        <span className="ml-auto" />
        {limpar}
      </div>
    );
  }
  return (
    <div className="mb-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setAberto((a) => !a)}
          aria-expanded={aberto}
          aria-controls={painelId}
          className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm font-semibold md:min-h-9 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 ${
            aberto ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
          Filtros
          {ativos > 0 && (
            <span className={`rounded-full px-1.5 text-xs tabular-nums ${aberto ? 'bg-white text-neutral-900' : 'bg-vr-600 text-white'}`}>{ativos}</span>
          )}
        </button>
        {limpar}
      </div>
      {aberto && (
        <div id={painelId} className="mt-2 grid gap-2 rounded-xl border border-neutral-200 bg-white p-3 shadow-card sm:grid-cols-2">
          {campos}
        </div>
      )}
    </div>
  );
}

function Responsavel({ i }: { i: ItemPatrimonioTi }) {
  if (!i.responsavel?.nome) return <span className="text-neutral-400">—</span>;
  if (i.responsavelHerdado)
    return (
      <span className="block truncate text-neutral-500" title={`${i.responsavel.nome}: sem responsável próprio, vale o do computador ligado`}>
        {i.responsavel.nome} <span className="text-xs">(do PC)</span>
      </span>
    );
  return <NomeResponsavel responsavel={i.responsavel} className="text-neutral-800" />;
}

function Departamento({ i }: { i: ItemPatrimonioTi }) {
  return <NomeDepartamento departamento={i.departamento} />;
}

function Garantia({ ate }: { ate: string | null }) {
  if (!ate) return <span className="text-neutral-400">—</span>;
  const vencida = ate < hoje();
  return (
    <span className={vencida ? 'text-red-700' : 'text-neutral-700'} title={vencida ? 'Garantia vencida' : 'Garantia até'}>
      {formatarData(ate)}
      {vencida && <span className="sr-only"> (vencida)</span>}
    </span>
  );
}

interface PropsSelecao {
  selecionados: ReadonlySet<string>;
  onSelecionar: (i: ItemPatrimonioTi) => void;
}

const caixa = 'h-4 w-4 cursor-pointer rounded border-neutral-300 text-vr-600 focus:ring-vr-500';

/** "Selecionar todos (filtrados)" e o botão das etiquetas, logo acima da lista. */
function BarraSelecao({
  marcados,
  foraDoFiltro,
  todos,
  algum,
  imprimindo,
  onTodos,
  onLimpar,
  onImprimir,
}: {
  marcados: number;
  foraDoFiltro: number;
  todos: boolean;
  algum: boolean;
  imprimindo: boolean;
  onTodos: () => void;
  onLimpar: () => void;
  onImprimir: () => void;
}) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
      {/* No mobile a contagem e o botão ficam na barra fixa do rodapé (AcaoSelecaoMobile) */}
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-neutral-700 md:min-h-9 md:pl-4">
        <input
          type="checkbox"
          checked={todos}
          // Parte dos filtrados marcada: o traço do meio
          ref={(el) => {
            if (el) el.indeterminate = algum && !todos;
          }}
          onChange={onTodos}
          className={caixa}
        />
        Selecionar todos (filtrados)
      </label>
      {marcados > 0 && (
        <span className="hidden text-sm text-neutral-500 md:inline">
          {marcados} {marcados === 1 ? 'selecionado' : 'selecionados'}
          {foraDoFiltro > 0 && ` (${foraDoFiltro} fora do filtro)`} ·{' '}
          <button type="button" onClick={onLimpar} className="font-medium text-vr-700 hover:underline">
            limpar
          </button>
        </span>
      )}
      <Button type="button" size="sm" className="ml-auto hidden md:inline-flex" disabled={marcados === 0} loading={imprimindo} onClick={onImprimir}>
        <Printer size={16} aria-hidden="true" />
        Imprimir etiquetas ({marcados})
      </Button>
    </div>
  );
}

const cel = 'px-2 py-2.5 align-middle first:pl-4 last:pr-4';
// Cabeçalho preso no topo da página ao rolar; a linha de baixo é sombra (borda some no th sticky)
const th = `${cel} sticky top-0 z-10 whitespace-nowrap bg-neutral-50 shadow-[inset_0_-1px_0_theme(colors.neutral.200)]`;

/** O que as colunas escondidas diriam, para o tooltip da linha. */
function detalhesOcultos(i: ItemPatrimonioTi, comDeptoEstado: boolean, comCompra: boolean) {
  const partes: string[] = [];
  if (!comDeptoEstado) {
    if (i.departamento) partes.push(i.departamento.nome);
    if (i.estado) partes.push(i.estado);
  }
  if (!comCompra) {
    if (i.dataCompra) partes.push(`Compra ${formatarData(i.dataCompra)}`);
    if (i.notaFiscal) partes.push(`NF ${i.notaFiscal}`);
    if (i.garantiaAte) partes.push(`Garantia até ${formatarData(i.garantiaAte)}${i.garantiaAte < hoje() ? ' (vencida)' : ''}`);
  }
  return partes.join(' · ') || undefined;
}

/**
 * Tabela a partir de md, sem rolagem lateral: as colunas entram por prioridade. Departamento e estado a partir de 1024px;
 * compra/NF e garantia a partir de 1440px. O que fica de fora aparece no tooltip da linha.
 */
function Tabela({ linhas, onAbrir, selecionados, onSelecionar }: { linhas: ItemPatrimonioTi[]; onAbrir: (i: ItemPatrimonioTi) => void } & PropsSelecao) {
  const comDeptoEstado = useLarguraMinima(1024);
  const comCompra = useLarguraMinima(1440);
  return (
    // overflow-clip (e não auto): o card arredondado corta, mas não vira área de rolagem, e o th sticky segue a página
    <div className="hidden overflow-clip rounded-xl border border-neutral-200 bg-white shadow-card md:block">
      <table className="w-full table-fixed text-sm">
        <colgroup>
          <col className="w-11" />
          <col />
          <col className="w-[6.5rem]" />
          <col className={comDeptoEstado ? 'w-[11rem]' : 'w-[38%]'} />
          {comDeptoEstado && <col className="w-[7.5rem]" />}
          {comDeptoEstado && <col className="w-[6.5rem]" />}
          <col className="w-[7.5rem]" />
          {comCompra && <col className="w-[7.5rem]" />}
          {comCompra && <col className="w-[7rem]" />}
        </colgroup>
        <thead className="text-left text-xs font-semibold uppercase tracking-wide text-neutral-500">
          <tr>
            <th className={`${th} pl-4`}>
              <span className="sr-only">Selecionar</span>
            </th>
            <th className={th}>Bem</th>
            <th className={th}>Patrimônio</th>
            <th className={th}>Responsável</th>
            {comDeptoEstado && <th className={th}>Departamento</th>}
            {comDeptoEstado && <th className={th}>Estado</th>}
            <th className={`${th} text-right`}>Valor</th>
            {comCompra && <th className={th}>Compra · NF</th>}
            {comCompra && <th className={th}>Garantia</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {linhas.map((i) => {
            const marcado = selecionados.has(chaveDe(i));
            return (
              <tr
                key={`${i.itemtype}-${i.id}`}
                onClick={() => onAbrir(i)}
                title={detalhesOcultos(i, comDeptoEstado, comCompra)}
                className={`cursor-pointer ${marcado ? 'bg-vr-50/60 hover:bg-vr-50' : 'hover:bg-neutral-50'}`}
              >
                {/* A célula toda marca a caixa; o clique não abre a ficha */}
                <td className="p-0" onClick={(e) => e.stopPropagation()}>
                  <label className="flex min-h-11 cursor-pointer items-center pl-4 pr-1">
                    <input type="checkbox" checked={marcado} onChange={() => onSelecionar(i)} aria-label={`Selecionar ${i.nome}`} className={caixa} />
                  </label>
                </td>
                <td className={cel}>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <IconeBem tipo={i.tipo} itemtype={i.itemtype} size={16} className="shrink-0 text-neutral-500" />
                    <span className="min-w-0">
                      {/* O botão leva o teclado; o clique na linha toda faz o mesmo. Nome longo: cortado, inteiro no tooltip */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAbrir(i);
                        }}
                        title={i.nome}
                        className="block max-w-full truncate rounded text-left font-semibold text-neutral-900 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
                      >
                        {i.nome}
                      </button>
                      {i.tipo && (
                        <span className="block truncate text-xs text-neutral-500" title={i.tipoOriginal ? `${i.tipo} (no GLPI: ${i.tipoOriginal})` : undefined}>
                          {i.tipo}
                        </span>
                      )}
                    </span>
                  </span>
                </td>
                <td className={`${cel} truncate`}>
                  {i.patrimonio ? <span className="font-mono text-xs text-neutral-700">{i.patrimonio}</span> : <span className="text-xs font-semibold text-amber-700">sem</span>}
                </td>
                <td className={cel}>
                  <Responsavel i={i} />
                </td>
                {comDeptoEstado && (
                  <td className={`${cel} truncate text-neutral-600`}>
                    <Departamento i={i} />
                  </td>
                )}
                {comDeptoEstado && <td className={`${cel} truncate text-neutral-600`}>{i.estado ?? <span className="text-neutral-400">—</span>}</td>}
                <td className={`${cel} whitespace-nowrap text-right tabular-nums text-neutral-800`}>
                  {i.valor != null ? formatarMoeda(i.valor) : <span className="text-neutral-400">—</span>}
                </td>
                {comCompra && (
                  <td className={`${cel} text-neutral-600`} title={i.notaFiscal ? `NF ${i.notaFiscal}` : undefined}>
                    <span className="block tabular-nums">{i.dataCompra ? formatarData(i.dataCompra) : <span className="text-neutral-400">—</span>}</span>
                    {i.notaFiscal && <span className="block truncate text-xs text-neutral-500">NF {i.notaFiscal}</span>}
                  </td>
                )}
                {comCompra && (
                  <td className={`${cel} tabular-nums`}>
                    <Garantia ate={i.garantiaAte} />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Abaixo de md: a seleção para as etiquetas vira uma barra presa no rodapé, só com algo marcado. */
function AcaoSelecaoMobile({
  marcados,
  imprimindo,
  onLimpar,
  onImprimir,
}: {
  marcados: number;
  imprimindo: boolean;
  onLimpar: () => void;
  onImprimir: () => void;
}) {
  if (marcados === 0) return null;
  return (
    <div
      role="region"
      aria-label="Itens selecionados"
      className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 border-t border-white/10 bg-neutral-900 px-3 pt-2 text-white shadow-[0_-4px_16px_rgb(0_0_0/0.15)] pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden"
    >
      <span className="min-w-0 flex-1 pl-1 text-sm font-semibold leading-tight tabular-nums">
        {marcados} {marcados === 1 ? 'selecionado' : 'selecionados'}
      </span>
      <button
        type="button"
        onClick={onImprimir}
        disabled={imprimindo}
        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-vr-600 px-3 text-sm font-semibold hover:bg-vr-700 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        {imprimindo ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />
        ) : (
          <Printer size={16} aria-hidden="true" />
        )}
        Imprimir etiquetas
      </button>
      <button
        type="button"
        onClick={onLimpar}
        aria-label="Limpar"
        title="Limpar a seleção"
        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-sm font-medium text-white/80 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <X size={18} aria-hidden="true" />
        {/* No celular estreito só o X, para "N selecionados" caber inteiro */}
        <span className="hidden sm:inline">Limpar</span>
      </button>
    </div>
  );
}

/** Abaixo de md a tabela vira cards. */
function Cartoes({ linhas, onAbrir, selecionados, onSelecionar }: { linhas: ItemPatrimonioTi[]; onAbrir: (i: ItemPatrimonioTi) => void } & PropsSelecao) {
  return (
    <ul className="space-y-2 md:hidden">
      {linhas.map((i) => {
        const marcado = selecionados.has(chaveDe(i));
        return (
          <li
            key={`${i.itemtype}-${i.id}`}
            className={`flex overflow-hidden rounded-xl border bg-white shadow-card ${marcado ? 'border-vr-300 bg-vr-50/60' : 'border-neutral-200'}`}
          >
            {/* Caixa à esquerda com 44px de área de toque; o resto do card abre o item */}
            <label className="flex w-11 shrink-0 cursor-pointer justify-center pt-5">
              <input type="checkbox" checked={marcado} onChange={() => onSelecionar(i)} aria-label={`Selecionar ${i.nome}`} className={caixa} />
            </label>
            <button
              type="button"
              onClick={() => onAbrir(i)}
              className="min-w-0 flex-1 py-3 pr-3 text-left hover:bg-neutral-50/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-vr-500"
            >
              <span className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-600">
                  <IconeBem tipo={i.tipo} itemtype={i.itemtype} size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 break-words font-semibold text-neutral-900">{i.nome}</span>
                    <span className="shrink-0 text-sm tabular-nums text-neutral-800">{i.valor != null ? formatarMoeda(i.valor) : ''}</span>
                  </span>
                  <span className="mt-0.5 block text-xs text-neutral-500">
                    {[i.tipo, i.estado].filter(Boolean).join(' · ')}
                    {' · '}
                    {i.patrimonio ? `patrimônio ${i.patrimonio}` : <span className="font-semibold text-amber-700">sem patrimônio</span>}
                  </span>
                  <span className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-neutral-600">
                    <span className="min-w-0 truncate">
                      <Responsavel i={i} />
                    </span>
                    <span className="min-w-0 truncate">
                      <Departamento i={i} />
                    </span>
                    <span>Compra {i.dataCompra ? formatarData(i.dataCompra) : '—'}</span>
                    <span>
                      Garantia <Garantia ate={i.garantiaAte} />
                    </span>
                    {i.notaFiscal && <span className="col-span-2 truncate">NF {i.notaFiscal}</span>}
                  </span>
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
