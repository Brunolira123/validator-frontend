import type { LucideIcon } from 'lucide-react';

interface Props {
  label: string;
  /** undefined: ainda carregando ou sem dado (aparece "—"). */
  valor: number | undefined;
  icone: LucideIcon;
  /** Cor do ícone e do fundo dele; com valor zero o indicador fica neutro. */
  cor: { icone: string; fundo: string };
  detalhe?: string;
}

/** Número com ícone, no topo das telas do Suporte e no painel da home. */
export function Indicador({ label, valor, icone: Icone, cor, detalhe }: Props) {
  const ativo = !!valor && valor > 0;
  return (
    <div className="flex items-start gap-3 rounded-lg border border-neutral-200 bg-white p-3">
      <div className={`p-2 rounded-lg shrink-0 ${ativo ? cor.fundo : 'bg-neutral-100'}`}>
        <Icone size={18} aria-hidden="true" className={ativo ? cor.icone : 'text-neutral-400'} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-neutral-600">{label}</p>
        <p className="text-2xl font-semibold text-neutral-900 mt-0.5 tabular-nums">
          {valor === undefined ? '—' : valor.toLocaleString('pt-BR')}
        </p>
        {detalhe && <p className="text-xs text-neutral-500 mt-0.5">{detalhe}</p>}
      </div>
    </div>
  );
}
