import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History, Plus } from 'lucide-react';
import { tiApi } from '../../api/ti';
import { mensagemErro } from '../../api/erro';
import { toast } from '../../stores/toastStore';
import { Button } from '../Button';
import { ErrorAlert } from '../ErrorAlert';
import { Modal } from '../Modal';
import type { FichaEquipamentoTi, SlugItemTi } from '../../types/ti';
import { BotaoEtiqueta, BotaoTermo } from './Documentos';
import { chavesTi, formatarColeta, formatarMoeda, invalidarBens, retryTi, STALE_TI } from './comum';
import { formatarDocumento, rotuloVinculo, soDigitos, VINCULOS } from './documento';
import {
  campo,
  diferencas,
  doAlvo,
  errosResponsavel,
  mensagemGlpi,
  mensagemLeituraGlpi,
  responsavelInvalido,
  type AlvoPatrimonio,
  type FormPatrimonio,
  type MudaForm,
} from './patrimonioForm';

interface Props {
  alvo: AlvoPatrimonio;
  onClose: () => void;
  /** No computador recebe a ficha que o backend devolve depois de gravar. */
  onSalvo?: (ficha?: FichaEquipamentoTi) => void;
}

export function Campo({ rotulo, children, dica, id, erro = false }: { rotulo: string; children: ReactNode; dica?: string; id: string; erro?: boolean }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-neutral-700">
        {rotulo}
      </label>
      {children}
      {dica && <p className={`mt-1 text-xs ${erro ? 'text-red-700' : 'text-neutral-500'}`}>{dica}</p>}
    </div>
  );
}

/** Nome, desde, vínculo, documento e observação do responsável (guardado no portal). */
export function BlocoResponsavel({
  form,
  muda,
  dica,
  antes,
  tentou,
}: {
  form: FormPatrimonio;
  muda: MudaForm;
  dica?: string;
  /** O formulário como abriu: o vínculo que já estava não exige o nome de novo. */
  antes: FormPatrimonio;
  /** Depois de tentar salvar, o documento incompleto também aparece como erro. */
  tentou: boolean;
}) {
  const ids = useId();
  const [saiuDoDocumento, setSaiuDoDocumento] = useState(false);
  const erros = errosResponsavel(antes, form, tentou || saiuDoDocumento);
  return (
    <fieldset className="space-y-4">
      <legend className="mb-2 text-sm font-semibold text-neutral-900">Responsável</legend>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <Campo rotulo="Nome" id={`${ids}-resp`} dica={erros.nome ?? dica} erro={!!erros.nome}>
          <input
            id={`${ids}-resp`}
            value={form.responsavel}
            onChange={(e) => muda('responsavel', e.target.value)}
            maxLength={120}
            aria-invalid={!!erros.nome}
            className={`${campo} ${erros.nome ? 'border-red-400' : ''}`}
          />
        </Campo>
        <Campo rotulo="Desde" id={`${ids}-desde`}>
          <input id={`${ids}-desde`} type="date" value={form.responsavelDesde} onChange={(e) => muda('responsavelDesde', e.target.value)} className={campo} />
        </Campo>
      </div>
      <div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
        <Campo rotulo="Vínculo" id={`${ids}-vinculo`}>
          <select
            id={`${ids}-vinculo`}
            value={form.responsavelVinculo}
            onChange={(e) => muda('responsavelVinculo', e.target.value as FormPatrimonio['responsavelVinculo'])}
            className={campo}
          >
            <option value="">Não informado</option>
            {VINCULOS.map((v) => (
              <option key={v} value={v}>
                {rotuloVinculo[v]}
              </option>
            ))}
          </select>
        </Campo>
        <Campo
          rotulo="CPF/CNPJ"
          id={`${ids}-doc`}
          erro={!!erros.documento}
          dica={
            erros.documento ??
            (form.alterandoDocumento && form.documentoAtual && !soDigitos(form.responsavelDocumento)
              ? 'Vazio apaga o documento atual'
              : undefined)
          }
        >
          {form.alterandoDocumento ? (
            <div className="flex gap-2">
              <input
                id={`${ids}-doc`}
                inputMode="numeric"
                autoComplete="off"
                value={formatarDocumento(form.responsavelDocumento)}
                onChange={(e) => muda('responsavelDocumento', soDigitos(e.target.value))}
                onBlur={() => setSaiuDoDocumento(true)}
                placeholder="CPF ou CNPJ"
                aria-invalid={!!erros.documento}
                className={`${campo} tabular-nums ${erros.documento ? 'border-red-400' : ''}`}
              />
              {form.documentoAtual && (
                <button
                  type="button"
                  onClick={() => {
                    muda('responsavelDocumento', '');
                    muda('alterandoDocumento', false);
                    setSaiuDoDocumento(false);
                  }}
                  className="min-h-11 shrink-0 rounded-lg px-2 text-sm font-medium text-vr-700 hover:bg-vr-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
                >
                  Manter
                </button>
              )}
            </div>
          ) : (
            // O atual vem mascarado do backend: só leitura, e nada é enviado até clicar em Alterar
            <div className="flex min-h-11 items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 pl-3 pr-1">
              <span id={`${ids}-doc`} className="min-w-0 flex-1 truncate font-mono text-sm text-neutral-700">
                {form.documentoAtual}
                {form.documentoTipo && <span className="ml-1.5 font-sans text-xs text-neutral-500">{form.documentoTipo}</span>}
              </span>
              <button
                type="button"
                onClick={() => muda('alterandoDocumento', true)}
                className="min-h-9 shrink-0 rounded-md px-2.5 text-sm font-semibold text-vr-700 hover:bg-vr-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
              >
                Alterar
              </button>
            </div>
          )}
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
  );
}

/** Compra, fornecedor, NF, valor e garantia (infocom do GLPI). */
export function BlocoAquisicao({ form, muda }: { form: FormPatrimonio; muda: MudaForm }) {
  const ids = useId();
  return (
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
  );
}

/** Rodapé fixo dos formulários que gravam no GLPI. */
export function RodapeForm({
  aviso,
  salvando,
  desabilitado,
  rotulo,
  onCancelar,
}: {
  aviso?: string;
  salvando: boolean;
  desabilitado: boolean;
  rotulo: string;
  onCancelar: () => void;
}) {
  return (
    <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-neutral-200 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-end sm:px-6">
      {aviso && <span className="text-xs text-neutral-500 sm:mr-auto">{aviso}</span>}
      <Button type="button" variant="secondary" onClick={onCancelar} disabled={salvando}>
        Cancelar
      </Button>
      <Button type="submit" loading={salvando} disabled={desabilitado}>
        {rotulo}
      </Button>
    </div>
  );
}

/** Editor do patrimônio de qualquer bem: gravado no GLPI (o responsável fica no portal). */
export function EditarPatrimonio({ alvo, onClose, onSalvo }: Props) {
  const ids = useId();
  const queryClient = useQueryClient();
  const [inicial] = useState(() => doAlvo(alvo));
  const [form, setForm] = useState<FormPatrimonio>(inicial);
  const [verAlteracoes, setVerAlteracoes] = useState(false);
  const [tentou, setTentou] = useState(false);
  const muda: MudaForm = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const estados = useQuery({
    queryKey: chavesTi.estados(alvo.tipo),
    queryFn: () => tiApi.estados(alvo.tipo),
    staleTime: 10 * 60_000,
    retry: retryTi,
  });
  const corpo = diferencas(inicial, form);
  const nadaMudou = Object.keys(corpo).length === 0;

  const salvar = useMutation({
    // O computador usa o endpoint que devolve a ficha; os outros, o genérico
    mutationFn: async (): Promise<FichaEquipamentoTi | undefined> => {
      if (alvo.tipo === 'computador') return tiApi.salvarPatrimonio(alvo.id, corpo);
      await tiApi.salvarPatrimonioItem(alvo.tipo, alvo.id, corpo);
      return undefined;
    },
    onSuccess: (ficha) => {
      onSalvo?.(ficha);
      invalidarBens(queryClient);
      toast('Patrimônio salvo no GLPI');
      onClose();
    },
  });

  // Estado fora da lista (invisível para o tipo) ou só conhecido pelo nome: continua aparecendo
  const opcoesEstado = estados.data ?? [];
  const estadoForaDaLista = form.estadoId && !opcoesEstado.some((s) => String(s.id) === form.estadoId);
  const estadoSoNome = alvo.estadoId == null && alvo.estado ? alvo.estado : null;
  const herdado = alvo.responsavelHerdado ? alvo.responsavel?.nome : null;

  // Portal: quem abre o editor pode estar dentro de outro contexto de empilhamento (a ficha)
  return createPortal(
    <Modal title={`Patrimônio · ${alvo.nome}`} onClose={onClose} size="2xl">
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          setTentou(true);
          if (!nadaMudou && !responsavelInvalido(inicial, form)) salvar.mutate();
        }}
        className="flex min-h-full flex-col"
      >
        <div className="flex-1 space-y-6 p-4 sm:p-6">
          {/* O computador tem os botões na ficha; os outros bens, aqui */}
          {alvo.tipo !== 'computador' && (
            <div className="flex flex-wrap gap-2">
              <BotaoEtiqueta tipo={alvo.tipo} id={alvo.id} nome={alvo.nome} />
              <BotaoTermo tipo={alvo.tipo} id={alvo.id} nome={alvo.nome} responsavel={alvo.responsavel} />
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Patrimônio" id={`${ids}-pat`}>
              <input id={`${ids}-pat`} value={form.patrimonio} onChange={(e) => muda('patrimonio', e.target.value)} maxLength={255} className={campo} placeholder="Ex.: 000143" />
            </Campo>
            <Campo rotulo="Estado" id={`${ids}-estado`} dica={estados.error ? mensagemLeituraGlpi(estados.error, 'Erro ao carregar os estados') : undefined} erro={!!estados.error}>
              <select id={`${ids}-estado`} value={form.estadoId} onChange={(e) => muda('estadoId', e.target.value)} className={campo} disabled={estados.isLoading}>
                <option value="">{estados.isLoading ? 'Carregando...' : estadoSoNome ? `${estadoSoNome} (atual)` : 'Sem estado'}</option>
                {estadoForaDaLista && <option value={form.estadoId}>{alvo.estado ?? `#${form.estadoId}`}</option>}
                {opcoesEstado
                  .filter((s) => s.nome !== estadoSoNome)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
              </select>
            </Campo>
          </div>

          <BlocoResponsavel
            form={form}
            muda={muda}
            antes={inicial}
            tentou={tentou}
            dica={
              herdado
                ? `Sem responsável próprio: vale o do PC (${herdado})`
                : alvo.usuarioLogado
                  ? `Último logado: ${alvo.usuarioLogado}`
                  : undefined
            }
          />
          <BlocoAquisicao form={form} muda={muda} />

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
            {verAlteracoes && <Alteracoes tipo={alvo.tipo} id={alvo.id} />}
          </div>

          {salvar.error && <ErrorAlert>{mensagemGlpi(salvar.error, 'Erro ao salvar o patrimônio')}</ErrorAlert>}
        </div>

        <RodapeForm
          aviso={nadaMudou ? 'Nada alterado ainda' : undefined}
          salvando={salvar.isPending}
          desabilitado={nadaMudou}
          rotulo="Salvar no GLPI"
          onCancelar={onClose}
        />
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
  const [busca, setBusca] = useState(valor.trim());
  useEffect(() => {
    const t = setTimeout(() => setBusca(valor.trim()), 250);
    return () => clearTimeout(t);
  }, [valor]);
  const [aberto, setAberto] = useState(false);
  const { data, isFetching, error } = useQuery({
    queryKey: chavesTi.fornecedores(busca),
    queryFn: () => tiApi.fornecedores(busca),
    enabled: aberto,
    staleTime: STALE_TI,
    retry: retryTi,
  });
  return (
    <ComboboxCriavel
      id={id}
      valor={valor}
      onChange={onChange}
      opcoes={(data ?? []).map((f) => f.nome)}
      buscando={isFetching}
      erro={error ? mensagemLeituraGlpi(error, 'Erro ao buscar os fornecedores') : undefined}
      aberto={aberto}
      onAberto={setAberto}
      placeholder="Digite para buscar no GLPI"
    />
  );
}

/**
 * Campo de texto com sugestões e a opção de criar um nome novo (fornecedor, tipo de periférico).
 * Quem usa decide de onde vêm as opções; aqui só a lista, o teclado e o "Criar".
 */
export function ComboboxCriavel({
  id,
  valor,
  onChange,
  opcoes,
  buscando = false,
  erro,
  aberto,
  onAberto,
  placeholder,
  maxLength = 255,
}: {
  id: string;
  valor: string;
  onChange: (v: string) => void;
  opcoes: string[];
  buscando?: boolean;
  /** A lista não veio (403 do GLPI...): o texto digitado ainda vale. */
  erro?: string;
  aberto: boolean;
  onAberto: (v: boolean) => void;
  placeholder?: string;
  maxLength?: number;
}) {
  const [ativo, setAtivo] = useState(-1);
  const raiz = useRef<HTMLDivElement>(null);
  const termo = valor.trim();
  const existe = opcoes.some((o) => o.toLowerCase() === termo.toLowerCase());
  const lista = [...opcoes.map((nome) => ({ nome, novo: false })), ...(termo && !existe ? [{ nome: termo, novo: true }] : [])];
  const listaId = `${id}-lista`;

  const escolher = (nome: string) => {
    onChange(nome);
    onAberto(false);
    setAtivo(-1);
  };

  return (
    <div
      ref={raiz}
      className="relative"
      onBlur={(e) => {
        if (!raiz.current?.contains(e.relatedTarget as Node)) onAberto(false);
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
        maxLength={maxLength}
        onFocus={() => onAberto(true)}
        onChange={(e) => {
          onChange(e.target.value);
          onAberto(true);
          setAtivo(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            onAberto(true);
            setAtivo((a) => Math.min(lista.length - 1, a + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setAtivo((a) => Math.max(-1, a - 1));
          } else if (e.key === 'Enter' && aberto && ativo >= 0) {
            e.preventDefault();
            escolher(lista[ativo].nome);
          } else if (e.key === 'Escape' && aberto) {
            e.stopPropagation();
            onAberto(false);
          }
        }}
        className={campo}
        placeholder={placeholder}
      />
      {aberto && (lista.length > 0 || buscando || !!erro) && (
        <ul
          id={listaId}
          role="listbox"
          className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-neutral-200 bg-white py-1 shadow-card-hover"
        >
          {erro && !buscando && (
            <li role="presentation" className="px-3 py-2 text-sm text-red-700">
              {erro}
            </li>
          )}
          {buscando && lista.length === 0 && <li className="px-3 py-2 text-sm text-neutral-500">Buscando...</li>}
          {lista.map((o, i) => (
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
  responsavelDocumento: 'Documento do responsável',
  responsavelVinculo: 'Vínculo do responsável',
  'aquisicao.dataCompra': 'Data de compra',
  'aquisicao.fornecedor': 'Fornecedor',
  'aquisicao.notaFiscal': 'Nota fiscal',
  'aquisicao.valor': 'Valor',
  'aquisicao.garantiaInicio': 'Início da garantia',
  'aquisicao.garantia': 'Garantia',
  cadastro: 'Cadastro',
  computador: 'Computador',
  nome: 'Nome',
  serie: 'Série',
  tipo: 'Tipo',
  fabricante: 'Fabricante',
  modelo: 'Modelo',
};

/** GET /ti/itens/{tipo}/{id}/alteracoes: a auditoria do que foi mudado pelo portal. */
function Alteracoes({ tipo, id }: { tipo: SlugItemTi; id: number }) {
  const { data, isLoading, error } = useQuery({
    queryKey: chavesTi.alteracoesItem(tipo, id),
    queryFn: () => tiApi.alteracoesItem(tipo, id),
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
