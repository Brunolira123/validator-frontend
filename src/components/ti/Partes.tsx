import { createElement } from 'react';
import { CloudOff, ServerCrash, type LucideProps } from 'lucide-react';
import { mensagemErro } from '../../api/erro';
import { formatarDataHora } from '../../labels';
import { Card } from '../Card';
import { ErrorAlert } from '../ErrorAlert';
import type { ItemtypeTi, ResponsavelTi, StatusEquipamento } from '../../types/ti';
import { bolinhaStatus, corUso, eh503, formatarColeta, iconeBem, iconeGrupo, relativo, rotuloStatus } from './comum';
import { documentoTexto, rotuloVinculo, tomVinculo } from './documento';

/** Faixa de quando o backend respondeu com o último cache porque o GLPI falhou. */
export function FaixaGlpiFora({ fonteDisponivel, atualizadoEm }: { fonteDisponivel?: boolean; atualizadoEm?: string | null }) {
  if (fonteDisponivel !== false) return null;
  return (
    <div role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
      <CloudOff size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>
        GLPI fora do ar, mostrando dados de{' '}
        <strong className="font-semibold">{atualizadoEm ? formatarDataHora(atualizadoEm) : 'antes da queda'}</strong>
      </span>
    </div>
  );
}

/** Erro da tela: o 503 vira um aviso de integração; o resto, o alerta vermelho de sempre. */
export function ErroTi({ erro, fallback }: { erro: unknown; fallback: string }) {
  if (eh503(erro)) {
    return (
      <Card>
        <div className="text-center py-8 px-2">
          <ServerCrash size={32} className="mx-auto text-neutral-300" aria-hidden="true" />
          <p className="mt-3 font-semibold text-neutral-800">{mensagemErro(erro, 'Integração com o GLPI não configurada')}</p>
          <p className="mt-1 text-sm text-neutral-500">O inventário dos PCs vem do GLPI. Confira a configuração no backend.</p>
        </div>
      </Card>
    );
  }
  return <ErrorAlert>{mensagemErro(erro, fallback)}</ErrorAlert>;
}

export function Carregando({ texto = 'Carregando...' }: { texto?: string }) {
  return (
    <p className="text-neutral-500 py-4" role="status">
      {texto}
    </p>
  );
}

export function Bolinha({ status, className = '' }: { status: StatusEquipamento; className?: string }) {
  return (
    <span
      role="img"
      aria-label={rotuloStatus[status]}
      title={rotuloStatus[status]}
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${bolinhaStatus[status]} ${className}`}
    />
  );
}

export function BarraUso({ pct, cinza = false, className = '' }: { pct: number; cinza?: boolean; className?: string }) {
  const cor = corUso(pct);
  return (
    <div className={`h-1.5 rounded-full bg-neutral-100 overflow-hidden ${className}`} aria-hidden="true">
      <div className={`h-full rounded-full ${cinza ? 'bg-neutral-300' : cor.barra}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  );
}

/** "há 2 h", com a data completa no tooltip. */
export function UltimaColeta({ quando }: { quando: string | null }) {
  if (!quando) return <span className="text-neutral-400">nunca</span>;
  return (
    <time dateTime={quando} title={formatarColeta(quando)}>
      {relativo(quando)}
    </time>
  );
}

/** Ícone do grupo de software (o mapa fica em comum.ts). */
export function IconeGrupo({ grupo, ...props }: { grupo: string } & LucideProps) {
  return createElement(iconeGrupo(grupo), { 'aria-hidden': true, ...props });
}

/** Ícone do bem pelo tipo (Mouse, Notebook, Monitor...). */
export function IconeBem({ tipo, itemtype, ...props }: { tipo: string | null | undefined; itemtype: ItemtypeTi } & LucideProps) {
  return createElement(iconeBem(tipo, itemtype), { 'aria-hidden': true, ...props });
}

/** Bolinha na cor do departamento e o nome; sem departamento, o texto em cinza. */
export function NomeDepartamento({
  departamento,
  vazio = '—',
}: {
  departamento: { nome: string; cor: string | null; origem?: 'COLABORADOR' | 'ITEM' } | null | undefined;
  vazio?: string;
}) {
  if (!departamento) return <span className="text-neutral-400">{vazio}</span>;
  const origem =
    departamento.origem === 'COLABORADOR' ? ' (do colaborador)' : departamento.origem === 'ITEM' ? ' (definido no item)' : '';
  return (
    <span className="inline-flex max-w-full items-center gap-1.5" title={`${departamento.nome}${origem}`}>
      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: departamento.cor ?? '#64748B' }} />
      <span className="truncate">{departamento.nome}</span>
    </span>
  );
}

/** Selo do vínculo (CLT, PJ, Estágio, Outro) ao lado do nome; o documento mascarado fica no tooltip. */
export function SeloVinculo({ responsavel }: { responsavel: ResponsavelTi | null | undefined }) {
  const v = responsavel?.vinculo;
  if (!v) return null;
  const doc = documentoTexto(responsavel);
  return (
    <span
      title={doc ?? `Vínculo: ${rotuloVinculo[v]}`}
      className={`inline-flex shrink-0 items-center rounded px-1.5 text-[11px] font-semibold leading-[1.125rem] ring-1 ring-inset ${tomVinculo[v]}`}
    >
      {rotuloVinculo[v]}
      {doc && <span className="sr-only">, {doc}</span>}
    </span>
  );
}

/** Nome do responsável com o selo do vínculo; o nome longo é cortado, com o nome e o documento no tooltip. */
export function NomeResponsavel({ responsavel, className = '' }: { responsavel: ResponsavelTi | null | undefined; className?: string }) {
  if (!responsavel?.nome) return null;
  const doc = documentoTexto(responsavel);
  return (
    <span className={`inline-flex min-w-0 max-w-full items-center gap-1.5 ${className}`}>
      <span className="min-w-0 truncate" title={doc ? `${responsavel.nome} · ${doc}` : responsavel.nome}>
        {responsavel.nome}
      </span>
      <SeloVinculo responsavel={responsavel} />
    </span>
  );
}
