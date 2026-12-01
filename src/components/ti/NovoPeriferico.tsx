import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { tiApi } from '../../api/ti';
import { toast } from '../../stores/toastStore';
import { ErrorAlert } from '../ErrorAlert';
import { Modal } from '../Modal';
import type { NovoPerifericoRequest } from '../../types/ti';
import { chavesTi, invalidarBens, normalizar, retryTi, useEquipamentosTi } from './comum';
import { BlocoAquisicao, BlocoResponsavel, Campo, ComboboxCriavel, RodapeForm } from './EditarPatrimonio';
import { campo, diferencas, formVazio, mensagemGlpi, mensagemLeituraGlpi, responsavelInvalido, type FormPatrimonio, type MudaForm } from './patrimonioForm';

/** Sugestões que aparecem mesmo antes de existirem no GLPI (o backend cria o tipo ao salvar). */
const TIPOS_SUGERIDOS = ['Monitor', 'Teclado', 'Mouse', 'Headset', 'Nobreak', 'Dock', 'Webcam', 'Cadeira', 'Celular'];

interface Cadastro {
  tipo: string;
  nome: string;
  fabricante: string;
  modelo: string;
  serie: string;
}

const t = (s: string) => (s.trim() === '' ? null : s.trim());

/**
 * Cadastro manual de periférico (POST /ti/perifericos). Com `computador`, já vem ligado a ele;
 * o tipo "Monitor" cria um monitor no GLPI.
 */
export function NovoPeriferico({ computador, onClose }: { computador?: RefComputador | null; onClose: () => void }) {
  const ids = useId();
  const queryClient = useQueryClient();
  const [cad, setCad] = useState<Cadastro>({ tipo: '', nome: '', fabricante: '', modelo: '', serie: '' });
  const [form, setForm] = useState<FormPatrimonio>(formVazio);
  const [pc, setPc] = useState<RefComputador | null>(computador ?? null);
  const [tipoAberto, setTipoAberto] = useState(false);
  const [tentou, setTentou] = useState(false);
  const muda: MudaForm = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const mudaCad = (k: keyof Cadastro, v: string) => setCad((c) => ({ ...c, [k]: v }));

  const tipos = useQuery({
    queryKey: chavesTi.tiposPeriferico,
    queryFn: tiApi.tiposPeriferico,
    staleTime: 10 * 60_000,
    retry: retryTi,
  });
  const termoTipo = normalizar(cad.tipo.trim());
  const opcoesTipo = [...new Set([...(tipos.data ?? []).map((x) => x.nome), ...TIPOS_SUGERIDOS])]
    .filter((nome) => !termoTipo || normalizar(nome).includes(termoTipo))
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const faltaTipo = !t(cad.tipo);
  const faltaNome = !t(cad.nome);

  const criar = useMutation({
    mutationFn: () => {
      const corpo: NovoPerifericoRequest = {
        tipo: cad.tipo.trim(),
        nome: cad.nome.trim(),
        fabricante: t(cad.fabricante),
        modelo: t(cad.modelo),
        serie: t(cad.serie),
        computadorId: pc?.id ?? null,
        // Do formulário vazio para o preenchido: só vai o que foi digitado
        ...diferencas(formVazio, form),
      };
      return tiApi.criarPeriferico(corpo);
    },
    onSuccess: (novo) => {
      invalidarBens(queryClient);
      toast(`${novo.nome} cadastrado no GLPI`);
      onClose();
    },
  });

  return createPortal(
    <Modal title={computador ? `Novo periférico · ${computador.nome}` : 'Novo periférico'} onClose={onClose} size="2xl">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTentou(true);
          if (!faltaTipo && !faltaNome && !responsavelInvalido(formVazio, form)) criar.mutate();
        }}
        className="flex min-h-full flex-col"
      >
        <div className="flex-1 space-y-6 p-4 sm:p-6">
          <fieldset className="space-y-4">
            <legend className="mb-2 text-sm font-semibold text-neutral-900">Item</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo
                rotulo="Tipo *"
                id={`${ids}-tipo`}
                erro={(tentou && faltaTipo) || !!tipos.error}
                dica={
                  tentou && faltaTipo
                    ? 'Escolha ou digite o tipo'
                    : tipos.error
                      ? mensagemLeituraGlpi(tipos.error, 'Erro ao carregar os tipos')
                      : 'Da lista do GLPI; um tipo novo é criado ao salvar'
                }
              >
                <ComboboxCriavel
                  id={`${ids}-tipo`}
                  valor={cad.tipo}
                  onChange={(v) => mudaCad('tipo', v)}
                  opcoes={opcoesTipo}
                  buscando={tipos.isLoading}
                  aberto={tipoAberto}
                  onAberto={setTipoAberto}
                  placeholder="Teclado, Mouse, Headset..."
                  maxLength={80}
                />
              </Campo>
              <Campo rotulo="Nome *" id={`${ids}-nome`} dica={tentou && faltaNome ? 'Informe o nome' : undefined} erro={tentou && faltaNome}>
                <input
                  id={`${ids}-nome`}
                  value={cad.nome}
                  onChange={(e) => mudaCad('nome', e.target.value)}
                  maxLength={255}
                  aria-invalid={tentou && faltaNome}
                  placeholder="Ex.: Teclado Logitech K120"
                  className={`${campo} ${tentou && faltaNome ? 'border-red-400' : ''}`}
                />
              </Campo>
              <Campo rotulo="Fabricante" id={`${ids}-fab`}>
                <input id={`${ids}-fab`} value={cad.fabricante} onChange={(e) => mudaCad('fabricante', e.target.value)} maxLength={255} className={campo} />
              </Campo>
              <Campo rotulo="Modelo" id={`${ids}-mod`}>
                <input id={`${ids}-mod`} value={cad.modelo} onChange={(e) => mudaCad('modelo', e.target.value)} maxLength={255} className={campo} />
              </Campo>
              <Campo rotulo="Série" id={`${ids}-serie`}>
                <input id={`${ids}-serie`} value={cad.serie} onChange={(e) => mudaCad('serie', e.target.value)} maxLength={255} className={campo} />
              </Campo>
              <Campo rotulo="Patrimônio" id={`${ids}-pat`}>
                <input id={`${ids}-pat`} value={form.patrimonio} onChange={(e) => muda('patrimonio', e.target.value)} maxLength={255} className={campo} placeholder="Ex.: 000143" />
              </Campo>
            </div>
            <Campo rotulo="Computador" id={`${ids}-pc`} dica="Opcional: o PC em que o item fica ligado">
              <SeletorComputador id={`${ids}-pc`} valor={pc} onChange={setPc} />
            </Campo>
          </fieldset>

          <BlocoResponsavel form={form} muda={muda} antes={formVazio} tentou={tentou} dica={pc ? 'Vazio: vale o responsável do PC' : undefined} />
          <BlocoAquisicao form={form} muda={muda} />

          {criar.error && <ErrorAlert>{mensagemGlpi(criar.error, 'Erro ao cadastrar o periférico')}</ErrorAlert>}
        </div>

        <RodapeForm salvando={criar.isPending} desabilitado={false} rotulo="Cadastrar no GLPI" onCancelar={onClose} />
      </form>
    </Modal>,
    document.body,
  );
}

export interface RefComputador {
  id: number;
  nome: string;
}

/** Busca do computador pelo nome, responsável ou logado, na lista de equipamentos. */
export function SeletorComputador({
  id,
  valor,
  onChange,
  excluir,
}: {
  id: string;
  valor: RefComputador | null;
  onChange: (c: RefComputador | null) => void;
  excluir?: number;
}) {
  const { data, isLoading } = useEquipamentosTi();
  const [texto, setTexto] = useState('');
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(-1);
  const termo = normalizar(texto.trim());
  const opcoes = (data?.itens ?? [])
    .filter((e) => e.id !== excluir)
    .filter((e) => !termo || [e.nome, e.responsavel?.nome, e.usuarioLogado].some((v) => normalizar(v).includes(termo)))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .slice(0, 30);
  const listaId = `${id}-lista`;

  if (valor) {
    return (
      <div className="flex min-h-11 items-center gap-2 rounded-lg border border-neutral-300 bg-neutral-50 pl-3 pr-1 text-sm">
        <span className="min-w-0 flex-1 truncate font-medium text-neutral-900">{valor.nome}</span>
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label={`Tirar ${valor.nome}`}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-200 hover:text-neutral-700"
        >
          <X size={16} />
        </button>
      </div>
    );
  }

  const escolher = (c: RefComputador) => {
    onChange(c);
    setTexto('');
    setAberto(false);
    setAtivo(-1);
  };

  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setAberto(false);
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
        value={texto}
        onFocus={() => setAberto(true)}
        onChange={(e) => {
          setTexto(e.target.value);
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
            escolher(opcoes[ativo]);
          }
        }}
        placeholder={isLoading ? 'Carregando os PCs...' : 'Nome do PC ou do responsável'}
        className={campo}
      />
      {aberto && (
        <ul
          id={listaId}
          role="listbox"
          className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-neutral-200 bg-white py-1 shadow-card-hover"
        >
          {opcoes.length === 0 && <li className="px-3 py-2 text-sm text-neutral-500">{isLoading ? 'Carregando...' : 'Nenhum PC encontrado'}</li>}
          {opcoes.map((e, i) => (
            <li
              key={e.id}
              id={`${listaId}-${i}`}
              role="option"
              aria-selected={i === ativo}
              tabIndex={-1}
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={() => escolher({ id: e.id, nome: e.nome })}
              className={`cursor-pointer px-3 py-2 text-sm ${i === ativo ? 'bg-vr-50' : 'hover:bg-neutral-50'}`}
            >
              <span className="font-medium text-neutral-900">{e.nome}</span>
              {(e.responsavel?.nome || e.usuarioLogado) && (
                <span className="ml-2 text-xs text-neutral-500">{e.responsavel?.nome ?? `${e.usuarioLogado} (logado)`}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
