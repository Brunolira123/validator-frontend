import { Navigate, useLocation, useParams } from 'react-router-dom';

/** Rotas antigas: mantém links, favoritos e PWA instalado funcionando. A query (?aba=, filtros) vai junto. */
export function RedirecionarComId({ para }: { para: string }) {
  const { id } = useParams();
  const { search } = useLocation();
  return <Navigate to={`${para}/${id}${search}`} replace />;
}

/** Rota antiga sem id, levando a query junto. */
export function Redirecionar({ para }: { para: string }) {
  const { search } = useLocation();
  return <Navigate to={`${para}${search}`} replace />;
}
