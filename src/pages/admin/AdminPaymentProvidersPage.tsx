import { useEffect, useState, type FormEvent } from 'react';
import {
  AdminApiError,
  adminGetPaymentProviders,
  adminUpdatePaymentProviders,
  type AdminPaymentProvider,
} from '../../lib/adminApi';

type ProviderRow = AdminPaymentProvider & { secret: string };

const PROVIDER_HELP: Record<string, { webhook: string; secretLabel: string; secretHint: string }> = {
  kiwify: {
    webhook: '/api/webhooks/kiwify?signature=SEU_SEGREDO',
    secretLabel: 'Segredo do webhook (Kiwify)',
    secretHint: 'Usado para validar a assinatura ?signature= do webhook.',
  },
  hotmart: {
    webhook: '/api/webhooks/hotmart (header X-HOTMART-HOTTOK)',
    secretLabel: 'Hottok (Hotmart)',
    secretHint: 'Usado para validar o header X-HOTMART-HOTTOK.',
  },
  testenovoprovedor: {
    webhook: '/api/webhooks/testenovoprovedor (header X-Provider-Token ou ?token=)',
    secretLabel: 'Token do provedor de teste',
    secretHint: 'Opcional em demo. Em produção, defina um token para validar o webhook.',
  },
};

export function AdminPaymentProvidersPage() {
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [checkoutRefParam, setCheckoutRefParam] = useState('ref');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    adminGetPaymentProviders()
      .then((data) => {
        if (!active) return;
        setCheckoutRefParam(data.checkoutRefParam || 'ref');
        setProviders(data.providers.map((p) => ({ ...p, secret: '' })));
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : 'Erro ao carregar provedores.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function updateProvider(id: string, patch: Partial<ProviderRow>) {
    setProviders((current) => current.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    setNotice(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await adminUpdatePaymentProviders({
        checkoutRefParam,
        providers: providers.map((p) => ({
          id: p.id,
          nome: p.nome,
          ativo: p.ativo,
          ...(p.secret.trim() ? { secret: p.secret.trim() } : {}),
        })),
      });
      setCheckoutRefParam(saved.checkoutRefParam);
      setProviders(saved.providers.map((p) => ({ ...p, secret: '' })));
      setNotice('Configurações de provedores salvas.');
    } catch (reason) {
      if (reason instanceof AdminApiError) setError(reason.message);
      else setError(reason instanceof Error ? reason.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="text-sm text-muted">Carregando provedores...</p>;

  return (
    <div className="max-w-4xl">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-terracotta">Pagamentos</p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-ink">Provedores de pagamento</h1>
      <p className="mt-3 leading-relaxed text-muted">
        Configure os provedores usados no checkout e nos webhooks. Os segredos ficam salvos no banco local
        e, se preenchidos aqui, têm prioridade sobre o <code>.env</code>.
      </p>

      {error ? <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {notice ? <p role="status" className="mt-6 rounded-xl border border-forest/20 bg-forest/10 p-3 text-sm text-forest">{notice}</p> : null}

      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        <section className="rounded-2xl border border-line bg-white/70 p-5">
          <label className="text-sm font-semibold text-ink" htmlFor="checkout-ref">
            Parâmetro de referência no checkout
          </label>
          <input
            id="checkout-ref"
            value={checkoutRefParam}
            onChange={(e) => setCheckoutRefParam(e.target.value)}
            className="mt-2 w-full max-w-xs rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink"
            placeholder="ref"
          />
          <p className="mt-2 text-xs text-muted">
            Usado na URL de checkout como <code>?{checkoutRefParam || 'ref'}=pedido.compra</code> para reconciliar webhooks.
          </p>
        </section>

        {providers.map((provider) => {
          const help = PROVIDER_HELP[provider.id];
          return (
            <section key={provider.id} className="rounded-2xl border border-line bg-white/70 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-semibold text-ink">{provider.nome}</h2>
                  <p className="mt-1 text-xs font-mono text-muted">ID: {provider.id}</p>
                  <p className="mt-2 text-sm text-muted">Webhook: <code>{help.webhook}</code></p>
                </div>
                <label className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={provider.ativo}
                    onChange={(e) => updateProvider(provider.id, { ativo: e.target.checked })}
                    className="h-5 w-5 rounded border-line text-terracotta"
                  />
                  Ativo
                </label>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-semibold text-ink" htmlFor={`nome-${provider.id}`}>Nome exibido</label>
                  <input
                    id={`nome-${provider.id}`}
                    value={provider.nome}
                    onChange={(e) => updateProvider(provider.id, { nome: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="text-sm font-semibold text-ink" htmlFor={`secret-${provider.id}`}>{help.secretLabel}</label>
                  <input
                    id={`secret-${provider.id}`}
                    type="password"
                    value={provider.secret}
                    onChange={(e) => updateProvider(provider.id, { secret: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink"
                    placeholder={provider.hasSecret ? 'Segredo já configurado (deixe em branco para manter)' : 'Digite o segredo/token'}
                  />
                  <p className="mt-1 text-xs text-muted">
                    {help.secretHint} {provider.hasSecret ? 'Um segredo já está salvo.' : 'Nenhum segredo salvo ainda.'}
                  </p>
                </div>
              </div>
            </section>
          );
        })}

        <div className="flex items-center gap-4 border-t border-line pt-5">
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] rounded-full bg-ink px-6 py-2.5 text-sm font-semibold text-paper hover:bg-terracotta disabled:opacity-60"
          >
            {busy ? 'Salvando...' : 'Salvar provedores'}
          </button>
          <p className="text-sm text-muted">Kiwify e Hotmart continuam funcionando; o provedor de teste aceita webhooks locais.</p>
        </div>
      </form>
    </div>
  );
}
