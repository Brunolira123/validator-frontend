import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useLocation, useSearchParams } from 'react-router-dom';
import { monitorApi } from '../../api/monitor';
import { filtroDaUrl, temFiltro, type CampoFiltro } from './filtrosUrl';

/** Lista sem filtro (só ativos): a mesma chave do painel da home, para dividir o cache. */
export const CHAVE_CLIENTES_ATIVOS = ['monitor', 'clientes'] as const;

/**
 * Consultas das telas do Suporte: `filtrada` com os filtros da URL que a tela aceita e `ativos` sem filtro, para
 * os indicadores e o "Atualizar agentes". Sem filtro na URL as duas são a mesma consulta. Refetch de 60 s: a tela
 * fica aberta no monitor do suporte.
 */
export function useListaClientes(campos: CampoFiltro[]) {
  const [params] = useSearchParams();
  const { pathname, search } = useLocation();
  const filtrando = temFiltro(params, campos);
  const filtro = filtroDaUrl(params, campos);

  const ativos = useQuery({
    queryKey: CHAVE_CLIENTES_ATIVOS,
    queryFn: () => monitorApi.listar(),
    refetchInterval: 60_000,
  });

  const filtrada = useQuery({
    queryKey: ['monitor', 'clientes', filtro],
    queryFn: () => monitorApi.listar(filtro),
    enabled: filtrando,
    // Troca de filtro não pisca a lista inteira
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

  return {
    filtrando,
    lista: filtrando ? filtrada : ativos,
    ativos,
    /** Caminho + filtros, para o "Voltar" da página do cliente. */
    voltar: `${pathname}${search}`,
  };
}
