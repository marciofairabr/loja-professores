import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { adminLogout, adminMe } from '../../lib/adminApi';

type GuardState = 'checking' | 'ok' | 'anon';

export function AdminLayout() {
  const navigate = useNavigate();
  const [state, setState] = useState<GuardState>('checking');

  useEffect(() => {
    let active = true;
    adminMe()
      .then(() => {
        if (active) setState('ok');
      })
      .catch(() => {
        if (active) setState('anon');
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    try {
      await adminLogout();
    } catch {
      // sessão já pode ter expirado; segue para o login
    }
    navigate('/admin/login', { replace: true });
  }

  if (state === 'checking') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper px-4">
        <p className="text-sm text-muted">Verificando sessão…</p>
      </main>
    );
  }

  if (state === 'anon') return <Navigate to="/admin/login" replace />;

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <header className="border-b border-line bg-white/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link to="/admin" className="font-display text-lg font-semibold text-ink">
              Painel da loja
            </Link>
            <nav aria-label="Administração" className="flex items-center gap-5">
              <NavLink
                to="/admin"
                end
                className={({ isActive }) =>
                  isActive
                    ? 'text-sm font-semibold text-terracotta'
                    : 'text-sm font-semibold text-muted hover:text-terracotta'
                }
              >
                Produtos
              </NavLink>
              <NavLink
                to="/admin/rastreamento"
                className={({ isActive }) =>
                  isActive
                    ? 'text-sm font-semibold text-terracotta'
                    : 'text-sm font-semibold text-muted hover:text-terracotta'
                }
              >
                Rastreamento
              </NavLink>
              <NavLink
                to="/admin/membros"
                className={({ isActive }) =>
                  isActive
                    ? 'text-sm font-semibold text-terracotta'
                    : 'text-sm font-semibold text-muted hover:text-terracotta'
                }
              >
                Membros
              </NavLink>
              <NavLink
                to="/admin/email"
                className={({ isActive }) =>
                  isActive
                    ? 'text-sm font-semibold text-terracotta'
                    : 'text-sm font-semibold text-muted hover:text-terracotta'
                }
              >
                Email
              </NavLink>
              <NavLink
                to="/admin/provedores"
                className={({ isActive }) =>
                  isActive
                    ? 'text-sm font-semibold text-terracotta'
                    : 'text-sm font-semibold text-muted hover:text-terracotta'
                }
              >
                Provedores de pagamento
              </NavLink>
            </nav>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/" className="text-sm text-muted hover:text-terracotta">
              Ver loja
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-full border border-line px-4 py-2 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}

