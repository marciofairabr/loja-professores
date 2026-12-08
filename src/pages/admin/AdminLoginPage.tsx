import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminLogin, adminMe } from '../../lib/adminApi';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    let active = true;
    adminMe()
      .then(() => {
        if (active) navigate('/admin', { replace: true });
      })
      .catch(() => {
        // sem sessão: permanece no formulário
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adminLogin(password);
      navigate('/admin', { replace: true });
    } catch {
      setError('Senha incorreta. Tente novamente.');
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-white/80 p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-terracotta">Painel</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-ink">Entrar no painel</h1>
        <p className="mt-2 text-sm text-muted">
          Acesso restrito para administrar o catálogo de materiais.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-password" className="text-sm font-semibold text-ink">
              Senha
            </label>
            <input
              ref={inputRef}
              id="admin-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1.5 w-full rounded-xl border border-line bg-white px-4 py-3 text-ink focus:border-terracotta focus:outline-none"
              required
            />
          </div>

          {error ? (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-ink px-6 py-3 text-sm font-semibold text-paper transition-colors hover:bg-terracotta disabled:opacity-60"
          >
            {busy ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      </div>
    </main>
  );
}
