import { useQuery, type QueryClient } from '@tanstack/react-query';
import { monitorApi } from '../../api/monitor';
import type { VersoesAgenteResponse } from '../../types/api';

export const CHAVE_VERSOES_AGENTE = ['monitor', 'agente', 'versoes'] as const;

/**
 * Versões publicadas do agente. Só ADMIN/DIRETORIA (o SUPORTE leva 403): quem chama passa `enabled`.
 * O backend já guarda 10 min de cache do Docker Hub.
 */
export function useVersoesAgente(enabled = true) {
  return useQuery({
    queryKey: CHAVE_VERSOES_AGENTE,
    queryFn: monitorApi.versoesAgente,
    staleTime: 5 * 60_000,
    enabled,
  });
}

/** Lista para escolher; sem ela (Docker Hub fora, erro ou nada publicado) a versão é digitada. */
export const temListaVersoes = (d: VersoesAgenteResponse | undefined) =>
  !!d && d.fonteDisponivel && d.versoes.length > 0;

/** Quantos clientes falharam nessa versão; 0 se ela não está na lista (digitada). */
export const falhasDaVersao = (d: VersoesAgenteResponse | undefined, versao: string) =>
  d?.versoes.find((v) => v.versao === versao)?.falhas ?? 0;

export const textoFalhas = (n: number) => `Essa versão falhou em ${n} ${n === 1 ? 'cliente' : 'clientes'}. Continuar?`;

/** Depois de definir uma versão alvo: listas, item do cliente e contagem de desatualizados. */
export function recarregarAgentes(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: ['monitor', 'suporte', 'clientes'] });
  queryClient.invalidateQueries({ queryKey: ['monitor', 'clientes'] });
  queryClient.invalidateQueries({ queryKey: CHAVE_VERSOES_AGENTE });
}
