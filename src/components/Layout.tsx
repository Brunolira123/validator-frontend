import { useEffect, useState } from 'react';
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Marca } from './Marca';
import { Toaster } from './Toaster';
import { ChevronDown, ChevronRight, House, LogOut, Menu, UsersRound, X } from 'lucide-react';
import { useAuthStore, useIsAdmin } from '../stores/authStore';
import { modulosDoPerfil, submenuDoPerfil } from '../modulos';

function iniciais(nome?: string) {
  if (!nome) return '?';
  const partes = nome.trim().split(/\s+/);
  return (partes[0][0] + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
}

export function Layout() {
  const usuario = useAuthStore((s) => s.usuario);
  const isAdmin = useIsAdmin();
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuAberto, setMenuAberto] = useState(false);

  // Início + módulos do perfil. `end` no Início: senão ele acenderia em qualquer rota.
  // Os módulos acendem em tudo abaixo da rota base (ex.: /comercial/clientes/12).
  const navItems = [
    { to: '/', label: 'Início', icon: House, end: true, submenu: [] },
    ...modulosDoPerfil(usuario?.perfil).map((m) => ({
      to: m.rota,
      label: m.label,
      icon: m.icone,
      end: false,
      submenu: submenuDoPerfil(m, usuario?.perfil),
    })),
    ...(isAdmin ? [{ to: '/usuarios', label: 'Usuários', icon: UsersRound, end: false, submenu: [] }] : []),
  ];

  useEffect(() => {
    if (!menuAberto) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuAberto(false);
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [menuAberto]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen md:flex">
      {/* Topbar (mobile), abaixo do notch do iPhone */}
      <header className="md:hidden sticky top-0 z-30 bg-neutral-900 text-white shadow-sm pt-safe">
        <div className="flex items-center gap-1 h-14 px-1.5">
          <button
            type="button"
            onClick={() => setMenuAberto(true)}
            aria-label="Abrir menu"
            aria-expanded={menuAberto}
            aria-controls="menu-lateral"
            className="h-11 w-11 flex items-center justify-center rounded-lg hover:bg-white/10"
          >
            <Menu size={22} />
          </button>
          <Marca compacto />
        </div>
      </header>

      {menuAberto && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/50 animate-fade-in"
          onClick={() => setMenuAberto(false)}
        />
      )}

      {/* Sidebar: gaveta no mobile, fixa a partir de md. Só a lista rola; marca e usuário ficam presos */}
      <aside
        id="menu-lateral"
        className={`fixed inset-y-0 left-0 z-50 w-64 max-w-[80vw] bg-neutral-900 text-white flex flex-col pt-safe pb-safe transition-transform duration-200 ease-out md:sticky md:top-0 md:h-dvh md:translate-x-0 md:transition-none ${
          menuAberto ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="shrink-0 px-5 py-3.5 flex items-center justify-between">
          <Marca />
          <button
            type="button"
            onClick={() => setMenuAberto(false)}
            aria-label="Fechar menu"
            className="md:hidden h-11 w-11 -mr-2 flex items-center justify-center rounded-lg text-white/70 hover:bg-white/10"
          >
            <X size={20} />
          </button>
        </div>

        <nav aria-label="Menu principal" className="rolagem-escura flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-2 space-y-0.5">
          {navItems.map(({ to, label, icon: Icon, end, submenu }) => {
            const temSubmenu = submenu.length > 0;
            // Só o submenu do módulo ativo fica aberto; os outros, recolhidos com a seta
            const aberto = temSubmenu && (pathname === to || pathname.startsWith(`${to}/`));
            const Seta = aberto ? ChevronDown : ChevronRight;
            return (
              <div key={to}>
                <NavLink
                  to={to}
                  end={end}
                  onClick={() => setMenuAberto(false)}
                  className={({ isActive }) =>
                    `relative flex items-center gap-3 px-3 min-h-11 md:min-h-9 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-white/[0.08] text-white before:absolute before:left-0 before:top-2 before:bottom-2 before:w-1 before:rounded-full before:bg-vr-500'
                        : 'text-white/60 hover:bg-white/5 hover:text-white'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon size={18} className={`shrink-0 ${isActive ? 'text-vr-400' : ''}`} />
                      <span className="flex-1 truncate">{label}</span>
                      {temSubmenu && <Seta size={16} aria-hidden="true" className="shrink-0 text-white/40" />}
                    </>
                  )}
                </NavLink>
                {aberto && (
                  <div className="mt-0.5 mb-1 ml-4 pl-3 border-l border-white/10 space-y-0.5">
                    {submenu.map((sub) => (
                      <NavLink
                        key={sub.rota}
                        to={sub.rota}
                        onClick={() => setMenuAberto(false)}
                        className={({ isActive }) =>
                          `flex items-center px-3 min-h-11 md:min-h-8 rounded-lg text-sm transition-colors ${
                            isActive ? 'bg-white/[0.08] text-white font-medium' : 'text-white/55 hover:bg-white/5 hover:text-white'
                          }`
                        }
                      >
                        {sub.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 px-3 py-2.5 border-t border-white/10 flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="h-8 w-8 shrink-0 flex items-center justify-center rounded-full bg-vr-500/15 text-vr-400 text-xs font-bold ml-1"
          >
            {iniciais(usuario?.nome)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-white truncate">{usuario?.nome}</p>
            <p className="text-xs text-white/50 capitalize">{usuario?.perfil.toLowerCase()}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="shrink-0 flex items-center gap-1.5 px-2.5 min-h-11 md:min-h-9 rounded-lg text-sm text-white/60 hover:bg-white/5 hover:text-white transition-colors"
          >
            <LogOut size={16} aria-hidden="true" />
            Sair
          </button>
        </div>
      </aside>

      {/* Main: sem scroll horizontal; quem é largo (tabela, mapa) rola dentro do próprio card */}
      <main className="flex-1 min-w-0 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 lg:p-8">
        <Outlet />
      </main>
      <Toaster />
    </div>
  );
}
