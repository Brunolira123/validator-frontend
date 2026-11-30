import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Download, Package, Plus, Printer, Search } from 'lucide-react';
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
import { Carregando, ErroTi, FaixaGlpiFora, IconeBem } from '../../components/ti/Partes';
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
  useMudarParams,
  usePatrimonioTi,
  useSalasTi,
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
  const salas = useSalasTi();
  const [novo, setNovo] = useState(false);
  const [selecionados, setSelecionados] = useState<ReadonlySet<string>>(() => new Set());

  const tipo = params.get('tipo');
  const sala = params.get('sala');
  const responsavel = params.get('resp') ?? '';
  const semPatrimonio = params.get('sem') === '1';

  // Parte da URL atual, não dos params do último render: dois filtros mudados em seguida não se apagam
  const mudar = (chave: string, valor: string | null) => mudarParams({ [chave]: valor });

  const todos = data?.itens ?? [];
  const termo = normalizar(responsavel.trim());
  const linhas = todos
    .filter((i) => !tipo || (ehSlug(tipo) ? slugDe[i.itemtype] === tipo : i.tipo === tipo))
    .filter((i) => !sala || String(i.sala?.id) === sala)
    .filter((i) => !termo || normalizar(i.responsavel?.nome).includes(termo))
    .filter((i) => !semPatrimonio || !i.patrimonio)
    .sort((a, b) => SLUGS.indexOf(slugDe[a.itemtype]) - SLUGS.indexOf(slugDe[b.itemtype]) || a.nome.localeCompare(b.nome, 'pt-BR'));
  const filtrando = !!(tipo || sala || termo || semPatrimonio);
  const valorFiltrado = linhas.reduce((s, i) => s + (i.valor ?? 0), 0);

  // Tipos do bem (Notebook, Mouse...) que aparecem, para o filtro fino
  const tiposDoBem = [...new Set(todos.map((i) => i.tipo).filter((t): t is string => !!t))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

  // Mesmos filtros da tela, no formato do backend
  const filtroApi: FiltroPatrimonioTi = {
    tipo: tipo ?? undefined,
    sala: sala ?? undefined,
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
    <div className="min-w-0">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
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

          <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center">
            <select
              value={tipo ?? ''}
              onChange={(e) => mudar('tipo', e.target.value || null)}
              aria-label="Filtrar por tipo"
              className="min-h-11 rounded-lg border border-neutral-300 bg-white px-3 text-sm md:min-h-9 lg:w-48 focus:outline-none focus:ring-2 focus:ring-vr-500"
            >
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
              value={sala ?? ''}
              onChange={(e) => mudar('sala', e.target.value || null)}
              aria-label="Filtrar por sala"
              className="min-h-11 rounded-lg border border-neutral-300 bg-white px-3 text-sm md:min-h-9 lg:w-48 focus:outline-none focus:ring-2 focus:ring-vr-500"
            >
              <option value="">Todas as salas</option>
              {(salas.data ?? [])
                .slice()
                .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
            </select>
            <div className="relative lg:w-60">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
              <input
                type="search"
                value={responsavel}
                onChange={(e) => mudar('resp', e.target.value || null)}
                placeholder="Responsável"
                aria-label="Filtrar por responsável"
                className="w-full min-h-11 rounded-lg border border-neutral-300 bg-white pl-9 pr-3 text-sm md:min-h-9 focus:outline-none focus:ring-2 focus:ring-vr-500"
              />
            </div>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-neutral-700 md:min-h-9">
              <input
                type="checkbox"
                checked={semPatrimonio}
                onChange={(e) => mudar('sem', e.target.checked ? '1' : null)}
                className="h-4 w-4 rounded border-neutral-300 text-vr-600 focus:ring-vr-500"
              />
              Só sem patrimônio
            </label>
            {filtrando && (
              <button
                type="button"
                // O item aberto (?item=) fica: só os filtros saem
                onClick={() => mudarParams({ tipo: null, sala: null, resp: null, sem: null })}
                className="min-h-11 text-left text-sm font-medium text-vr-700 hover:underline md:min-h-9 lg:ml-auto"
              >
                Limpar filtros
              </button>
            )}
          </div>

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
    <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
      <div className="rounded-xl border border-neutral-200 bg-white p-3 sm:p-4">
        <span className="block text-2xl font-bold tabular-nums text-neutral-900 sm:text-3xl">{t.quantidade}</span>
        <span className="block text-sm text-neutral-700">{t.quantidade === 1 ? 'bem' : 'bens'} no total</span>
      </div>
      <div className="rounded-xl border border-neutral-200 bg-white p-3 sm:p-4" title={t.valor != null ? formatarMoeda(t.valor) : undefined}>
        <span className="block truncate text-xl font-bold tabular-nums text-neutral-900 sm:text-2xl">{t.valor != null ? formatarMoedaCurta(t.valor) : '—'}</span>
        <span className="block text-sm text-neutral-700">valor total</span>
        <span className="block text-xs text-neutral-500">dos bens com valor no GLPI</span>
      </div>
      <button
        type="button"
        aria-pressed={semAtivo}
        disabled={semPatrimonio === 0 && !semAtivo}
        onClick={onSem}
        className={`col-span-2 rounded-xl border p-3 text-left transition-shadow sm:col-span-1 sm:p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 disabled:cursor-default ${
          semPatrimonio > 0 ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-neutral-200 bg-white text-neutral-500'
        } ${semAtivo ? 'border-amber-600 ring-2 ring-amber-600' : 'enabled:hover:shadow-card-hover'}`}
      >
        <span className="block text-2xl font-bold tabular-nums sm:text-3xl">{semPatrimonio}</span>
        <span className="block text-sm">sem patrimônio</span>
      </button>
      <div role="group" aria-label="Por tipo" className="col-span-2 grid grid-cols-2 gap-2 sm:col-span-3 sm:grid-cols-4 sm:gap-3">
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
              title={total?.valor != null ? formatarMoeda(total.valor) : undefined}
              className={`flex min-w-0 items-center gap-3 rounded-xl border bg-white px-3 py-2.5 text-left transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 disabled:cursor-default disabled:opacity-60 ${
                ativo ? 'border-neutral-800 ring-2 ring-neutral-800' : 'border-neutral-200 enabled:hover:shadow-card-hover'
              }`}
            >
              <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-600 sm:flex">
                <IconeBem tipo={null} itemtype={ITEMTYPE[s]} size={18} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm text-neutral-700">
                  <span className="text-lg font-bold tabular-nums text-neutral-900">{n}</span> {n === 1 ? rotuloSlug[s].um : rotuloSlug[s].varios}
                </span>
                <span className="block truncate text-xs text-neutral-500">{total?.valor ? formatarMoedaCurta(total.valor) : 'sem valor'}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Responsavel({ i }: { i: ItemPatrimonioTi }) {
  if (!i.responsavel?.nome) return <span className="text-neutral-400">—</span>;
  if (i.responsavelHerdado)
    return (
      <span className="text-neutral-500" title="Sem responsável próprio: o do computador ligado">
        {i.responsavel.nome} <span className="text-xs">(do PC)</span>
      </span>
    );
  return <span className="text-neutral-800">{i.responsavel.nome}</span>;
}

function Sala({ i }: { i: ItemPatrimonioTi }) {
  if (!i.sala) return <span className="text-neutral-400">—</span>;
  return (
    <span className="inline-flex max-w-full items-center gap-1.5">
      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: i.sala.cor ?? '#64748B' }} />
      <span className="truncate">{i.sala.nome}</span>
    </span>
  );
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
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-neutral-700 md:min-h-9 lg:pl-4">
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
        <span className="text-sm text-neutral-500">
          {marcados} {marcados === 1 ? 'selecionado' : 'selecionados'}
          {foraDoFiltro > 0 && ` (${foraDoFiltro} fora do filtro)`} ·{' '}
          <button type="button" onClick={onLimpar} className="font-medium text-vr-700 hover:underline">
            limpar
          </button>
        </span>
      )}
      <Button type="button" size="sm" className="ml-auto" disabled={marcados === 0} loading={imprimindo} onClick={onImprimir}>
        <Printer size={16} aria-hidden="true" />
        Imprimir etiquetas ({marcados})
      </Button>
    </div>
  );
}

const cel = 'px-2 py-2.5 align-middle first:pl-4 last:pr-4';

/** Tabela a partir de lg; a rolagem horizontal, se precisar, fica dentro do card. */
function Tabela({ linhas, onAbrir, selecionados, onSelecionar }: { linhas: ItemPatrimonioTi[]; onAbrir: (i: ItemPatrimonioTi) => void } & PropsSelecao) {
  return (
    <div className="hidden overflow-x-auto rounded-xl border border-neutral-200 bg-white shadow-card lg:block">
      {/* O bem (ícone, nome e tipo) fica com o que sobra; compra e NF dividem a coluna para caber em 1280px */}
      <table className="w-full min-w-[880px] table-fixed text-sm">
        <colgroup>
          <col className="w-11" />
          <col />
          <col className="w-[5.75rem]" />
          <col className="w-[8.5rem]" />
          <col className="w-[6rem]" />
          <col className="w-[5rem]" />
          <col className="w-[6.25rem]" />
          <col className="w-[5.75rem]" />
          <col className="w-[6.75rem]" />
        </colgroup>
        <thead className="border-b border-neutral-200 bg-neutral-50 text-left text-xs font-semibold uppercase tracking-wide text-neutral-500">
          <tr>
            <th className="pl-4">
              <span className="sr-only">Selecionar</span>
            </th>
            <th className={cel}>Bem</th>
            <th className={cel}>Patrimônio</th>
            <th className={cel}>Responsável</th>
            <th className={cel}>Sala</th>
            <th className={cel}>Estado</th>
            <th className={`${cel} text-right`}>Valor</th>
            <th className={cel}>Compra · NF</th>
            <th className={cel}>Garantia</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {linhas.map((i) => {
            const marcado = selecionados.has(chaveDe(i));
            return (
              <tr
                key={`${i.itemtype}-${i.id}`}
                onClick={() => onAbrir(i)}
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
                      {/* O botão leva o teclado; o clique na linha toda faz o mesmo */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAbrir(i);
                        }}
                        title={i.itemtype === 'Computer' ? 'Abrir a ficha' : 'Editar o patrimônio'}
                        className="block max-w-full truncate rounded text-left font-semibold text-neutral-900 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
                      >
                        {i.nome}
                      </button>
                      {i.tipo && <span className="block truncate text-xs text-neutral-500">{i.tipo}</span>}
                    </span>
                  </span>
                </td>
                <td className={`${cel} truncate`}>
                  {i.patrimonio ? <span className="font-mono text-xs text-neutral-700">{i.patrimonio}</span> : <span className="text-xs font-semibold text-amber-700">sem</span>}
                </td>
                <td className={`${cel} truncate`}>
                  <Responsavel i={i} />
                </td>
                <td className={`${cel} truncate text-neutral-600`}>
                  <Sala i={i} />
                </td>
                <td className={`${cel} truncate text-neutral-600`}>{i.estado ?? <span className="text-neutral-400">—</span>}</td>
                <td className={`${cel} text-right tabular-nums text-neutral-800`}>{i.valor != null ? formatarMoeda(i.valor) : <span className="text-neutral-400">—</span>}</td>
                <td className={`${cel} text-neutral-600`} title={i.notaFiscal ? `NF ${i.notaFiscal}` : undefined}>
                  <span className="block tabular-nums">{i.dataCompra ? formatarData(i.dataCompra) : <span className="text-neutral-400">—</span>}</span>
                  {i.notaFiscal && <span className="block truncate text-xs text-neutral-500">NF {i.notaFiscal}</span>}
                </td>
                <td className={`${cel} tabular-nums`}>
                  <Garantia ate={i.garantiaAte} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Abaixo de lg a tabela vira cards. */
function Cartoes({ linhas, onAbrir, selecionados, onSelecionar }: { linhas: ItemPatrimonioTi[]; onAbrir: (i: ItemPatrimonioTi) => void } & PropsSelecao) {
  return (
    <ul className="space-y-2 lg:hidden">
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
                      <Sala i={i} />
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
