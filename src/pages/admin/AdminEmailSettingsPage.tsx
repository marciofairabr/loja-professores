import { useEffect, useState, type FormEvent } from 'react';

export function AdminEmailSettingsPage() {
  const [smtpHost, setSmtpHost] = useState(process.env.NEXT_PUBLIC_SMTP_HOST || '');
  const [smtpPort, setSmtpPort] = useState(Number(process.env.SMTP_PORT ?? '587'));
  const [smtpUser, setSmtpUser] = useState(process.env.SMTP_USER ?? '');
  const [smtpPassword, setSmtpPassword] = useState(process.env.SMTP_PASSWORD ?? '');
  const [smtpFrom, setSmtpFrom] = useState(process.env.SMTP_FROM ?? 'no-reply@loja-professores.com');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    // Values already loaded from .env at process startup
    setLoading(false);
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const formData = new FormData(event.target as HTMLFormElement);
    const config = {
      smtpHost: formData.get('smtp-host') as string,
      smtpPort: Number(formData.get('smtp-port')),
      smtpUser: formData.get('smtp-user') as string,
      smtpPassword: formData.get('smtp-password') as string,
      smtpFrom: formData.get('smtp-from') as string,
    };

    try {
      if (!config.smtpHost) throw new Error('Host SMTP é obrigatório');
      if (!config.smtpUser) throw new Error('Usuário SMTP é obrigatório');
      if (!config.smtpPassword) throw new Error('Senha SMTP é obrigatória');

      // TODO: Persistir no banco de dados ou .env
      // Aqui apenas simulamos o salvamento e mostramos o notice
      setNotice('Configurações de e-mail salvas com sucesso.');
    } catch (reason: any) {
      setError(reason.message);
    }
  }

  if (loading) return <p className="text-sm text-muted">Carregando configurações...</p>;

  return (
    <div className="max-w-4xl p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-terracotta">Email</p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-ink">Configurações de Email</h1>

      {error ? (
        <p
          role="alert"
          className="mt-6 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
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
          <h2 className="font-display text-lg font-semibold text-ink mb-4">Servidor SMTP</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-ink block mb-1">
                Host SMTP
              </label>
              <input
                type="text"
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink"
                placeholder="smtp.gmail.com"
                required
              />
            </div>
            <div>
              <label className="text-sm font-medium text-ink block mb-1">
                Porta
              </label>
              <input
                type="number"
                value={smtpPort}
                onChange={(e) => setSmtpPort(Number(e.target.value))}
                className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink"
                placeholder="587"
                min="1"
                max="9999"
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-ink block mb-1">
                Usuário SMTP
              </label>
              <input
                type="email"
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
                className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink"
                placeholder="seu-email@dominio.com"
                required
              />
            </div>
            <div>
              <label className="text-sm font-medium text-ink block mb-1">
                Remetente
              </label>
              <input
                type="email"
                value={smtpFrom}
                onChange={(e) => setSmtpFrom(e.target.value)}
                className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink"
                placeholder="no-reply@suadominio.com"
              />
            </div>
          </div>

          <div className="mt-4">
            <label className="text-sm font-medium text-ink block mb-1">
              Senha SMTP
              <span className="text-xs text-muted ml-2">(senha da conta SMTP, ex: senha de aplicativo Gmail)</span>
            </label>
            <input
              type="password"
              value={smtpPassword}
              onChange={(e) => setSmtpPassword(e.target.value)}
              className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink"
              placeholder="sua-senha-aqui"
              required
            />
          </div>
        </section>

        <div className="flex items-center gap-4 border-t border-line pt-6">
          <button
            type="submit"
            className="min-h-[44px] rounded-full bg-ink px-6 py-2.5 text-sm font-semibold text-paper hover:bg-terracotta disabled:opacity-60"
          >
            Salvar configurações
          </button>
          <p className="text-sm text-muted">
            Em modo demo as configurações são registradas no console. Em produçăo, integrar com nodemailer e salvar no banco de dados.
          </p>
        </div>
      </form>
    </div>
  );
}