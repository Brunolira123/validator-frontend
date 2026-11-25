import { verificacaoLabel } from '../../labels';
import type { ClienteListaResponse, HistoricoVerificacoesCliente, StatusVerificacaoDia } from '../../types/api';

/** Tipos da tela: os que aparecem na matriz da semana ou na última execução de algum cliente, em ordem alfabética. */
export function tiposDaRotina(clientes: ClienteListaResponse[], historico: HistoricoVerificacoesCliente[] | undefined) {
  const tipos = new Set<string>();
  historico?.forEach((h) => h.dias.forEach((d) => d.verificacoes.forEach((v) => tipos.add(v.tipo))));
  clientes.forEach((c) => c.ultimaExecucao?.verificacoes.forEach((v) => tipos.add(v.tipo)));
  return [...tipos].sort();
}

/**
 * O cliente usa o tipo? Sim se ele rodou de verdade (OK ou FALHA) em algum dia da janela ou veio na última
 * execução. O backend manda todos os tipos para todo cliente, com NAO_RODOU no dia sem execução: um tipo que
 * nunca rodou na semana é "não se aplica", não "não rodou" (agente 2.4.3+ sem loja com consistência).
 */
export function usaTipo(tipo: string, cliente: ClienteListaResponse | undefined, h: HistoricoVerificacoesCliente | undefined) {
  if (cliente?.ultimaExecucao?.verificacoes.some((v) => v.tipo === tipo)) return true;
  // Nada rodou na semana (agente novo ou parado): não dá para saber o que ele usa, então é "não rodou"
  const rodouAlgo = !!cliente?.ultimaExecucao || !!h?.dias.some((d) => d.verificacoes.some((v) => v.status !== 'NAO_RODOU'));
  if (!rodouAlgo) return true;
  return !!h?.dias.some((d) => d.verificacoes.some((v) => v.tipo === tipo && (v.status === 'OK' || v.status === 'FALHA')));
}

export const statusLabel: Record<StatusVerificacaoDia, string> = {
  OK: 'ok',
  FALHA: 'falha',
  ERRO: 'erro ao ler o banco',
  NAO_RODOU: 'não rodou',
  NAO_SE_APLICA: 'não se aplica',
};

/** Hoje teve execução e algo falhou (loja com falha ou erro ao consultar o banco). */
export const falhouHoje = (c: ClienteListaResponse) => !!c.hoje && !c.hoje.ok;

/**
 * Até esta hora (America/Sao_Paulo) a falta da execução de hoje não é problema: a verificação diária do agente
 * roda às 07:00 (monitor.cron-diario no agente) e leva alguns minutos para chegar. Se o cron mudar, mude aqui.
 */
export const LIMITE_ROTINA = { hora: 7, minuto: 30 };

const horaSP = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** Ainda antes de LIMITE_ROTINA no horário de SP: cliente sem execução hoje está só aguardando. */
export function antesDaRotina(agora = new Date()) {
  const [h, m] = horaSP.format(agora).split(':').map(Number);
  return h * 60 + m < LIMITE_ROTINA.hora * 60 + LIMITE_ROTINA.minuto;
}

/**
 * Entra no "Precisa de atenção": falha, sem contato ou sem execução hoje. Os OK ficam só na matriz. Antes de
 * LIMITE_ROTINA, sem execução hoje não conta (falha e OFFLINE continuam entrando).
 */
export const precisaAtencao = (c: ClienteListaResponse, aguardando: boolean) =>
  c.situacao === 'FALHA' || c.situacao === 'OFFLINE' || (!c.hoje && !aguardando);

/**
 * "Desde" de uma linha com falha: o maior falhasSeguidas entre os tipos que estão falhando hoje, e o valor de
 * cada um para o tooltip. null quando a matriz ainda não chegou.
 */
export function desdeFalha(c: ClienteListaResponse, h: HistoricoVerificacoesCliente | undefined) {
  if (!h) return null;
  const hoje = h.dias.at(-1);
  const falhando = new Set(
    hoje?.verificacoes.filter((v) => v.status === 'FALHA' || v.status === 'ERRO').map((v) => v.tipo) ?? [],
  );
  // Sem a linha de hoje na matriz (ex.: a execução chegou depois do último refetch), cai nos tipos da lista
  if (falhando.size === 0 && c.hoje) {
    if (c.hoje.erro) Object.keys(h.falhasSeguidas).forEach((t) => falhando.add(t));
    c.hoje.verificacoes.filter((v) => v.falhas > 0).forEach((v) => falhando.add(v.tipo));
  }
  const porTipo = [...falhando].sort().map((t) => ({ tipo: t, dias: Math.max(1, h.falhasSeguidas[t] ?? 1) }));
  const maior = porTipo.reduce((m, p) => Math.max(m, p.dias), 1);
  const dica = porTipo.map((p) => `${verificacaoLabel(p.tipo)}: ${p.dias} ${p.dias === 1 ? 'dia' : 'dias'} seguidos`).join('\n');
  return { maior, dica };
}

/** Falhas da semana (FALHA ou ERRO, por tipo e dia) para ordenar a matriz. */
export const falhasNaSemana = (h: HistoricoVerificacoesCliente) =>
  h.dias.reduce((n, d) => n + d.verificacoes.filter((v) => v.status === 'FALHA' || v.status === 'ERRO').length, 0);

const diaSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });

/** "2026-11-18" → "qua 18"; o último dia da janela é "hoje". */
export function rotuloDia(data: string, ehHoje: boolean) {
  if (ehHoje) return 'hoje';
  const [a, m, d] = data.split('-').map(Number);
  return `${diaSemana.format(new Date(a, m - 1, d)).replace('.', '')} ${d}`;
}
