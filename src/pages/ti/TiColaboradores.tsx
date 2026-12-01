import { useEffect, useId, useState, type ReactNode } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, FilePen, Loader2, Mail, MessageCircle, Pencil, Phone, Plus, Search, Trash2, UserMinus, Users, X } from 'lucide-react';
import { tiApi } from '../../api/ti';
import { mensagemErro } from '../../api/erro';
import { mensagemErroBlob } from '../../api/projetos';
import { formatarData } from '../../labels';
import { toast } from '../../stores/toastStore';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ErrorAlert } from '../../components/ErrorAlert';
import { Modal } from '../../components/Modal';
import { FichaEquipamento } from '../../components/ti/FichaEquipamento';
import { FormColaborador } from '../../components/ti/FormColaborador';
import { EditarItem } from '../../components/ti/Perifericos';
import { Carregando, ErroTi, FaixaGlpiFora, IconeBem } from '../../components/ti/Partes';
import {
  baixarArquivo,
  chavesTi,
  equipamentoMinimo,
  formatarMoeda,
  formatarMoedaCurta,
  hojeIso,
  invalidarBens,
  normalizar,
  retryTi,
  slugArquivo,
  slugDe,
  STALE_TI,
  useDepartamentosTi,
  useEquipamentosTi,
  useLarguraMinima,
  useMudarParams,
} from '../../components/ti/comum';
import { COR_SEM_DEPTO, corDepto, formatarTelefone, iniciais, itemComProblema, linkEmail, whatsappDe } from '../../components/ti/colaborador';
import { rotuloVinculo, soDigitos, tomVinculo } from '../../components/ti/documento';
import { campo } from '../../components/ti/patrimonioForm';
import type { ColaboradorTi, ItemColaboradorTi, ItemtypeTi, VinculoTi } from '../../types/ti';

const MAX_CHIPS = 3;
const ITEMTYPE: Record<ItemColaboradorTi['tipoItem'], ItemtypeTi> = {
  computador: 'Computer',
  monitor: 'Monitor',
  periferico: 'Peripheral',
  impressora: 'Printer',
};
const nomeTipoItem: Record<ItemtypeTi, string> = { Computer: 'Computador', Monitor: 'Monitor', Peripheral: 'Periférico', Printer: 'Impressora' };

/** Nome do item, ou "Computador #12" com o GLPI fora. */
const nomeItem = (i: ItemColaboradorTi) => i.nome ?? `${nomeTipoItem[i.itemtype]} #${i.id}`;

const problemaNoItem = (i: ItemColaboradorTi) => itemComProblema(i.status) || (i.avisos ?? []).some((a) => a.nivel === 'PROBLEMA');

/** Por que o termo do colaborador não sai (o backend responde 400 nos dois). */
function motivoSemTermo(c: ColaboradorTi) {
  if (c.quantidadeItens === 0) return 'Sem itens sob responsabilidade';
  if (!c.vinculo) return 'Defina o vínculo (CLT, PJ…) no cadastro primeiro';
  return null;
}

/** TI Interna → Colaboradores: quem tem o quê, agrupado por departamento, com contato e termo. */
export default function TiColaboradores() {
  const [params] = useSearchParams();
  const mudarParams = useMudarParams();
  const mudar = (chave: string, valor: string | null) => mudarParams({ [chave]: valor });
  const busca = params.get('q') ?? '';
  const vinculo = params.get('vinculo') as VinculoTi | 'SEM' | null;
  const semEquipamento = params.get('sem') === '1';
  const desligados = params.get('desligados') === '1';
  const selecionadoId = params.get('c') ? Number(params.get('c')) : null;

  const lista = useQuery({
    queryKey: chavesTi.colaboradores({ incluirDesligados: desligados }),
    queryFn: () => tiApi.colaboradores(desligados ? { incluirDesligados: true } : {}),
    staleTime: STALE_TI,
    retry: retryTi,
    // Ao mostrar os desligados, a lista atual fica até a nova chegar
    placeholderData: (anterior) => anterior,
  });
  const departamentos = useDepartamentosTi();
  const largo = useLarguraMinima(1024);
  const [novo, setNovo] = useState(false);

  const todos = lista.data?.itens ?? [];
  const termo = normalizar(busca.trim());
  const digitos = soDigitos(busca);
  const casaBusca = (c: ColaboradorTi) =>
    !termo ||
    [c.nome, c.cargo, c.email, c.telefone, c.whatsapp, c.ramal].some((v) => normalizar(v).includes(termo)) ||
    (digitos.length >= 3 && [c.telefone, c.whatsapp, c.ramal].some((v) => soDigitos(v ?? '').includes(digitos)));
  const buscados = todos.filter(casaBusca);
  const linhas = buscados
    .filter((c) => !vinculo || (vinculo === 'SEM' ? !c.vinculo : c.vinculo === vinculo))
    .filter((c) => !semEquipamento || c.quantidadeItens === 0);

  // Topo: só os ativos (os desligados não têm itens)
  const ativos = todos.filter((c) => c.ativo);
  const comEquipamento = ativos.filter((c) => c.quantidadeItens > 0).length;
  const valor = ativos.reduce((s, c) => s + (c.valorTotal ?? 0), 0);
  const contaVinculo = (v: VinculoTi | 'SEM') => buscados.filter((c) => (v === 'SEM' ? !c.vinculo : c.vinculo === v)).length;
  const semEquipamentoN = buscados.filter((c) => c.quantidadeItens === 0).length;

  // Grupos na ordem dos departamentos; quem não tem fica por último
  const ordemDepto = new Map((departamentos.data ?? []).map((d, i) => [d.id, i]));
  const grupos = new Map<string, { nome: string; cor: string; ordem: number; itens: ColaboradorTi[] }>();
  for (const c of linhas) {
    const k = c.departamento?.id != null ? String(c.departamento.id) : 'sem';
    if (!grupos.has(k)) {
      grupos.set(k, {
        nome: c.departamento?.nome ?? 'Sem departamento',
        cor: c.departamento?.cor ?? COR_SEM_DEPTO,
        ordem: c.departamento?.id != null ? (ordemDepto.get(c.departamento.id) ?? 999) : 1000,
        itens: [],
      });
    }
    grupos.get(k)!.itens.push(c);
  }
  const emOrdem = [...grupos.values()].sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'));
  for (const g of emOrdem) g.itens.sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, 'pt-BR'));

  const selecionado = selecionadoId != null ? (todos.find((c) => c.id === selecionadoId) ?? null) : null;
  const abrir = (c: ColaboradorTi) => mudar('c', selecionadoId === c.id ? null : String(c.id));
  const fechar = () => mudar('c', null);

  const chips: { v: VinculoTi | 'SEM' | null; rotulo: string; n: number }[] = [
    { v: null, rotulo: 'Todos', n: buscados.length },
    ...(['CLT', 'PJ', 'ESTAGIO', 'OUTRO'] as const).map((v) => ({ v, rotulo: rotuloVinculo[v], n: contaVinculo(v) })),
    { v: 'SEM' as const, rotulo: 'Sem vínculo', n: contaVinculo('SEM') },
  ].filter((c) => c.v === null || c.v === 'CLT' || c.v === 'PJ' || c.v === 'ESTAGIO' || c.n > 0 || c.v === vinculo);

  const painel = selecionadoId != null && (
    <DetalheColaborador key={selecionadoId} id={selecionadoId} resumo={selecionado} todos={todos} onFechar={fechar} telaCheia={!largo} />
  );

  return (
    <div className="min-w-0">
      <div className={`min-w-0 ${largo && painel ? 'grid grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] items-start gap-5' : ''}`}>
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-neutral-900">Colaboradores</h1>
              <p className="mt-1 text-sm text-neutral-500">
                {lista.data
                  ? [
                      `${ativos.length} ${ativos.length === 1 ? 'pessoa' : 'pessoas'}`,
                      `${comEquipamento} com equipamento`,
                      `${formatarMoedaCurta(valor)} sob responsabilidade`,
                    ].join(' · ')
                  : 'Quem tem o quê, com contato e termo de responsabilidade'}
              </p>
            </div>
            <Button onClick={() => setNovo(true)}>
              <Plus size={16} aria-hidden="true" />
              Colaborador
            </Button>
          </div>

          {lista.data && <FaixaGlpiFora fonteDisponivel={lista.data.fonteDisponivel} />}

          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
              <input
                type="search"
                value={busca}
                onChange={(e) => mudar('q', e.target.value || null)}
                placeholder="Nome, e-mail, telefone..."
                aria-label="Buscar colaborador"
                className="w-full min-h-11 rounded-lg border border-neutral-300 bg-white pl-9 pr-3 text-sm md:min-h-9 focus:outline-none focus:ring-2 focus:ring-vr-500"
              />
            </div>
            <div role="group" aria-label="Filtrar por vínculo" className="flex flex-wrap gap-1.5">
              {chips.map((c) => {
                const ativo = vinculo === c.v;
                return (
                  <button
                    key={c.v ?? 'todos'}
                    type="button"
                    aria-pressed={ativo}
                    onClick={() => mudar('vinculo', c.v)}
                    className={`inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-full border px-3 text-sm transition-colors md:min-h-9 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 ${
                      ativo ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                    }`}
                  >
                    {c.rotulo}
                    {c.v !== null && <span className={`tabular-nums ${ativo ? 'text-white/80' : 'text-neutral-500'}`}>· {c.n}</span>}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              aria-pressed={semEquipamento}
              onClick={() => mudar('sem', semEquipamento ? null : '1')}
              className={`inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-full border px-3 text-sm transition-colors md:min-h-9 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 ${
                semEquipamento ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              Sem equipamento <span className={`tabular-nums ${semEquipamento ? 'text-white/80' : 'text-neutral-500'}`}>· {semEquipamentoN}</span>
            </button>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 px-1 text-sm text-neutral-700 md:min-h-9">
              <input
                type="checkbox"
                checked={desligados}
                onChange={(e) => mudar('desligados', e.target.checked ? '1' : null)}
                className="h-4 w-4 rounded border-neutral-300 text-vr-600 focus:ring-vr-500"
              />
              Mostrar desligados
            </label>
          </div>

          {lista.isLoading && <Carregando texto="Carregando os colaboradores..." />}
          {lista.error && <ErroTi erro={lista.error} fallback="Erro ao carregar os colaboradores" />}

          {lista.data && todos.length === 0 && (
            <Card>
              <div className="py-8 text-center">
                <Users size={32} className="mx-auto text-neutral-300" aria-hidden="true" />
                <p className="mt-3 font-semibold text-neutral-800">Nenhum colaborador ainda</p>
                <p className="mt-1 text-sm text-neutral-500">Cadastre as pessoas para dar a elas os equipamentos e gerar o termo.</p>
              </div>
            </Card>
          )}
          {lista.data && todos.length > 0 && linhas.length === 0 && (
            <p className="rounded-xl border border-dashed border-neutral-300 bg-white px-4 py-8 text-center text-sm text-neutral-500">
              Ninguém com esses filtros.
            </p>
          )}

          <div className="space-y-5">
            {emOrdem.map((g) => (
              <section key={g.nome} aria-label={`${g.nome}: ${g.itens.length}`}>
                <h2 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide" style={{ color: g.cor }}>
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: g.cor }} />
                  {g.nome}
                  <span className="text-neutral-500">· {g.itens.length}</span>
                </h2>
                <ul
                  className={`grid gap-3 ${
                    largo && painel ? 'grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))]'
                  }`}
                >
                  {g.itens.map((c) => (
                    <CartaoColaborador key={c.id} c={c} selecionado={c.id === selecionadoId} onAbrir={() => abrir(c)} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>

        {largo && painel && <div className="sticky top-4 max-h-[calc(100dvh-2rem)] min-w-0 overflow-y-auto">{painel}</div>}
      </div>

      {!largo && painel}
      {novo && <FormColaborador onClose={() => setNovo(false)} onSalvo={(c) => mudar('c', String(c.id))} />}
    </div>
  );
}

function Avatar({ nome, cor, tamanho = 'md' }: { nome: string; cor: string; tamanho?: 'md' | 'lg' }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${tamanho === 'lg' ? 'h-14 w-14 text-lg' : 'h-10 w-10 text-sm'}`}
      style={{ backgroundColor: cor }}
    >
      {iniciais(nome)}
    </span>
  );
}

function SeloVinculoC({ v }: { v: VinculoTi | null | undefined }) {
  if (!v) return null;
  return (
    <span className={`inline-flex shrink-0 items-center rounded px-1.5 text-[11px] font-semibold leading-[1.125rem] ring-1 ring-inset ${tomVinculo[v]}`}>
      {rotuloVinculo[v]}
    </span>
  );
}

const botaoContato =
  'inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 md:min-h-8 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500';

function CartaoColaborador({ c, selecionado, onAbrir }: { c: ColaboradorTi; selecionado: boolean; onAbrir: () => void }) {
  const chips = c.itens.slice(0, MAX_CHIPS);
  const resto = c.itens.length - chips.length;
  const email = linkEmail(c.email);
  const wpp = whatsappDe(c);
  return (
    <li
      onClick={onAbrir}
      className={`relative flex min-w-0 cursor-pointer flex-col rounded-xl border bg-white p-3.5 shadow-card transition-shadow hover:shadow-card-hover ${
        selecionado ? 'border-vr-500 ring-2 ring-vr-500' : 'border-neutral-200'
      } ${c.ativo ? '' : 'opacity-60'}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <Avatar nome={c.nome} cor={corDepto(c)} />
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-1.5">
            {/* O nome é o botão (teclado e leitor de tela); o card inteiro também abre */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAbrir();
              }}
              aria-pressed={selecionado}
              className="min-w-0 truncate text-left font-semibold text-neutral-900 focus:outline-none focus-visible:underline"
            >
              {c.nome}
            </button>
            <SeloVinculoC v={c.vinculo} />
          </p>
          <p className="truncate text-sm text-neutral-500">
            {c.ativo ? (c.cargo ?? <span className="text-neutral-400">sem cargo</span>) : `desligado${c.desligadoEm ? ` em ${formatarData(c.desligadoEm)}` : ''}`}
          </p>
        </div>
      </div>

      {c.itens.length > 0 ? (
        <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Equipamentos">
          {chips.map((i) => {
            const ruim = problemaNoItem(i);
            return (
              <li
                key={`${i.itemtype}-${i.id}`}
                title={[nomeItem(i), ...(i.avisos ?? []).map((a) => a.mensagem)].join(' · ')}
                className={`inline-flex min-w-0 max-w-full items-center gap-1 rounded-md px-2 py-0.5 text-xs ${
                  ruim ? 'bg-red-50 font-medium text-red-700 ring-1 ring-inset ring-red-200' : 'bg-neutral-100 text-neutral-700'
                }`}
              >
                <IconeBem tipo={i.tipo} itemtype={i.itemtype} size={12} className="shrink-0" />
                <span className="truncate">{nomeItem(i)}</span>
              </li>
            );
          })}
          {resto > 0 && <li className="rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-600">+{resto}</li>}
        </ul>
      ) : (
        c.ativo && <p className="mt-2.5 text-xs text-neutral-400">Sem equipamento</p>
      )}

      {(email || wpp || c.ramal) && (
        <div className="mt-auto flex flex-wrap gap-1.5 pt-3" onClick={(e) => e.stopPropagation()}>
          {email && (
            <a href={email} className={botaoContato} aria-label={`E-mail para ${c.nome}`}>
              <Mail size={13} aria-hidden="true" />
              e-mail
            </a>
          )}
          {wpp && (
            <a href={wpp} target="_blank" rel="noreferrer" className={botaoContato} aria-label={`WhatsApp de ${c.nome}`}>
              <MessageCircle size={13} aria-hidden="true" />
              WhatsApp
            </a>
          )}
          {c.ramal && (
            <span className={`${botaoContato} cursor-default hover:bg-white`} title={`Ramal ${c.ramal}`}>
              <Phone size={13} aria-hidden="true" />
              ramal {c.ramal}
            </span>
          )}
        </div>
      )}
    </li>
  );
}

/** O painel ao lado da lista (tela cheia abaixo de 1024px), com os termos (GET /{id}). */
function DetalheColaborador({
  id,
  resumo,
  todos,
  onFechar,
  telaCheia,
}: {
  id: number;
  resumo: ColaboradorTi | null;
  todos: ColaboradorTi[];
  onFechar: () => void;
  telaCheia: boolean;
}) {
  const queryClient = useQueryClient();
  const { data, error, isLoading } = useQuery({
    queryKey: chavesTi.colaborador(id),
    queryFn: () => tiApi.colaborador(id),
    staleTime: STALE_TI,
    retry: retryTi,
  });
  const equipamentos = useEquipamentosTi();
  const c = data ?? resumo;
  const [editando, setEditando] = useState(false);
  const [desligando, setDesligando] = useState(false);
  const [apagando, setApagando] = useState(false);
  // O item aberto vale só na navegação em que foi aberto: o link do responsável na ficha troca a URL e a ficha fecha
  const location = useLocation();
  const [aberto, setAberto] = useState<{ item: ItemColaboradorTi; chave: string } | null>(null);
  const itemAberto = aberto?.chave === location.key ? aberto.item : null;
  const setItemAberto = (item: ItemColaboradorTi | null) => setAberto(item ? { item, chave: location.key } : null);
  const [gerando, setGerando] = useState<string | null>(null);

  // No celular o painel cobre a tela: o fundo não rola e o Esc volta
  useEffect(() => {
    if (!telaCheia) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = antes;
    };
  }, [telaCheia]);

  /** novo=false: só baixa o arquivo guardado (não entra no histórico). */
  const termo = async (chave: string, gerar: () => Promise<Blob>, nome: string, novo = true) => {
    setGerando(chave);
    try {
      baixarArquivo(await gerar(), nome);
      if (novo) queryClient.invalidateQueries({ queryKey: chavesTi.colaborador(id) });
    } catch (e) {
      toast(await mensagemErroBlob(e, novo ? 'Erro ao gerar o termo' : 'Erro ao baixar o termo'), 'erro');
    } finally {
      setGerando(null);
    }
  };

  const apagar = useMutation({
    mutationFn: () => tiApi.apagarColaborador(id),
    onSuccess: () => {
      toast(`${c?.nome} apagado`);
      queryClient.invalidateQueries({ queryKey: ['ti', 'colaboradores'] });
      setApagando(false);
      onFechar();
    },
  });

  const pc = itemAberto?.tipoItem === 'computador'
    ? (equipamentos.data?.itens.find((e) => e.id === itemAberto.id) ?? equipamentoMinimo(itemAberto.id, nomeItem(itemAberto), c?.nome ?? null))
    : null;

  const conteudo = !c ? (
    <div className="p-5">
      {isLoading && <Carregando />}
      {error && <ErroTi erro={error} fallback="Erro ao carregar o colaborador" />}
    </div>
  ) : (
    <div className="space-y-5 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <Avatar nome={c.nome} cor={corDepto(c)} tamanho="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-xl font-bold text-neutral-900">{c.nome}</h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm text-neutral-500">
            <SeloVinculoC v={c.vinculo} />
            <span>
              {[c.departamento?.nome ?? 'sem departamento', c.inicio && `desde ${formatarData(c.inicio)}`].filter(Boolean).join(' · ')}
            </span>
          </p>
          {!c.ativo && (
            <p className="mt-1 inline-flex rounded bg-neutral-100 px-1.5 text-xs font-semibold text-neutral-600">
              desligado{c.desligadoEm ? ` em ${formatarData(c.desligadoEm)}` : ''}
            </p>
          )}
        </div>
        {!telaCheia && (
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar"
            className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-50 hover:text-neutral-600"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
        <Dado rotulo="E-mail">{c.email && <a href={`mailto:${c.email}`} className="break-all text-neutral-900 hover:underline">{c.email}</a>}</Dado>
        <Dado rotulo="WhatsApp">{formatarTelefone(c.whatsapp)}</Dado>
        <Dado rotulo="Telefone">{formatarTelefone(c.telefone)}</Dado>
        <Dado rotulo="Ramal">{c.ramal}</Dado>
        <Dado rotulo="Cargo">{c.cargo}</Dado>
        <Dado rotulo={c.documentoTipo ?? 'CPF/CNPJ'}>{c.documento && <span className="font-mono text-[13px] text-neutral-700">{c.documento}</span>}</Dado>
        {c.observacao && <Dado rotulo="Observação">{c.observacao}</Dado>}
      </dl>

      <div className="flex flex-wrap gap-2">
        {c.email && (
          <a href={`mailto:${c.email}`} className={`${botaoContato} md:min-h-9 md:px-3 md:text-sm`}>
            <Mail size={15} aria-hidden="true" />
            E-mail
          </a>
        )}
        {whatsappDe(c) && (
          <a href={whatsappDe(c)!} target="_blank" rel="noreferrer" className={`${botaoContato} md:min-h-9 md:px-3 md:text-sm`}>
            <MessageCircle size={15} aria-hidden="true" />
            WhatsApp
          </a>
        )}
        <button type="button" onClick={() => setEditando(true)} className={`${botaoContato} md:min-h-9 md:px-3 md:text-sm`}>
          <Pencil size={14} aria-hidden="true" />
          Editar
        </button>
      </div>

      <section>
        <h3 className="mb-1 border-b border-neutral-200 pb-1.5 text-xs font-semibold uppercase tracking-wide text-neutral-500">
          Equipamentos sob responsabilidade{c.valorTotal ? ` · ${formatarMoeda(c.valorTotal)}` : ''}
        </h3>
        {c.itens.length === 0 ? (
          <p className="py-2 text-sm text-neutral-500">Nenhum item com {c.nome.split(' ')[0]}.</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {c.itens.map((i) => {
              const aviso = (i.avisos ?? []).find((a) => a.nivel === 'PROBLEMA') ?? (i.avisos ?? [])[0];
              return (
                <li key={`${i.itemtype}-${i.id}`}>
                  <button
                    type="button"
                    onClick={() => setItemAberto(i)}
                    className="flex w-full min-h-12 items-center gap-2.5 py-2 text-left hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-vr-500"
                  >
                    <IconeBem tipo={i.tipo} itemtype={i.itemtype} size={16} className="shrink-0 text-neutral-500" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-neutral-900">{nomeItem(i)}</span>
                      <span className="block truncate text-xs text-neutral-500">
                        {[
                          i.tipo ?? nomeTipoItem[i.itemtype],
                          i.patrimonio ? `patrimônio ${i.patrimonio}` : 'sem patrimônio',
                          i.herdado && i.computador && `do ${i.computador.nome}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    {aviso ? (
                      <span
                        title={aviso.mensagem}
                        className={`max-w-[9rem] shrink-0 truncate rounded px-1.5 text-[11px] font-semibold leading-[1.125rem] ${
                          aviso.nivel === 'PROBLEMA' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {aviso.mensagem}
                      </span>
                    ) : (
                      <span className="shrink-0 text-xs tabular-nums text-neutral-500">{i.valor != null ? formatarMoeda(i.valor) : '—'}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h3 className="mb-1 border-b border-neutral-200 pb-1.5 text-xs font-semibold uppercase tracking-wide text-neutral-500">Termos</h3>
        {!data ? (
          <p className="py-2 text-sm text-neutral-400">Carregando...</p>
        ) : (data.termos ?? []).length === 0 ? (
          <p className="py-2 text-sm text-neutral-500">Nenhum termo gerado ainda.</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {(data.termos ?? []).map((t) => {
              const unico = t.escopo === 'ITEM' && t.itens.length > 0 ? t.itens[0] : null;
              const podeRefazer = t.escopo === 'COLABORADOR' || (unico?.id != null);
              const chave = `termo-${t.id}`;
              return (
                <li key={t.id} className="flex items-center gap-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-neutral-900">
                      {t.escopo === 'COLABORADOR' ? 'Termo de responsabilidade' : `Termo · ${unico?.nome ?? 'item'}`}
                    </span>
                    <span className="block truncate text-xs text-neutral-500">
                      {t.itens.length} {t.itens.length === 1 ? 'item' : 'itens'} · gerado em {formatarData(t.geradoEm.slice(0, 10))} por{' '}
                      {t.geradoPorNome ?? t.geradoPor}
                    </span>
                    {!t.arquivado && (
                      <span className="block text-xs text-amber-800">
                        sem arquivo (gerado antes da 1.14.1)
                        {podeRefazer && c.ativo && <span className="text-neutral-500"> · gerar de novo sai com os itens de hoje</span>}
                      </span>
                    )}
                  </span>
                  {t.arquivado ? (
                    // 1.14.1 em diante: o arquivo guardado, byte a byte
                    <button
                      type="button"
                      disabled={gerando !== null}
                      title="Baixa o PDF guardado, como foi gerado"
                      onClick={() =>
                        termo(
                          chave,
                          () => tiApi.termoArquivadoPdf(t.id),
                          `termo-${slugArquivo(t.escopo === 'COLABORADOR' ? c.nome : (unico?.nome ?? 'item'))}-${t.geradoEm.slice(0, 10)}.pdf`,
                          false,
                        )
                      }
                      className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-neutral-300 bg-white px-3 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 md:min-h-9"
                    >
                      {gerando === chave && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                      PDF
                    </button>
                  ) : (
                    podeRefazer &&
                    c.ativo && (
                      <button
                        type="button"
                        disabled={gerando !== null}
                        title="Sai com os itens de hoje, não com os do termo original"
                        onClick={() =>
                          t.escopo === 'COLABORADOR'
                            ? termo(chave, () => tiApi.termoColaboradorPdf(c.id), `termo-${slugArquivo(c.nome)}-${hojeIso()}.pdf`)
                            : termo(
                                chave,
                                () => tiApi.termoPdf(slugDe[unico!.itemtype], unico!.id!),
                                `termo-${slugArquivo(unico!.nome ?? 'item')}-${hojeIso()}.pdf`,
                              )
                        }
                        className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-neutral-300 bg-white px-3 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 md:min-h-9"
                      >
                        {gerando === chave && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                        Gerar de novo
                      </button>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {c.ativo && (
        <div className="flex flex-col items-start gap-2">
          <span title={motivoSemTermo(c) ?? undefined} className="inline-flex">
            <Button
              onClick={() => termo('novo', () => tiApi.termoColaboradorPdf(c.id), `termo-${slugArquivo(c.nome)}-${hojeIso()}.pdf`)}
              disabled={!!motivoSemTermo(c) || gerando !== null}
              loading={gerando === 'novo'}
            >
              <FilePen size={15} aria-hidden="true" />
              Gerar termo ({c.quantidadeItens} {c.quantidadeItens === 1 ? 'item' : 'itens'})
              {motivoSemTermo(c) && <span className="sr-only">: {motivoSemTermo(c)}</span>}
            </Button>
          </span>
          {motivoSemTermo(c) && <span className="text-xs text-neutral-500">{motivoSemTermo(c)}</span>}
          <Button variant="secondary" onClick={() => setDesligando(true)}>
            <UserMinus size={15} aria-hidden="true" />
            Desligamento · checklist de devolução
          </Button>
          {c.quantidadeItens === 0 && (
            <button
              type="button"
              onClick={() => setApagando(true)}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-red-700 hover:underline md:min-h-8"
            >
              <Trash2 size={14} aria-hidden="true" />
              Apagar cadastro
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {telaCheia ? (
        <div role="dialog" aria-modal="true" aria-label={c?.nome ?? 'Colaborador'} className="fixed inset-0 z-[55] flex flex-col bg-white">
          <div className="flex items-center gap-1 border-b border-neutral-200 px-2 pb-1 pt-[max(0.25rem,env(safe-area-inset-top))]">
            <button
              type="button"
              onClick={onFechar}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
            >
              <ArrowLeft size={18} aria-hidden="true" />
              Colaboradores
            </button>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">{conteudo}</div>
        </div>
      ) : (
        <aside aria-label={c?.nome ?? 'Colaborador'} className="rounded-xl border border-neutral-200 bg-white shadow-card">
          {conteudo}
        </aside>
      )}

      {editando && c && <FormColaborador colaborador={data ?? c} onClose={() => setEditando(false)} />}
      {desligando && c && <DialogoDesligamento c={data ?? c} todos={todos} onClose={() => setDesligando(false)} />}
      {apagando && c && (
        <Modal title={`Apagar ${c.nome}?`} onClose={() => setApagando(false)}>
          <div className="space-y-4 p-4 sm:p-6">
            <p className="text-sm text-neutral-700">O cadastro sai do portal. Os termos gerados continuam na auditoria dos itens.</p>
            {apagar.error && <ErrorAlert>{mensagemErro(apagar.error, 'Erro ao apagar')}</ErrorAlert>}
            <div className="acoes-modal flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setApagando(false)}>
                Cancelar
              </Button>
              <Button variant="danger" onClick={() => apagar.mutate()} loading={apagar.isPending}>
                Apagar
              </Button>
            </div>
          </div>
        </Modal>
      )}

      <FichaEquipamento equipamento={pc} onClose={() => setItemAberto(null)} />
      {itemAberto && itemAberto.tipoItem !== 'computador' && (
        <EditarItem
          key={`${itemAberto.itemtype}-${itemAberto.id}`}
          itemtype={ITEMTYPE[itemAberto.tipoItem]}
          id={itemAberto.id}
          nome={nomeItem(itemAberto)}
          onClose={() => setItemAberto(null)}
        />
      )}
    </>
  );
}

function Dado({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-neutral-500">{rotulo}</dt>
      <dd className="min-w-0 break-words text-neutral-900">{children || <span className="text-neutral-400">—</span>}</dd>
    </>
  );
}

/**
 * Checklist de devolução: cada item conferido, e o destino de todos (estoque ou outro colaborador ativo). O backend
 * marca o desligamento e move os itens; se o GLPI falhar no meio, o colaborador continua ativo com o que faltou.
 */
function DialogoDesligamento({ c, todos, onClose }: { c: ColaboradorTi; todos: ColaboradorTi[]; onClose: () => void }) {
  const ids = useId();
  const queryClient = useQueryClient();
  const [data, setData] = useState(hojeIso());
  const [conferidos, setConferidos] = useState<ReadonlySet<string>>(() => new Set());
  const [destino, setDestino] = useState<'ESTOQUE' | 'COLABORADOR'>('ESTOQUE');
  const [para, setPara] = useState('');
  const outros = todos.filter((o) => o.ativo && o.id !== c.id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const chave = (i: ItemColaboradorTi) => `${i.itemtype}-${i.id}`;
  const todosConferidos = c.itens.every((i) => conferidos.has(chave(i)));
  const falta = !data ? 'Informe a data' : !todosConferidos ? 'Confira todos os itens' : destino === 'COLABORADOR' && !para ? 'Escolha quem fica com os itens' : null;

  const desligar = useMutation({
    mutationFn: () => tiApi.desligarColaborador(c.id, data, destino === 'ESTOQUE' ? 'ESTOQUE' : Number(para)),
    onSuccess: (r) => {
      invalidarBens(queryClient);
      const n = r.movimentos.length;
      const quem = outros.find((o) => String(o.id) === para)?.nome;
      toast(
        n === 0
          ? `${c.nome} desligado`
          : `${c.nome} desligado · ${n} ${n === 1 ? 'item' : 'itens'} ${destino === 'ESTOQUE' ? 'no estoque' : `com ${quem}`}`,
      );
      onClose();
    },
    // Falha no meio: parte dos itens já pode ter saído
    onError: () => invalidarBens(queryClient),
  });

  return (
    <Modal title={`Desligamento · ${c.nome}`} onClose={onClose} size="2xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!falta) desligar.mutate();
        }}
        className="space-y-5 p-4 sm:p-6"
      >
        <div className="sm:max-w-[12rem]">
          <label htmlFor={`${ids}-data`} className="mb-1 block text-sm font-medium text-neutral-700">
            Data do desligamento
          </label>
          <input id={`${ids}-data`} type="date" value={data} onChange={(e) => setData(e.target.value)} className={campo} />
        </div>

        {c.itens.length > 0 ? (
          <fieldset>
            <legend className="mb-1 flex w-full items-center justify-between gap-2 text-sm font-semibold text-neutral-900">
              Devolução · {conferidos.size} de {c.itens.length} conferidos
              <button
                type="button"
                onClick={() => setConferidos(todosConferidos ? new Set() : new Set(c.itens.map(chave)))}
                className="min-h-9 text-xs font-semibold text-vr-700 hover:underline"
              >
                {todosConferidos ? 'desmarcar todos' : 'marcar todos'}
              </button>
            </legend>
            <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">
              {c.itens.map((i) => (
                <li key={chave(i)}>
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-neutral-50">
                    <input
                      type="checkbox"
                      checked={conferidos.has(chave(i))}
                      onChange={(e) =>
                        setConferidos((s) => {
                          const n = new Set(s);
                          if (e.target.checked) n.add(chave(i));
                          else n.delete(chave(i));
                          return n;
                        })
                      }
                      className="h-5 w-5 shrink-0 rounded border-neutral-300 text-vr-600 focus:ring-vr-500"
                    />
                    <IconeBem tipo={i.tipo} itemtype={i.itemtype} size={16} className="shrink-0 text-neutral-500" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-neutral-900">{nomeItem(i)}</span>
                      <span className="block truncate text-xs text-neutral-500">
                        {[i.tipo ?? nomeTipoItem[i.itemtype], i.patrimonio ? `patrimônio ${i.patrimonio}` : 'sem patrimônio', i.herdado && i.computador && `junto com ${i.computador.nome}`]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ) : (
          <p className="rounded-lg border border-dashed border-neutral-300 px-3 py-2.5 text-sm text-neutral-600">{c.nome} não tem itens: só o cadastro é desligado.</p>
        )}

        {c.itens.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-semibold text-neutral-900">Para onde vão os itens</legend>
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-neutral-200 px-3 py-2.5 has-[:checked]:border-vr-500 has-[:checked]:bg-vr-50/40">
              <input type="radio" name={`${ids}-destino`} checked={destino === 'ESTOQUE'} onChange={() => setDestino('ESTOQUE')} className="mt-0.5 h-4 w-4 text-vr-600 focus:ring-vr-500" />
              <span className="text-sm">
                <span className="block font-medium text-neutral-900">Estoque</span>
                <span className="block text-xs text-neutral-500">Ficam sem responsável e com o estado Estoque no GLPI</span>
              </span>
            </label>
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-neutral-200 px-3 py-2.5 has-[:checked]:border-vr-500 has-[:checked]:bg-vr-50/40">
              <input
                type="radio"
                name={`${ids}-destino`}
                checked={destino === 'COLABORADOR'}
                onChange={() => setDestino('COLABORADOR')}
                className="mt-0.5 h-4 w-4 text-vr-600 focus:ring-vr-500"
              />
              <span className="min-w-0 flex-1 text-sm">
                <span className="block font-medium text-neutral-900">Outro colaborador</span>
                {destino === 'COLABORADOR' && (
                  <select
                    value={para}
                    onChange={(e) => setPara(e.target.value)}
                    aria-label="Colaborador que fica com os itens"
                    className={`${campo} mt-2`}
                  >
                    <option value="">Escolha...</option>
                    {outros.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.nome}
                        {o.departamento ? ` · ${o.departamento.nome}` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </span>
            </label>
          </fieldset>
        )}

        {desligar.error && <ErrorAlert>{mensagemErro(desligar.error, 'Erro ao desligar')}</ErrorAlert>}

        <div className="acoes-modal flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          {falta && <span className="text-xs text-neutral-500 sm:mr-auto">{falta}</span>}
          <Button type="button" variant="secondary" onClick={onClose} disabled={desligar.isPending}>
            Cancelar
          </Button>
          <Button type="submit" variant="danger" disabled={!!falta} loading={desligar.isPending}>
            <UserMinus size={15} aria-hidden="true" />
            Desligar
          </Button>
        </div>
      </form>
    </Modal>
  );
}
