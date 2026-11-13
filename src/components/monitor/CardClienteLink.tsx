import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PowerOff } from 'lucide-react';
import { textoDesativacao } from './textos';
import type { ClienteListaResponse } from '../../types/api';

interface Props {
  cliente: ClienteListaResponse;
  /** Página do cliente, já com a aba. */
  para: string;
  /** Lista de onde veio (caminho + filtros), para o "Voltar" da página do cliente. */
  lista: string;
  /** Ao lado do nome (situação, piloto). */
  selo?: ReactNode;
  children: ReactNode;
}

/** Casca dos cards das listas do Suporte. Cliente inativo: cinza, só com o texto da desativação. */
export function CardClienteLink({ cliente: c, para, lista, selo, children }: Props) {
  const inativo = !c.ativo;
  return (
    <Link
      to={para}
      state={{ lista }}
      className={`block min-w-0 rounded-xl border p-4 sm:p-5 shadow-card transition-all duration-200 hover:shadow-card-hover active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-vr-500 ${
        inativo ? 'bg-neutral-50 border-neutral-200 hover:border-neutral-300' : 'bg-white border-neutral-200 hover:border-vr-300'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className={`min-w-0 font-semibold break-words ${inativo ? 'text-neutral-500' : 'text-neutral-900'}`}>{c.nome}</p>
        {selo}
      </div>
      {inativo ? (
        <p className="mt-3 flex items-start gap-1.5 text-sm text-neutral-500">
          <PowerOff size={16} className="mt-0.5 shrink-0 text-neutral-400" aria-hidden="true" />
          <span className="min-w-0 break-words">
            {textoDesativacao(c)}
            {c.desativacao?.motivo && <> · {c.desativacao.motivo}</>}
          </span>
        </p>
      ) : (
        children
      )}
    </Link>
  );
}
