import type { FiltroClientes, SituacaoMonitor } from '../../types/api';

/** Situações que a lista filtra (INATIVO entra pelo "Mostrar inativos"). */
export const situacoesFiltro: { valor: SituacaoMonitor; label: string }[] = [
  { valor: 'FALHA', label: 'Falha' },
  { valor: 'OFFLINE', label: 'Offline' },
  { valor: 'AGUARDANDO', label: 'Aguardando' },
  { valor: 'OK', label: 'OK' },
];

const situacoesValidas = new Set<string>(situacoesFiltro.map((s) => s.valor));

/** Interruptores da lista: o nome na URL é o mesmo parâmetro do backend. */
export const chavesBooleanas = ['comParado', 'agenteDesatualizado', 'piloto', 'inativos', 'semVersaoBanco'] as const;
export type ChaveBooleana = (typeof chavesBooleanas)[number];

/** O que cada tela filtra. versaoBanco leva junto o semVersaoBanco. */
export type CampoFiltro = 'busca' | 'situacao' | 'versaoBanco' | Exclude<ChaveBooleana, 'semVersaoBanco'>;

export const camposMonitoramento: CampoFiltro[] = ['busca', 'situacao', 'versaoBanco'];
export const camposContainers: CampoFiltro[] = ['busca', 'comParado', 'agenteDesatualizado', 'piloto', 'inativos'];

/** Parâmetros da URL que pertencem a esses campos. */
function chavesUrl(campos: CampoFiltro[]) {
  return new Set<string>(campos.flatMap((c) => (c === 'versaoBanco' ? ['versaoBanco', 'semVersaoBanco'] : [c])));
}

/**
 * URL → filtro do backend, só com os campos da tela: um ?comParado=1 colado no Monitoramento não filtra
 * escondido. ?piloto=1 vira piloto=true; ausente não filtra.
 */
export function filtroDaUrl(params: URLSearchParams, campos: CampoFiltro[]): FiltroClientes {
  const aceitas = chavesUrl(campos);
  const f: FiltroClientes = {};
  if (aceitas.has('busca')) f.busca = params.get('busca')?.trim() || undefined;
  if (aceitas.has('situacao')) {
    f.situacao = params.getAll('situacao').filter((s): s is SituacaoMonitor => situacoesValidas.has(s));
  }
  if (aceitas.has('versaoBanco')) f.versaoBanco = params.getAll('versaoBanco').filter(Boolean);
  for (const chave of chavesBooleanas) {
    if (aceitas.has(chave) && params.get(chave) === '1') f[chave] = true;
  }
  return f;
}

export function temFiltro(params: URLSearchParams, campos: CampoFiltro[]) {
  const aceitas = chavesUrl(campos);
  return [...params.keys()].some((k) => aceitas.has(k));
}

export function comBooleano(params: URLSearchParams, chave: ChaveBooleana, ligado: boolean) {
  const novo = new URLSearchParams(params);
  if (ligado) novo.set(chave, '1');
  else novo.delete(chave);
  return novo;
}

export function comLista(params: URLSearchParams, chave: 'situacao' | 'versaoBanco', valores: string[]) {
  const novo = new URLSearchParams(params);
  novo.delete(chave);
  valores.forEach((v) => novo.append(chave, v));
  return novo;
}

export function comBusca(params: URLSearchParams, busca: string) {
  const novo = new URLSearchParams(params);
  if (busca.trim()) novo.set('busca', busca);
  else novo.delete('busca');
  return novo;
}
