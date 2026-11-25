import { formatarDiaMesInstante, verificacaoLabel } from '../../labels';
import type { ClienteListaResponse, ExecucaoMonitor } from '../../types/api';

/** "Desativado em 12/11 por Fulano · motivo". */
export function textoDesativacao(c: ClienteListaResponse) {
  const d = c.desativacao;
  if (!d) return 'Desativado';
  return [`Desativado em ${formatarDiaMesInstante(d.em)}`, d.porNome && `por ${d.porNome}`].filter(Boolean).join(' ');
}

/** Resumo de uma execução: erro, lojas com falha ou tudo ok. */
export function resumoExecucao(e: ExecucaoMonitor) {
  if (e.erro) return `Erro: ${e.erro}`;
  if (e.lojasComFalha > 0) return `${e.lojasComFalha} de ${e.totalLojas} loja(s) com falha`;
  return `${e.totalLojas} loja(s) ok`;
}

/** Agente 2.4.3+: a loja sem consistência nos últimos 6 meses vai sem a verificação CONSISTENCIA. */
export const AJUDA_CONSISTENCIA = 'Lojas sem consistência nos últimos 6 meses não entram na verificação de consistência';

/** Linha da loja para um tipo que as outras lojas têm e ela não: não se aplica, não é falha. */
export function textoTipoAusente(tipo: string) {
  if (tipo === 'CONSISTENCIA') return 'Consistência: não usada (sem registro nos últimos 6 meses)';
  return `${verificacaoLabel(tipo)}: não se aplica`;
}
