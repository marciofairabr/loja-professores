import { useEffect, useState, type FormEvent } from 'react';
import {
  AdminApiError,
  adminGetEmailSettings,
  adminUpdateEmailSettings,
} from '../../lib/adminApi';

export function AdminEmailSettingsPage() {
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState(587);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [smtpFrom, setSmtpFrom] = useState('no-reply@loja-professores.com');
  const [hasPassword, setHasPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<{ path: string; message: string }[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    adminGetEmailSettings()
      .then((settings) => {
        if (!active) return;
        setSmtpHost(settings.smtpHost);
        setSmtpPort(settings.smtpPort);
        setSmtpUser(settings.smtpUser);
        setSmtpFrom(settings.smtpFrom);
        setHasPassword(settings.hasPassword);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : 'Não foi possível carregar as configurações.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setIssues([]);
    setNotice(null);

    try {
      const saved = await adminUpdateEmailSettings({
        smtpHost,
        smtpPort,
        smtpUser,
        smtpPassword,
        smtpFrom,
      });
      setSmtpHost(saved.smtpHost);
      setSmtpPort(saved.smtpPort);
      setSmtpUser(saved.smtpUser);
      setSmtpFrom(saved.smtpFrom);
      setHasPassword(saved.hasPassword);
      setSmtpPassword('');
      setNotice('Configurações de e-mail salvas com sucesso.');
    } catch (reason) {
      if (reason instanceof AdminApiError) {
        setIssues(reason.issues ?? []);
        setError(reason.message);
      } else {
        setError(reason instanceof Error ? reason.message : 'Não foi possível salvar.');
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="text-sm text-muted">Carregando configurações...</p>;

  return (
    <div className="max-w-4xl p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-terracotta">E-mail</p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-ink">Configurações de e-mail</h1>

      {error ? (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <p className="font-semibold">{error}</p>
          {issues.length > 0 ? (
            <ul className="mt-2 list-inside list-disc space-y-1">
              {issues.map((issue) => (
                <li key={`${issue.path}-${issue.message}`}>{issue.message}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="mt-6 rounded-xl border border-forest/20 bg-forest/10 p-3 text-sm text-forest"
        >
          {notice}
        </p>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-8 space-y-6">
        <section className="rounded-2xl border border-line bg-white/70 p-5">
          <h2 className="mb-4 font-display text-lg font-semibold text-ink">Servidor SMTP</h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="email-smtp-host" className="mb-1 block text-sm font-medium text-ink">
                Host SMTP
              </label>
              <input
                id="email-smtp-host"
                type="text"
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink"
                placeholder="smtp.gmail.com"
              />
            </div>
            <div>
              <label htmlFor="email-smtp-port" className="mb-1 block text-sm font-medium text-ink">
                Porta
              </label>
              <input
                id="email-smtp-port"
                type="number"
                value={smtpPort}
                onChange={(e) => setSmtpPort(Number(e.target.value))}
                className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink"
                placeholder="587"
                min="1"
                max="65535"
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="email-smtp-user" className="mb-1 block text-sm font-medium text-ink">
                Usuário SMTP
              </label>
              <input
                id="email-smtp-user"
                type="email"
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
                className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink"
                placeholder="seu-email@dominio.com"
              />
            </div>
            <div>
              <label htmlFor="email-smtp-from" className="mb-1 block text-sm font-medium text-ink">
                Remetente
              </label>
              <input
                id="email-smtp-from"
                type="email"
                value={smtpFrom}
                onChange={(e) => setSmtpFrom(e.target.value)}
                className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink"
                placeholder="no-reply@seudominio.com"
              />
            </div>
          </div>

          <div className="mt-4">
            <label htmlFor="email-smtp-password" className="mb-1 block text-sm font-medium text-ink">
              Senha SMTP
              <span className="ml-2 text-xs text-muted">
                {hasPassword
                  ? 'Uma senha já está salva. Digite uma nova apenas se quiser trocá-la.'
                  : '(senha da conta SMTP, ex: senha de aplicativo Gmail)'}
              </span>
            </label>
            <input
              id="email-smtp-password"
              type="password"
              value={smtpPassword}
              onChange={(e) => setSmtpPassword(e.target.value)}
              className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink"
              placeholder={hasPassword ? '••••••••' : 'sua-senha-aqui'}
              autoComplete="new-password"
            />
          </div>
        </section>

        <div className="flex items-center gap-4 border-t border-line pt-6">
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] rounded-full bg-ink px-6 py-2.5 text-sm font-semibold text-paper transition-colors hover:bg-terracotta disabled:opacity-60"
          >
            {busy ? 'Salvando…' : 'Salvar configurações'}
          </button>
          <p className="text-sm text-muted">
            As alterações são salvas no servidor e usadas no envio de e-mails.
          </p>
        </div>
      </form>
    </div>
  );
}
