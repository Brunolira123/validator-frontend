import { createBrowserRouter, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Inicio from './pages/Inicio';
import Clientes from './pages/Clientes';
import Prospeccao from './pages/Prospeccao';
import Levantamentos from './pages/Levantamentos';
import Relatorios from './pages/Relatorios';
import SuporteMonitoramento from './pages/SuporteMonitoramento';
import SuporteContainers from './pages/SuporteContainers';
import SuporteCliente from './pages/SuporteCliente';
import Usuarios from './pages/Usuarios';
import NotFound from './pages/NotFound';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';
import ClienteDetalhe from './pages/ClienteDetalhe';
import LevantamentoDetalhe from './pages/LevantamentoDetalhe';
import { Redirecionar, RedirecionarComId } from './components/RedirecionarComId';
import { modulo } from './modulos';
import Planejamentos from './pages/projetos/Planejamentos';
import PlanejamentoDetalhe from './pages/projetos/PlanejamentoDetalhe';
import Templates from './pages/projetos/Templates';
import TemplateEditor from './pages/projetos/TemplateEditor';
import Categorias from './pages/projetos/Categorias';
import Feriados from './pages/projetos/Feriados';
import { perfisEditores } from './projetos';
import TiEscritorio from './pages/ti/TiEscritorio';
import TiColaboradores from './pages/ti/TiColaboradores';
import TiEquipamentos from './pages/ti/TiEquipamentos';
import TiPatrimonio from './pages/ti/TiPatrimonio';
import TiItem from './pages/ti/TiItem';
import TiSoftwares from './pages/ti/TiSoftwares';

const comercial = modulo('comercial');
const suporte = modulo('suporte');
const projetos = modulo('projetos');
const ti = modulo('ti');

export const router = createBrowserRouter([
  {
    path: '/login',
    element: <Login />,
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <Layout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <Inicio /> },
      {
        path: 'comercial',
        element: <ProtectedRoute perfis={comercial.perfis} />,
        children: [
          { index: true, element: <Navigate to="clientes" replace /> },
          { path: 'clientes', element: <Clientes /> },
          { path: 'clientes/:id', element: <ClienteDetalhe /> },
          { path: 'prospeccao', element: <Prospeccao /> },
          { path: 'levantamentos', element: <Levantamentos /> },
          { path: 'levantamentos/:id', element: <LevantamentoDetalhe /> },
          { path: 'relatorios', element: <Relatorios /> },
        ],
      },
      {
        path: 'suporte',
        element: <ProtectedRoute perfis={suporte.perfis} />,
        children: [
          { index: true, element: <Navigate to="monitoramento" replace /> },
          { path: 'monitoramento', element: <SuporteMonitoramento /> },
          { path: 'containers', element: <SuporteContainers /> },
          // Uma página por cliente, aberta das duas listas
          { path: 'clientes/:id', element: <SuporteCliente /> },
          { path: 'clientes', element: <Navigate to="/suporte/monitoramento" replace /> },
        ],
      },
      {
        // Módulo Monitoramento antigo: virou Suporte → Monitoramento
        path: 'monitoramento',
        element: <ProtectedRoute perfis={suporte.perfis} />,
        children: [
          { index: true, element: <Redirecionar para="/suporte/monitoramento" /> },
          { path: 'clientes/:id', element: <RedirecionarComId para="/suporte/clientes" /> },
        ],
      },
      {
        path: 'projetos',
        element: <ProtectedRoute perfis={projetos.perfis} />,
        children: [
          { index: true, element: <Navigate to="planejamentos" replace /> },
          { path: 'planejamentos', element: <Planejamentos /> },
          { path: 'planejamentos/:id', element: <PlanejamentoDetalhe /> },
          {
            // Cadastros: o COMERCIAL só lê planejamentos (o backend responde 403)
            element: <ProtectedRoute perfis={perfisEditores} />,
            children: [
              { path: 'templates', element: <Templates /> },
              { path: 'templates/:id', element: <TemplateEditor /> },
              { path: 'categorias', element: <Categorias /> },
              { path: 'feriados', element: <Feriados /> },
            ],
          },
        ],
      },
      {
        path: 'ti',
        element: <ProtectedRoute perfis={ti.perfis} />,
        children: [
          { index: true, element: <Navigate to="escritorio" replace /> },
          { path: 'escritorio', element: <TiEscritorio /> },
          { path: 'colaboradores', element: <TiColaboradores /> },
          { path: 'equipamentos', element: <TiEquipamentos /> },
          { path: 'patrimonio', element: <TiPatrimonio /> },
          { path: 'softwares', element: <TiSoftwares /> },
          // QR das etiquetas: abre o Patrimônio com o item
          { path: 'item/:tipo/:id', element: <TiItem /> },
        ],
      },

      {
        // Administração: fora dos módulos, só ADMIN e DIRETORIA (o backend também barra)
        path: 'usuarios',
        element: <ProtectedRoute perfis={['ADMIN', 'DIRETORIA']} />,
        children: [{ index: true, element: <Usuarios /> }],
      },

      // Rotas antigas (antes do portal)
      { path: 'clientes', element: <Navigate to="/comercial/clientes" replace /> },
      { path: 'clientes/:id', element: <RedirecionarComId para="/comercial/clientes" /> },
      { path: 'levantamentos', element: <Navigate to="/comercial/levantamentos" replace /> },
      { path: 'levantamentos/:id', element: <RedirecionarComId para="/comercial/levantamentos" /> },
      { path: 'relatorios', element: <Navigate to="/comercial/relatorios" replace /> },
    ],
  },
  {
    path: '*',
    element: <NotFound />,
  },
]);
