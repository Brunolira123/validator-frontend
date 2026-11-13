import { useState } from 'react';
import { ArrowUpCircle, X } from 'lucide-react';
import { Button } from '../Button';
import { useVersoesAgente } from './versoesAgente';
import type { EscopoVersaoAlvo } from '../../types/api';

const CHAVE_DISPENSADA = 'monitor.agente.versaoDispensada';

function lerDispensada(): string | null {
  try {
    return localStorage.getItem(CHAVE_DISPENSADA);
  } catch {
    return null;
  }
}

interface Props {
  /** Abre o "Atualizar agentes" já preenchido. Indisponível enquanto a lista do Suporte carrega. */
  onAtualizar: (versao: string, escopo: EscopoVersaoAlvo) => void;
  podeAbrir: boolean;
}

/** "Agente x disponível" no topo da lista. Só para ADMIN/DIRETORIA; dispensada volta quando sai versão nova. */
export function FaixaVersaoAgente({ onAtualizar, podeAbrir }: Props) {
  const { data } = useVersoesAgente();
  const [dispensada, setDispensada] = useState(lerDispensada);

  if (!data?.maisNova || data.clientesDesatualizados <= 0 || dispensada === data.maisNova) return null;
  const { maisNova, clientesDesatualizados: qtd, pilotoPendente } = data;

  const dispensar = () => {
    setDispensada(maisNova);
    try {
      localStorage.setItem(CHAVE_DISPENSADA, maisNova);
    } catch {
      // Sem storage (aba anônima, bloqueado): fica dispensada só até recarregar
    }
  };

  return (
    <div
      role="status"
      className="mb-4 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 sm:pl-4"
    >
      <div className="flex items-start gap-2 min-w-0 flex-1">
        <ArrowUpCircle size={18} className="mt-0.5 shrink-0 text-sky-700" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm text-sky-950">
          <span className="font-semibold">Agente <span className="tabular-nums">{maisNova}</span> disponível</span>
          <span className="text-sky-800">
            {' '}
            · {qtd} {qtd === 1 ? 'cliente em versão anterior' : 'clientes em versão anterior'}
          </span>
        </p>
        <button
          type="button"
          onClick={dispensar}
          aria-label="Dispensar aviso"
          title="Dispensar até a próxima versão"
          className="sm:hidden -mr-1 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-sky-700 hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="flex items-center gap-1">
        <Button
          className="w-full sm:w-auto md:min-h-9"
          disabled={!podeAbrir}
          onClick={() => onAtualizar(maisNova, pilotoPendente ? 'PILOTO' : 'TODOS')}
        >
          {pilotoPendente ? 'Atualizar piloto' : 'Atualizar todos'}
        </Button>
        <button
          type="button"
          onClick={dispensar}
          aria-label="Dispensar aviso"
          title="Dispensar até a próxima versão"
          className="hidden sm:inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-sky-700 hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
