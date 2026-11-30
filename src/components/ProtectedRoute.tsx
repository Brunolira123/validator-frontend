import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { comVoltar } from '../voltar';
import { useAuthStore } from '../stores/authStore';
import type { Perfil } from '../types/api';

interface Props {
  /** Sem `children`, guarda as rotas filhas (renderiza o <Outlet />). */
  children?: React.ReactNode;
  /** Sem `perfis`, basta estar logado. Com, quem não está na lista volta para a home. */
  perfis?: Perfil[];
}

export function ProtectedRoute({ children, perfis }: Props) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const perfil = useAuthStore((s) => s.usuario?.perfil);
  const { pathname, search } = useLocation();

  if (!isAuthenticated) {
    // Volta para cá depois do login (o QR das etiquetas abre /ti/item/... no celular)
    return <Navigate to={comVoltar(pathname + search)} replace />;
  }

  if (perfis && (!perfil || !perfis.includes(perfil))) {
    return <Navigate to="/" replace />;
  }

  return <>{children ?? <Outlet />}</>;
}
