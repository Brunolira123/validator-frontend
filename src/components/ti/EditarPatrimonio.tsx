import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { History, Plus } from 'lucide-react';
import { tiApi } from '../../api/ti';
import { mensagemErro } from '../../api/erro';
import { toast } from '../../stores/toastStore';
import { Button } from '../Button';
import { ErrorAlert } from '../ErrorAlert';
import { Modal } from '../Modal';
import type { FichaEquipamentoTi, PatrimonioRequest } from '../../types/ti';
import { chavesTi, formatarColeta, formatarMoeda, retryTi, STALE_TI } from './comum';

interface Props {
  ficha: FichaEquipamentoTi;
  onClose: () => void;
  /** Recebe a ficha que o backend devolve depois de gravar. */
  onSalvo: (ficha: FichaEquipamentoTi) => void;
}

/** O formulário trabalha com texto; vazio vira null na hora de comparar e de enviar. */
interface Form {
  patrimonio: string;
  estadoId: string;
  responsavel: string;
  responsavelDesde: string;
  responsavelObservacao: string;
  dataCompra: string;
  fornecedor: string;
  notaFiscal: string;
  valor: number | null;
  garantiaInicio: string;
  garantiaMeses: string;
  garantiaVitalicia: boolean;
}

function doFicha(f: FichaEquipamentoTi): Form {
  const a = f.aquisicao;
  return {
    patrimonio: f.patrimonio ?? '',
    estadoId: f.estadoId != null ? String(f.estadoId) : '',
    responsavel: f.responsavel?.nome ?? '',
    responsavelDesde: f.responsavel?.desde ?? '',
    responsavelObservacao: f.responsavel?.observacao ?? '',
    dataCompra: a?.dataCompra ?? '',
    fornecedor: a?.fornecedor ?? '',
    notaFiscal: a?.notaFiscal ?? '',
    valor: a?.valor ?? null,
    garantiaInicio: a?.garantiaInicio ?? '',
    // Vitalícia pode vir como -1 meses; o formulário só mostra meses positivos
    garantiaMeses: a?.garantiaMeses && a.garantiaMeses > 0 ? String(a.garantiaMeses) : '',
    garantiaVitalicia: a?.garantiaVitalicia ?? false,
  };
}

const texto = (s: string) => (s.trim() === '' ? null : s.trim());
const inteiro = (s: string) => (s.trim() === '' ? null : Number(s));

/** Só o que mudou: ausente não muda no backend; campo esvaziado vai como null. */
function diferencas(antes: Form, depois: Form): PatrimonioRequest {
  const corpo: PatrimonioRequest = {};
  const raiz = ['patrimonio', 'responsavel', 'responsavelDesde', 'responsavelObservacao'] as const;
  for (const c of raiz) if (texto(antes[c]) !== texto(depois[c])) corpo[c] = texto(depois[c]);
  if (inteiro(antes.estadoId) !== inteiro(depois.estadoId)) corpo.estadoId = inteiro(depois.estadoId);

  const aq: NonNullable<PatrimonioRequest['aquisicao']> = {};
  for (const c of ['dataCompra', 'fornecedor', 'notaFiscal', 'garantiaInicio'] as const) {
    if (texto(antes[c]) !== texto(depois[c])) aq[c] = texto(depois[c]);
  }
  if (antes.valor !== depois.valor) aq.valor = depois.valor;
  if (antes.garantiaVitalicia !== depois.garantiaVitalicia) aq.garantiaVitalicia = depois.garantiaVitalicia;
  // Vitalícia ignora os meses; ao desmarcar, os meses do formulário valem de novo
  const mesesAntes = antes.garantiaVitalicia ? null : inteiro(antes.garantiaMeses);
  const mesesDepois = depois.garantiaVitalicia ? null : inteiro(depois.garantiaMeses);
  if (!depois.garantiaVitalicia && (mesesAntes !== mesesDepois || antes.garantiaVitalicia)) aq.garantiaMeses = mesesDepois;
  if (Object.keys(aq).length > 0) corpo.aquisicao = aq;
  return corpo;
}

function mensagemDoSalvar(e: unknown) {
  if (isAxiosError(e) && e.response?.status === 403) {
    const msg = e.response.data?.mensagem;
    return `Falta permissão no GLPI para gravar este patrimônio.${msg ? ` ${msg}` : ''}`;
  }
  if (isAxiosError(e) && e.response?.status === 503) return 'GLPI fora do ar. Tente de novo em alguns minutos.';
  return mensagemErro(e, 'Erro ao salvar o patrimônio');
}

const campo =
  'w-full min-h-11 rounded-lg border border-neutral-300 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-vr-500 disabled:bg-neutral-100 disabled:text-neutral-400';

function Campo({ rotulo, children, dica, id }: { rotulo: string; children: ReactNode; dica?: string; id: string }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-neutral-700">
        {rotulo}
      </label>
      {children}
      {dica && <p className="mt-1 text-xs text-neutral-500">{dica}</p>}
    </div>
  );
}

/** Editor do patrimônio: gravado no GLPI (o responsável fica no portal). */
export function EditarPatrimonio({ ficha, onClose, onSalvo }: Props) {
  const ids = useId();
  const [inicial] = useState(() => doFicha(ficha));
  const [form, setForm] = useState<Form>(inicial);
  const [verAlteracoes, setVerAlteracoes] = useState(false);
  const muda = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const estados = useQuery({ queryKey: chavesTi.estados, queryFn: tiApi.estados, staleTime: 10 * 60_000, retry: retryTi });
  const corpo = diferencas(inicial, form);
  const nadaMudou = Object.keys(corpo).length === 0;

  const salvar = useMutation({
    mutationFn: () => tiApi.salvarPatrimonio(ficha.id, corpo),
    onSuccess: (nova) => {
      onSalvo(nova);
      toast('Patrimônio salvo no GLPI');
      onClose();
    },
  });

  // Estado atual que não está na lista (ex.: invisível para computador): continua aparecendo
  const opcoesEstado = estados.data ?? [];
  const estadoForaDaLista = form.estadoId && !opcoesEstado.some((s) => String(s.id) === form.estadoId);

  // Portal: a ficha ao lado do mapa é sticky e prenderia o modal abaixo dos cartões
  return createPortal(
    <Modal title={`Patrimônio · ${ficha.nome}`} onClose={onClose} size="2xl">
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!nadaMudou) salvar.mutate();
        }}
        className="flex min-h-full flex-col"
      >
        <div className="flex-1 space-y-6 p-4 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Patrimônio" id={`${ids}-pat`}>
              <input id={`${ids}-pat`} value={form.patrimonio} onChange={(e) => muda('patrimonio', e.target.value)} maxLength={255} className={campo} placeholder="Ex.: 000143" />
            </Campo>
            <Campo rotulo="Estado" id={`${ids}-estado`} dica={estados.error ? mensagemErro(estados.error, 'Erro ao carregar os estados') : undefined}>
              <select id={`${ids}-estado`} value={form.estadoId} onChange={(e) => muda('estadoId', e.target.value)} className={campo} disabled={estados.isLoading}>
                <option value="">{estados.isLoading ? 'Carregando...' : 'Sem estado'}</option>
                {estadoForaDaLista && <option value={form.estadoId}>{ficha.estado ?? `#${form.estadoId}`}</option>}
                {opcoesEstado.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </select>
            </Campo>
          </div>

          <fieldset className="space-y-4">
            <legend className="mb-2 text-sm font-semibold text-neutral-900">Responsável</legend>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
              <Campo rotulo="Nome" id={`${ids}-resp`} dica={ficha.usuarioLogado ? `Último logado: ${ficha.usuarioLogado}` : undefined}>
                <input id={`${ids}-resp`} value={form.responsavel} onChange={(e) => muda('responsavel', e.target.value)} maxLength={120} className={campo} />
              </Campo>
              <Campo rotulo="Desde" id={`${ids}-desde`}>
                <input id={`${ids}-desde`} type="date" value={form.responsavelDesde} onChange={(e) => muda('responsavelDesde', e.target.value)} className={campo} />
              </Campo>
            </div>
            <Campo rotulo="Observação" id={`${ids}-obs`}>
              <textarea
                id={`${ids}-obs`}
                value={form.responsavelObservacao}
                onChange={(e) => muda('responsavelObservacao', e.target.value)}
                maxLength={500}
                rows={2}
                className={`${campo} py-2`}
              />
            </Campo>
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="mb-2 text-sm font-semibold text-neutral-900">Aquisição</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo rotulo="Data de compra" id={`${ids}-compra`}>
                <input id={`${ids}-compra`} type="date" value={form.dataCompra} onChange={(e) => muda('dataCompra', e.target.value)} className={campo} />
              </Campo>
              <Campo rotulo="Fornecedor" id={`${ids}-forn`}>
                <FornecedorCombobox id={`${ids}-forn`} valor={form.fornecedor} onChange={(v) => muda('fornecedor', v)} />
              </Campo>
              <Campo rotulo="Nota fiscal" id={`${ids}-nf`}>
                <input id={`${ids}-nf`} value={form.notaFiscal} onChange={(e) => muda('notaFiscal', e.target.value)} maxLength={255} className={campo} />
              </Campo>
              <Campo rotulo="Valor" id={`${ids}-valor`}>
                <CampoMoeda id={`${ids}-valor`} valor={form.valor} onChange={(v) => muda('valor', v)} />
              </Campo>
            </div>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-end">
              <Campo rotulo="Início da garantia" id={`${ids}-gini`}>
                <input id={`${ids}-gini`} type="date" value={form.garantiaInicio} onChange={(e) => muda('garantiaInicio', e.target.value)} className={campo} />
              </Campo>
              <Campo rotulo="Meses" id={`${ids}-gmes`}>
                <input
                  id={`${ids}-gmes`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={600}
                  value={form.garantiaVitalicia ? '' : form.garantiaMeses}
                  onChange={(e) => muda('garantiaMeses', e.target.value.replace(/\D/g, '').slice(0, 3))}
                  disabled={form.garantiaVitalicia}
                  className={campo}
                />
              </Campo>
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-neutral-700">
                <input
                  type="checkbox"
                  checked={form.garantiaVitalicia}
                  onChange={(e) => muda('garantiaVitalicia', e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-300 text-vr-600 focus:ring-vr-500"
                />
                Vitalícia
              </label>
            </div>
          </fieldset>

          <div>
            <button
              type="button"
              onClick={() => setVerAlteracoes((v) => !v)}
              aria-expanded={verAlteracoes}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-vr-700 hover:underline md:min-h-0"
            >
              <History size={14} aria-hidden="true" />
              {verAlteracoes ? 'esconder alterações' : 'ver alterações'}
            </button>
            {verAlteracoes && <Alteracoes id={ficha.id} />}
          </div>

          {salvar.error && <ErrorAlert>{mensagemDoSalvar(salvar.error)}</ErrorAlert>}
        </div>

        <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-neutral-200 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-end sm:px-6">
          {nadaMudou && <span className="text-xs text-neutral-500 sm:mr-auto">Nada alterado ainda</span>}
          <Button type="button" variant="secondary" onClick={onClose} disabled={salvar.isPending}>
            Cancelar
          </Button>
          <Button type="submit" loading={salvar.isPending} disabled={nadaMudou}>
            Salvar no GLPI
          </Button>
        </div>
      </form>
    </Modal>,
    document.body,
  );
}

/** R$ com máscara: os dígitos digitados são os centavos ("589000" → R$ 5.890,00). */
function CampoMoeda({ id, valor, onChange }: { id: string; valor: number | null; onChange: (v: number | null) => void }) {
  return (
    <input
      id={id}
      inputMode="numeric"
      value={valor == null ? '' : formatarMoeda(valor)}
      placeholder="R$ 0,00"
      onChange={(e) => {
        const digitos = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 13);
        onChange(digitos === '' ? null : Number(digitos) / 100);
      }}
      className={`${campo} tabular-nums`}
    />
  );
}

/** Autocompletar do GLPI; um nome novo é criado pelo backend ao salvar. */
function FornecedorCombobox({ id, valor, onChange }: { id: string; valor: string; onChange: (v: string) => void }) {
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(-1);
  const [busca, setBusca] = useState(valor.trim());
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setTimeout(() => setBusca(valor.trim()), 250);
    return () => clearTimeout(t);
  }, [valor]);
  const { data, isFetching } = useQuery({
    queryKey: chavesTi.fornecedores(busca),
    queryFn: () => tiApi.fornecedores(busca),
    enabled: aberto,
    staleTime: STALE_TI,
    retry: retryTi,
  });
  const termo = valor.trim();
  const lista = data ?? [];
  const existe = lista.some((f) => f.nome.toLowerCase() === termo.toLowerCase());
  const opcoes = [...lista.map((f) => ({ nome: f.nome, novo: false })), ...(termo && !existe ? [{ nome: termo, novo: true }] : [])];
  const listaId = `${id}-lista`;

  const escolher = (nome: string) => {
    onChange(nome);
    setAberto(false);
    setAtivo(-1);
  };

  return (
    <div
      ref={raiz}
      className="relative"
      onBlur={(e) => {
        if (!raiz.current?.contains(e.relatedTarget as Node)) setAberto(false);
      }}
    >
      <input
        id={id}
        role="combobox"
        aria-expanded={aberto}
        aria-controls={listaId}
        aria-autocomplete="list"
        aria-activedescendant={ativo >= 0 ? `${listaId}-${ativo}` : undefined}
        autoComplete="off"
        value={valor}
        maxLength={255}
        onFocus={() => setAberto(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setAberto(true);
          setAtivo(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setAberto(true);
            setAtivo((a) => Math.min(opcoes.length - 1, a + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setAtivo((a) => Math.max(-1, a - 1));
          } else if (e.key === 'Enter' && aberto && ativo >= 0) {
            e.preventDefault();
            escolher(opcoes[ativo].nome);
          } else if (e.key === 'Escape' && aberto) {
            e.stopPropagation();
            setAberto(false);
          }
        }}
        className={campo}
        placeholder="Digite para buscar no GLPI"
      />
      {aberto && (opcoes.length > 0 || isFetching) && (
        <ul
          id={listaId}
          role="listbox"
          className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-neutral-200 bg-white py-1 shadow-card-hover"
        >
          {isFetching && opcoes.length === 0 && <li className="px-3 py-2 text-sm text-neutral-500">Buscando...</li>}
          {opcoes.map((o, i) => (
            <li
              key={`${o.novo}-${o.nome}`}
              id={`${listaId}-${i}`}
              role="option"
              aria-selected={i === ativo}
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => escolher(o.nome)}
              className={`flex cursor-pointer items-center gap-1.5 px-3 py-2 text-sm ${i === ativo ? 'bg-vr-50' : 'hover:bg-neutral-50'} ${
                o.novo ? 'border-t border-neutral-100 text-vr-700' : 'text-neutral-800'
              }`}
            >
              {o.novo && <Plus size={14} aria-hidden="true" />}
              {o.novo ? `Criar “${o.nome}”` : o.nome}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const rotulosCampo: Record<string, string> = {
  patrimonio: 'Patrimônio',
  estado: 'Estado',
  responsavel: 'Responsável',
  responsavelDesde: 'Responsável desde',
  responsavelObservacao: 'Observação do responsável',
  'aquisicao.dataCompra': 'Data de compra',
  'aquisicao.fornecedor': 'Fornecedor',
  'aquisicao.notaFiscal': 'Nota fiscal',
  'aquisicao.valor': 'Valor',
  'aquisicao.garantiaInicio': 'Início da garantia',
  'aquisicao.garantia': 'Garantia',
};

/** GET /ti/equipamentos/{id}/alteracoes: a auditoria do que foi mudado pelo portal. */
function Alteracoes({ id }: { id: number }) {
  const { data, isLoading, error } = useQuery({
    queryKey: chavesTi.alteracoes(id),
    queryFn: () => tiApi.alteracoes(id),
    retry: retryTi,
  });
  if (isLoading) return <p className="mt-2 text-sm text-neutral-500">Carregando...</p>;
  if (error) return <p className="mt-2 text-sm text-red-700">{mensagemErro(error, 'Erro ao carregar as alterações')}</p>;
  if (!data || data.length === 0) return <p className="mt-2 text-sm text-neutral-500">Nenhuma alteração feita pelo portal.</p>;
  return (
    <ul className="mt-2 divide-y divide-neutral-100 rounded-lg border border-neutral-200">
      {data.map((a) => (
        <li key={a.id} className="px-3 py-2 text-sm">
          <p className="text-neutral-900">
            <span className="font-semibold">{rotulosCampo[a.campo] ?? a.campo}</span>:{' '}
            <span className="text-neutral-500 line-through decoration-neutral-300">{a.de ?? 'vazio'}</span> → {a.para ?? 'vazio'}
          </p>
          <p className="text-xs text-neutral-500">
            {formatarColeta(a.em)} · {a.usuario}
          </p>
        </li>
      ))}
    </ul>
  );
}
