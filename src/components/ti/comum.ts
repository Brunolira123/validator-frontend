import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import {
  Code,
  Cpu,
  Database,
  FileText,
  Globe,
  MonitorSmartphone,
  Package,
  Puzzle,
  Shield,
  type LucideIcon,
} from 'lucide-react';
import { deveRetentar } from '../../api/erro';
import { tiApi } from '../../api/ti';
import type { EquipamentoTi, StatusEquipamento, TipoAlertaTi } from '../../types/ti';

/** O inventário do GLPI muda devagar (o backend guarda 5 min de cache). */
export const STALE_TI = 2 * 60_000;

export const chavesTi = {
  equipamentos: ['ti', 'equipamentos'] as const,
  alertas: ['ti', 'alertas'] as const,
  resumo: ['ti', 'resumo'] as const,
  mapa: ['ti', 'mapa'] as const,
  salas: ['ti', 'salas'] as const,
  estados: ['ti', 'estados'] as const,
  fichas: (id: number) => ['ti', 'ficha', id] as const,
  ficha: (id: number, incluirSistema: boolean) => ['ti', 'ficha', id, incluirSistema] as const,
  alteracoes: (id: number) => ['ti', 'alteracoes', id] as const,
  fornecedores: (busca: string) => ['ti', 'fornecedores', busca] as const,
  softwares: (busca: string, incluirSistema: boolean) => ['ti', 'softwares', busca, incluirSistema] as const,
  visaoGeral: (incluirSistema: boolean) => ['ti', 'visao-geral', incluirSistema] as const,
};

/** 503: GLPI não configurado (ou fora do ar sem cache). A tela mostra o aviso no lugar do conteúdo. */
export function eh503(e: unknown) {
  return isAxiosError(e) && e.response?.status === 503;
}

/** Repetir o 503 não adianta: a configuração não muda entre uma tentativa e outra. */
export const retryTi = (n: number, e: Error) => !eh503(e) && deveRetentar(n, e);

const opcoes = { staleTime: STALE_TI, retry: retryTi };

export function useEquipamentosTi() {
  return useQuery({ queryKey: chavesTi.equipamentos, queryFn: tiApi.equipamentos, ...opcoes });
}

export function useAlertasTi() {
  return useQuery({ queryKey: chavesTi.alertas, queryFn: tiApi.alertas, ...opcoes });
}

export function useResumoTi() {
  return useQuery({ queryKey: chavesTi.resumo, queryFn: tiApi.resumo, ...opcoes });
}

export function useMapaTi() {
  return useQuery({ queryKey: chavesTi.mapa, queryFn: tiApi.mapa, ...opcoes });
}

export function useSalasTi() {
  return useQuery({ queryKey: chavesTi.salas, queryFn: tiApi.salas, ...opcoes });
}

/** Quem usa o PC: o responsável do portal ou, sem ele, o último logado (em cinza, com "(logado)"). */
export function pessoaDe(e: Pick<EquipamentoTi, 'responsavel' | 'usuarioLogado'>) {
  if (e.responsavel?.nome) return { nome: e.responsavel.nome, logado: false };
  if (e.usuarioLogado) return { nome: e.usuarioLogado, logado: true };
  return null;
}

/** A partir de 5 anos o PC entra na lista de troca. */
export const IDADE_TROCA = 5;

export function rotuloIdade(anos: number) {
  return anos === 0 ? 'menos de 1 ano' : `${anos} ${anos === 1 ? 'ano' : 'anos'}`;
}

export const origemIdadeTexto = {
  COMPRA: 'pela data de compra',
  BIOS: 'pela data da BIOS (aproximada)',
} as const;

const moedaFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatarMoeda(v: number) {
  return moedaFmt.format(v);
}

/** 48600 → "R$ 48,6 mil"; 1250000 → "R$ 1,25 mi". */
export function formatarMoedaCurta(v: number) {
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi`;
  if (v >= 10_000) return `R$ ${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;
  return moedaFmt.format(v);
}

/** Ícone por grupo de software (app.ti.softwares-grupos); grupo novo cai no pacote. */
const iconesGrupo: Record<string, LucideIcon> = {
  'Acesso remoto': MonitorSmartphone,
  Office: FileText,
  'VR Software': Puzzle,
  Navegadores: Globe,
  'Banco de dados': Database,
  Desenvolvimento: Code,
  Segurança: Shield,
  'Drivers e componentes': Cpu,
};

export function iconeGrupo(grupo: string): LucideIcon {
  return iconesGrupo[grupo] ?? Package;
}

export const GRUPO_OUTROS = 'Outros';
/** Acesso remoto sempre em destaque âmbar. */
export const GRUPO_ACESSO_REMOTO = 'Acesso remoto';

/** Do mais grave para o menos grave, como a lista deve ser lida. */
export const ordemStatus: Record<StatusEquipamento, number> = { PROBLEMA: 0, SEM_COLETA: 1, ATENCAO: 2, OK: 3 };
export const statusEmOrdem: StatusEquipamento[] = ['PROBLEMA', 'SEM_COLETA', 'ATENCAO', 'OK'];

export const rotuloStatus: Record<StatusEquipamento, string> = {
  OK: 'Tudo certo',
  ATENCAO: 'Atenção',
  SEM_COLETA: 'Sem coleta recente',
  PROBLEMA: 'Problema',
};

export const bolinhaStatus: Record<StatusEquipamento, string> = {
  OK: 'bg-green-500',
  ATENCAO: 'bg-amber-500',
  SEM_COLETA: 'bg-neutral-400',
  PROBLEMA: 'bg-red-500',
};

export const seloStatus: Record<StatusEquipamento, string> = {
  OK: 'bg-green-50 text-green-800 ring-green-200',
  ATENCAO: 'bg-amber-50 text-amber-800 ring-amber-200',
  SEM_COLETA: 'bg-neutral-100 text-neutral-700 ring-neutral-200',
  PROBLEMA: 'bg-red-50 text-red-700 ring-red-200',
};

/** Card de alerta: vermelho para PROBLEMA, âmbar para ATENCAO e SEM_COLETA. */
export function tomAlerta(nivel: StatusEquipamento) {
  return nivel === 'PROBLEMA'
    ? { base: 'border-red-200 bg-red-50 text-red-700', ativo: 'border-red-600 ring-2 ring-red-600' }
    : { base: 'border-amber-200 bg-amber-50 text-amber-800', ativo: 'border-amber-600 ring-2 ring-amber-600' };
}

const rotulosAlerta: Record<TipoAlertaTi, [string, string]> = {
  DISCO_CHEIO: ['disco cheio', 'discos cheios'],
  SEM_COLETA: ['sem coleta recente', 'sem coleta recente'],
  GARANTIA: ['garantia vencendo', 'garantias vencendo'],
  SEM_PATRIMONIO: ['sem patrimônio', 'sem patrimônio'],
  SOFTWARE_PROIBIDO: ['com software proibido', 'com software proibido'],
};

/** "1 disco cheio", "12 sem patrimônio". Tipo novo do backend aparece capitalizado. */
export function rotuloAlerta(tipo: string, total: number) {
  const r = rotulosAlerta[tipo as TipoAlertaTi];
  if (r) return r[total === 1 ? 0 : 1];
  return tipo.charAt(0) + tipo.slice(1).toLowerCase().replace(/_/g, ' ');
}

/** LocalDateTime do GLPI vem no fuso de São Paulo sem offset (sem horário de verão desde 2019). */
export function dataSaoPaulo(local: string): Date {
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(local) ? local : `${local}-03:00`);
}

const dataHoraSp = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });

/** "27/11/2026 14:09" (horário de São Paulo). */
export function formatarColeta(local: string) {
  return dataHoraSp.format(dataSaoPaulo(local));
}

/** "há 2 h", "agora", "há 3 dias". */
export function relativo(local: string) {
  const minutos = Math.floor((Date.now() - dataSaoPaulo(local).getTime()) / 60_000);
  if (minutos < 1) return 'agora';
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `há ${horas} h`;
  const dias = Math.floor(horas / 24);
  if (dias < 60) return `há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
  const meses = Math.floor(dias / 30);
  return `há ${meses} meses`;
}

/** 16384 → "16 GB"; 512 → "512 MB"; 1048576 → "1 TB". */
export function formatarMb(mb: number | null | undefined) {
  if (mb == null) return '—';
  if (mb >= 1024 * 1024) return `${(mb / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} TB`;
  if (mb >= 1024) return `${(mb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: mb >= 10 * 1024 ? 0 : 1 })} GB`;
  return `${mb.toLocaleString('pt-BR')} MB`;
}

/** Barra de uso: ≥90% vermelho, ≥75% âmbar. */
export function corUso(pct: number) {
  if (pct >= 90) return { barra: 'bg-red-500', texto: 'text-red-700' };
  if (pct >= 75) return { barra: 'bg-amber-500', texto: 'text-amber-800' };
  return { barra: 'bg-green-500', texto: 'text-neutral-700' };
}

/** Busca sem acento e sem maiúsculas. */
export function normalizar(s: string | null | undefined) {
  return (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** true a partir de `min-width` (ex.: 1280px, o xl do Tailwind); acompanha o redimensionamento. */
export function useLarguraMinima(px: number) {
  const consulta = `(min-width: ${px}px)`;
  return useSyncExternalStore(
    (avisar) => {
      const m = window.matchMedia(consulta);
      m.addEventListener('change', avisar);
      return () => m.removeEventListener('change', avisar);
    },
    () => window.matchMedia(consulta).matches,
  );
}
