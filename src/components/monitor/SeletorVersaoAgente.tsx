import { useId, useState, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { tempoDesde } from '../../labels';
import { temListaVersoes, useVersoesAgente } from './versoesAgente';

function Marca({ cor, children }: { cor: 'verde' | 'vermelho' | 'cinza' | 'azul'; children: ReactNode }) {
  const classes = {
    verde: 'bg-green-100 text-green-800',
    vermelho: 'bg-red-100 text-red-700',
    cinza: 'bg-neutral-100 text-neutral-600',
    azul: 'bg-sky-100 text-sky-800',
  }[cor];
  return (
    <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap ${classes}`}>
      {children}
    </span>
  );
}

interface Props {
  label: string;
  /** Versão escolhida na lista ou digitada. Quem usa já começa com a mais nova (maisNova). */
  value: string;
  onChange: (versao: string) => void;
  error?: string | null;
  /** Marca "Atual" na versão que o agente do cliente já roda. */
  versaoAtual?: string | null;
}

/**
 * Versões publicadas no Docker Hub, da mais nova para a mais antiga. Sem a lista (Docker Hub fora e sem cache,
 * erro ou nada publicado) volta para o campo de texto.
 */
export function SeletorVersaoAgente({ label, value, onChange, error, versaoAtual }: Props) {
  const id = useId();
  const { data, isLoading, isError } = useVersoesAgente();
  const [mostrarPre, setMostrarPre] = useState(false);
  const erroId = `${id}-erro`;

  if (isLoading) {
    return (
      <div>
        <p className="block text-sm font-medium text-neutral-700 mb-1">{label}</p>
        <p className="text-sm text-neutral-500">Carregando versões...</p>
      </div>
    );
  }

  if (!data || !temListaVersoes(data)) {
    const fora = isError || data?.fonteDisponivel === false;
    return (
      <div className="sm:max-w-60">
        <label htmlFor={id} className="block text-sm font-medium text-neutral-700 mb-1">
          {label}
        </label>
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Ex.: 2.4.1"
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={!!error}
          aria-describedby={error ? erroId : `${id}-aviso`}
          className={`w-full min-h-11 px-3 py-2 border rounded-lg tabular-nums focus:outline-none focus:ring-2 transition-colors ${
            error ? 'border-red-300 focus:ring-red-500' : 'border-neutral-300 focus:ring-vr-500'
          }`}
        />
        {error ? (
          <p id={erroId} className="text-xs text-red-500 mt-1">
            {error}
          </p>
        ) : (
          <p id={`${id}-aviso`} className="mt-1 flex items-center gap-1 text-xs text-amber-700">
            {fora && <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />}
            {fora ? 'Docker Hub indisponível, digite a versão' : 'Nenhuma versão publicada encontrada, digite a versão'}
          </p>
        )}
      </div>
    );
  }

  const qtdPre = data.versoes.filter((v) => v.preRelease).length;
  // A pré-release escolhida continua visível mesmo com as outras escondidas
  const visiveis = data.versoes.filter((v) => !v.preRelease || mostrarPre || v.versao === value);

  return (
    <fieldset aria-describedby={error ? erroId : undefined}>
      <legend className="block text-sm font-medium text-neutral-700 mb-1">{label}</legend>
      <ul className="max-h-72 overflow-y-auto rounded-lg border border-neutral-200 divide-y divide-neutral-100"
      >
        {visiveis.map((v) => {
          const escolhida = v.versao === value;
          return (
            <li key={v.versao}>
              <label
                className={`flex items-start gap-3 min-h-11 px-3 py-2.5 cursor-pointer transition-colors ${
                  escolhida ? 'bg-vr-50' : 'hover:bg-neutral-50'
                }`}
              >
                <input
                  type="radio"
                  name={id}
                  value={v.versao}
                  checked={escolhida}
                  onChange={() => onChange(v.versao)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-vr-600"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-neutral-900 tabular-nums break-all">{v.versao}</span>
                    {v.versao === data.maisNova && <Marca cor="verde">Mais nova</Marca>}
                    {v.falhas > 0 && <Marca cor="vermelho">Falhou em {v.falhas}</Marca>}
                    {v.preRelease && <Marca cor="cinza">Pré-release</Marca>}
                    {versaoAtual && v.versao === versaoAtual && <Marca cor="azul">Atual</Marca>}
                  </span>
                  <span className="mt-0.5 block text-xs text-neutral-500">
                    {tempoDesde(v.publicadaEm)} · {v.clientesNaVersao} {v.clientesNaVersao === 1 ? 'cliente' : 'clientes'}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
        {visiveis.length === 0 && <li className="px-3 py-3 text-sm text-neutral-500">Só há pré-releases publicadas.</li>}
      </ul>
      {qtdPre > 0 && (
        <button
          type="button"
          onClick={() => setMostrarPre((m) => !m)}
          aria-expanded={mostrarPre}
          className="mt-1 -ml-2 min-h-11 md:min-h-8 px-2 rounded-md text-sm font-medium text-vr-700 hover:bg-vr-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
        >
          {mostrarPre ? 'Esconder pré-releases' : `Mostrar pré-releases (${qtdPre})`}
        </button>
      )}
      {error && (
        <p id={erroId} className="text-xs text-red-500 mt-1">
          {error}
        </p>
      )}
    </fieldset>
  );
}
