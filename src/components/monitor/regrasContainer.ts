import { abaixoDe, VERSAO_MINIMA_ACAO, VERSAO_MINIMA_LOG } from '../../versaoAgente';
import type { SuporteClienteResponse } from '../../types/api';

/** Por que o log não pode ser pedido (null = pode). Vale para o cliente inteiro. */
export function motivoSemLog(c: SuporteClienteResponse): string | null {
  if (c.situacao === 'OFFLINE') return 'Cliente offline: o agente não buscaria o pedido.';
  if (abaixoDe(c.versaoAgente, VERSAO_MINIMA_LOG)) {
    return `Agente desatualizado (${c.versaoAgente ?? 'versão desconhecida'}): o log precisa da ${VERSAO_MINIMA_LOG} ou mais nova.`;
  }
  return null;
}

/** Idem para Iniciar/Reiniciar. */
export function motivoSemAcao(c: SuporteClienteResponse): string | null {
  if (c.situacao === 'OFFLINE') return 'Cliente offline: o agente não buscaria o pedido.';
  if (abaixoDe(c.versaoAgente, VERSAO_MINIMA_ACAO)) {
    return `Agente desatualizado (${c.versaoAgente ?? 'versão desconhecida'}): iniciar e reiniciar precisam da ${VERSAO_MINIMA_ACAO} ou mais nova.`;
  }
  return null;
}
