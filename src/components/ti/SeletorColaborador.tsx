import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, X } from 'lucide-react';
import { tiApi } from '../../api/ti';
import { toast } from '../../stores/toastStore';
import { mensagemErro } from '../../api/erro';
import type { ColaboradorTi } from '../../types/ti';
import { chavesTi, normalizar, useColaboradoresTi } from './comum';
import { corDepto, iniciais } from './colaborador';
import { rotuloVinculo, tomVinculo } from './documento';
import { FormColaborador } from './FormColaborador';
import { campo } from './patrimonioForm';

interface Props {
  id: string;
  colaboradorId: number | null;
  /** O nome que está no item (mostrado mesmo antes de a lista chegar). */
  nome: string;
  onChange: (colaboradorId: number | null, nome: string) => void;
}

const MAX_OPCOES = 30;

/**
 * Combobox de colaboradores ativos, com busca por nome, cargo, e-mail ou departamento. A última opção cria um
 * colaborador com o nome digitado (abre o cadastro por cima do editor). Escolhido, mostra vínculo e departamento e
 * o link para editar o cadastro.
 */
export function SeletorColaborador({ id, colaboradorId, nome, onChange }: Props) {
  const queryClient = useQueryClient();
  const lista = useColaboradoresTi();
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState(false);
  const [escolhendo, setEscolhendo] = useState(!nome);
  const [ativo, setAtivo] = useState(-1);
  const [form, setForm] = useState<{ colaborador: ColaboradorTi | null; nome?: string } | null>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const todos = (lista.data?.itens ?? []).filter((c) => c.ativo);
  const atual = colaboradorId != null ? (lista.data?.itens.find((c) => c.id === colaboradorId) ?? null) : null;
  const termo = normalizar(busca.trim());
  const opcoes = todos
    .filter((c) => !termo || [c.nome, c.cargo, c.email, c.departamento?.nome].some((v) => normalizar(v).includes(termo)))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .slice(0, MAX_OPCOES);
  // A última linha é sempre "+ Novo colaborador" (com o nome digitado, se houver)
  const total = opcoes.length + 1;
  const listaId = `${id}-lista`;

  const escolher = (c: ColaboradorTi) => {
    onChange(c.id, c.nome);
    setBusca('');
    setAberto(false);
    setEscolhendo(false);
    setAtivo(-1);
  };
  const novo = () => {
    setAberto(false);
    setForm({ colaborador: null, nome: busca.trim() });
  };
  const editar = async () => {
    if (colaboradorId == null) return;
    try {
      const c = atual ?? (await queryClient.fetchQuery({ queryKey: chavesTi.colaborador(colaboradorId), queryFn: () => tiApi.colaborador(colaboradorId) }));
      setForm({ colaborador: c });
    } catch (e) {
      toast(mensagemErro(e, 'Erro ao abrir o colaborador'), 'erro');
    }
  };

  return (
    <div ref={raiz} className="relative">
      {!escolhendo && nome ? (
        <div className="flex min-h-11 items-center gap-2 rounded-lg border border-neutral-300 bg-white py-1 pl-1.5 pr-1">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
            style={{ backgroundColor: atual ? corDepto(atual) : '#94A3B8' }}
          >
            {iniciais(nome)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-1.5">
              <span id={id} className="truncate text-sm font-semibold text-neutral-900">
                {nome}
              </span>
              {atual?.vinculo && (
                <span className={`shrink-0 rounded px-1.5 text-[11px] font-semibold leading-[1.125rem] ring-1 ring-inset ${tomVinculo[atual.vinculo]}`}>
                  {rotuloVinculo[atual.vinculo]}
                </span>
              )}
            </span>
            {atual && (
              <span className="block truncate text-xs text-neutral-500">
                {[atual.departamento?.nome ?? 'sem departamento', atual.cargo].filter(Boolean).join(' · ')}
              </span>
            )}
          </span>
          {colaboradorId != null && (
            <button
              type="button"
              onClick={editar}
              className="hidden min-h-9 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-semibold text-vr-700 hover:bg-vr-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 sm:inline-flex"
            >
              <Pencil size={12} aria-hidden="true" />
              editar colaborador
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEscolhendo(true);
              setAberto(true);
              setTimeout(() => input.current?.focus(), 0);
            }}
            className="min-h-9 shrink-0 rounded-md px-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
          >
            Trocar
          </button>
          <button
            type="button"
            onClick={() => {
              onChange(null, '');
              setEscolhendo(true);
            }}
            aria-label="Tirar o responsável"
            title="Tirar o responsável"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <div
          className="relative"
          onBlur={(e) => {
            if (raiz.current?.contains(e.relatedTarget as Node)) return;
            setAberto(false);
            // Saiu sem escolher: volta a mostrar o que estava
            if (nome) setEscolhendo(false);
            setBusca('');
          }}
        >
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
          <input
            ref={input}
            id={id}
            role="combobox"
            aria-expanded={aberto}
            aria-controls={listaId}
            aria-autocomplete="list"
            aria-activedescendant={ativo >= 0 ? `${listaId}-${ativo}` : undefined}
            autoComplete="off"
            value={busca}
            placeholder={lista.isLoading ? 'Carregando os colaboradores...' : 'Buscar colaborador'}
            onFocus={() => setAberto(true)}
            onChange={(e) => {
              setBusca(e.target.value);
              setAberto(true);
              setAtivo(-1);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setAberto(true);
                setAtivo((a) => Math.min(total - 1, a + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setAtivo((a) => Math.max(-1, a - 1));
              } else if (e.key === 'Enter' && aberto && ativo >= 0) {
                e.preventDefault();
                if (ativo < opcoes.length) escolher(opcoes[ativo]);
                else novo();
              } else if (e.key === 'Escape' && aberto) {
                e.stopPropagation();
                setAberto(false);
              }
            }}
            className={`${campo} pl-9`}
          />
          {aberto && (
            <ul
              id={listaId}
              role="listbox"
              className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-neutral-200 bg-white py-1 shadow-card-hover"
            >
              {lista.error && (
                <li role="presentation" className="px-3 py-2 text-sm text-red-700">
                  {mensagemErro(lista.error, 'Erro ao carregar os colaboradores')}
                </li>
              )}
              {lista.data && opcoes.length === 0 && (
                <li role="presentation" className="px-3 py-2 text-sm text-neutral-500">
                  Ninguém com “{busca.trim()}”
                </li>
              )}
              {opcoes.map((c, i) => (
                <li
                  key={c.id}
                  id={`${listaId}-${i}`}
                  role="option"
                  aria-selected={i === ativo || c.id === colaboradorId}
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => escolher(c)}
                  className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 ${i === ativo ? 'bg-vr-50' : 'hover:bg-neutral-50'}`}
                >
                  <span
                    aria-hidden="true"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                    style={{ backgroundColor: corDepto(c) }}
                  >
                    {iniciais(c.nome)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-neutral-900">{c.nome}</span>
                    <span className="block truncate text-xs text-neutral-500">
                      {[c.departamento?.nome, c.vinculo && rotuloVinculo[c.vinculo], c.quantidadeItens > 0 && `${c.quantidadeItens} ${c.quantidadeItens === 1 ? 'item' : 'itens'}`]
                        .filter(Boolean)
                        .join(' · ') || 'sem departamento'}
                    </span>
                  </span>
                </li>
              ))}
              <li
                id={`${listaId}-${opcoes.length}`}
                role="option"
                aria-selected={ativo === opcoes.length}
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={novo}
                className={`flex min-h-10 cursor-pointer items-center gap-1.5 border-t border-neutral-100 px-3 py-2 text-sm font-semibold text-vr-700 ${
                  ativo === opcoes.length ? 'bg-vr-50' : 'hover:bg-neutral-50'
                }`}
              >
                <Plus size={14} aria-hidden="true" />
                {busca.trim() ? `Novo colaborador “${busca.trim()}”` : 'Novo colaborador'}
              </li>
            </ul>
          )}
        </div>
      )}
      {colaboradorId != null && !escolhendo && (
        <button
          type="button"
          onClick={editar}
          className="mt-1 inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-vr-700 hover:underline sm:hidden"
        >
          <Pencil size={12} aria-hidden="true" />
          editar colaborador
        </button>
      )}

      {form && (
        <FormColaborador
          colaborador={form.colaborador}
          nomeInicial={form.nome}
          onClose={() => setForm(null)}
          onSalvo={(c) => {
            queryClient.invalidateQueries({ queryKey: ['ti', 'colaboradores'] });
            if (!form.colaborador) escolher(c);
            else if (c.id === colaboradorId) onChange(c.id, c.nome);
          }}
        />
      )}
    </div>
  );
}
