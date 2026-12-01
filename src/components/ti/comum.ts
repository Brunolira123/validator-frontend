import { useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import {
  Armchair,
  BatteryCharging,
  Code,
  Cpu,
  Headphones,
  Keyboard,
  Laptop,
  Mouse,
  Monitor,
  PcCase,
  Printer,
  Server,
  Smartphone,
  Usb,
  Webcam,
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
import type { EquipamentoTi, ItemtypeTi, SlugItemTi, StatusEquipamento, TipoAlertaTi } from '../../types/ti';

/** O inventário do GLPI muda devagar (o backend guarda 5 min de cache). */
export const STALE_TI = 2 * 60_000;

export const chavesTi = {
  equipamentos: ['ti', 'equipamentos'] as const,
  alertas: ['ti', 'alertas'] as const,
  resumo: ['ti', 'resumo'] as const,
  mapa: ['ti', 'mapa'] as const,
  departamentos: ['ti', 'departamentos'] as const,
  colaboradores: (filtro: object) => ['ti', 'colaboradores', filtro] as const,
  colaborador: (id: number) => ['ti', 'colaborador', id] as const,
  estados: (tipo: SlugItemTi) => ['ti', 'estados', tipo] as const,
  alteracoesItem: (tipo: SlugItemTi, id: number) => ['ti', 'alteracoes-item', tipo, id] as const,
  perifericos: (incluirOcultos: boolean) => ['ti', 'perifericos', incluirOcultos] as const,
  periferico: (itemtype: ItemtypeTi, id: number) => ['ti', 'periferico', itemtype, id] as const,
  tiposPeriferico: ['ti', 'tipos-periferico'] as const,
  patrimonio: ['ti', 'patrimonio'] as const,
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

/**
 * Muda um parâmetro da URL partindo da URL atual, não dos params do último render: dois filtros mudados em seguida
 * (antes de a navegação terminar) não se apagam.
 */
export function useMudarParams() {
  const [, setParams] = useSearchParams();
  return (mudancas: Record<string, string | null>) => {
    const n = new URLSearchParams(window.location.search);
    for (const [chave, valor] of Object.entries(mudancas)) {
      if (valor) n.set(chave, valor);
      else n.delete(chave);
    }
    setParams(n, { replace: true });
  };
}

/** Baixa o blob com o nome dado (o link temporário é liberado depois de o download começar). */
export function baixarArquivo(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** "Mouse Logitech M90" → "mouse-logitech-m90", para nome de arquivo. */
export function slugArquivo(s: string) {
  return (
    normalizar(s)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  );
}

/** Data local (aaaa-mm-dd), não a de UTC: às 22h em São Paulo ainda é hoje. */
export const hojeIso = () => new Date().toLocaleDateString('en-CA');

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

export function useDepartamentosTi() {
  return useQuery({ queryKey: chavesTi.departamentos, queryFn: tiApi.departamentos, ...opcoes });
}

/** Todos os ativos, para o seletor de responsável e o destino do desligamento. */
export function useColaboradoresTi() {
  return useQuery({ queryKey: chavesTi.colaboradores({}), queryFn: () => tiApi.colaboradores(), ...opcoes });
}

export function usePatrimonioTi() {
  return useQuery({ queryKey: chavesTi.patrimonio, queryFn: tiApi.patrimonio, ...opcoes });
}

/** Depois de gravar qualquer bem: o que mostra patrimônio, responsável, vínculo ou valor recarrega. */
export function invalidarBens(qc: QueryClient) {
  for (const k of ['equipamentos', 'ficha', 'resumo', 'alertas', 'patrimonio', 'perifericos', 'periferico', 'alteracoes', 'alteracoes-item', 'colaboradores', 'colaborador']) {
    qc.invalidateQueries({ queryKey: ['ti', k] });
  }
}

export const slugDe: Record<ItemtypeTi, SlugItemTi> = {
  Computer: 'computador',
  Monitor: 'monitor',
  Peripheral: 'periferico',
  Printer: 'impressora',
};

/** Nomes do slug no plural, para os cards e o filtro do Patrimônio. */
export const rotuloSlug: Record<SlugItemTi, { um: string; varios: string }> = {
  computador: { um: 'PC', varios: 'PCs' },
  monitor: { um: 'monitor', varios: 'monitores' },
  periferico: { um: 'periférico', varios: 'periféricos' },
  impressora: { um: 'impressora', varios: 'impressoras' },
};

/** Ícone do bem pelo tipo (Mouse, Notebook...), com o itemtype de reserva. */
export function iconeBem(tipo: string | null | undefined, itemtype: ItemtypeTi): LucideIcon {
  const t = normalizar(tipo);
  const pares: [string, LucideIcon][] = [
    ['teclado', Keyboard],
    ['keyboard', Keyboard],
    ['mouse', Mouse],
    ['headset', Headphones],
    ['fone', Headphones],
    ['nobreak', BatteryCharging],
    ['ups', BatteryCharging],
    ['dock', Usb],
    ['webcam', Webcam],
    ['camera', Webcam],
    ['cadeira', Armchair],
    ['celular', Smartphone],
    ['smartphone', Smartphone],
    ['notebook', Laptop],
    ['laptop', Laptop],
    ['servidor', Server],
    ['server', Server],
    ['monitor', Monitor],
    ['impressora', Printer],
  ];
  for (const [chave, icone] of pares) if (t.includes(chave)) return icone;
  return { Computer: PcCase, Monitor, Printer, Peripheral: Package }[itemtype];
}

/** O cabeçalho da ficha enquanto ela carrega, quando o PC não está na lista (veio de outra tela). */
export function equipamentoMinimo(id: number, nome: string, responsavel: string | null): EquipamentoTi {
  return {
    id,
    nome,
    responsavel: responsavel ? { nome: responsavel, desde: null, observacao: null } : null,
    usuarioLogado: null,
    tipo: null,
    fabricante: null,
    modelo: null,
    serie: null,
    patrimonio: null,
    estado: null,
    local: null,
    departamento: null,
    ultimaColeta: null,
    ultimoBoot: null,
    sistema: null,
    discoUsoPct: null,
    garantiaAte: null,
    idadeAnos: null,
    idadeOrigem: null,
    status: 'OK',
    alertas: [],
  };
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
  MONITOR_SEM_SERIE: ['monitor sem série', 'monitores sem série'],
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
