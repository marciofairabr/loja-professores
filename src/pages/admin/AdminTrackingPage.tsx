import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { TrackingSettings } from '../../../shared/types';
import {
  AdminApiError,
  adminGetTracking,
  adminUpdateSiteSettings,
  adminUpdateTracking,
  type AdminTrackingInput,
} from '../../lib/adminApi';
import { getSiteSettings } from '../../lib/api';

const inputClass =
  'mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink shadow-sm outline-none transition-colors focus:border-terracotta focus:ring-2 focus:ring-terracotta/30 disabled:cursor-not-allowed disabled:bg-paper/70';

const EMPTY: AdminTrackingInput = {
  metaPixelId: '',
  metaAtivo: false,
  googleAdsId: '',
  googleAdsRotulo: '',
  googleAdsAtivo: false,
  ga4Id: '',
  ga4Ativo: false,
  clarityProjectId: '',
};

function toInput(settings: TrackingSettings): AdminTrackingInput {
  return {
    metaPixelId: settings.metaPixelId,
    metaAtivo: settings.metaAtivo,
    googleAdsId: settings.googleAdsId,
    googleAdsRotulo: settings.googleAdsRotulo,
    googleAdsAtivo: settings.googleAdsAtivo,
    ga4Id: settings.ga4Id,
    ga4Ativo: settings.ga4Ativo,
    clarityProjectId: settings.clarityProjectId,
  };
}

export function AdminTrackingPage() {
  const [values, setValues] = useState<AdminTrackingInput>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [issues, setIssues] = useState<{ path: string; message: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    adminGetTracking()
      .then((settings) => {
        if (active) {
          setValues(toInput(settings));
          setLoading(false);
        }
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setLoadError(reason instanceof Error ? reason.message : 'Erro ao carregar as configurações.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (issues.length > 0) summaryRef.current?.focus();
  }, [issues]);

  function setField<K extends keyof AdminTrackingInput>(key: K, value: AdminTrackingInput[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    setSavedAt(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setIssues([]);
    setError(null);
    setSavedAt(null);
    try {
      const saved = await adminUpdateTracking(values);
      setValues(toInput(saved));
      setSavedAt(saved.atualizadoEm);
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

  if (loading) {
    return <p className="text-sm text-muted">Carregando configurações de rastreamento…</p>;
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border border-line bg-white/70 p-8">
        <p role="alert" className="text-sm text-red-700">
          {loadError}
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-terracotta">Divulgação</p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-ink">Rastreamento e pixels</h1>
      <p className="mt-3 leading-relaxed text-muted">
        Cadastre os identificadores das plataformas. As tags só são carregadas depois que o visitante
        aceita a categoria correspondente no banner de cookies: Meta e Google Ads usam Marketing; o
        Google Analytics usa Análise.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-6" noValidate>
        {issues.length > 0 || error ? (
          <div
            ref={summaryRef}
            role="alert"
            tabIndex={-1}
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 outline-none"
          >
            <p className="font-semibold">{error ?? 'Revise as configurações.'}</p>
            {issues.length > 0 ? (
              <ul className="mt-2 list-inside list-disc space-y-1">
                {issues.map((issue) => (
                  <li key={`${issue.path}-${issue.message}`}>{issue.message}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {savedAt ? (
          <p role="status" className="rounded-xl border border-forest/20 bg-forest/10 p-3 text-sm text-forest">
            Configurações salvas.
          </p>
        ) : null}

        <ProviderCard
          title="Meta Pixel"
          description="Mede visitas, produtos vistos e compras no Facebook e Instagram."
          enabled={values.metaAtivo}
          onEnabledChange={(value) => setField('metaAtivo', value)}
        >
          <Field label="ID do pixel" htmlFor="tracking-meta-id" hint="Apenas números, como 123456789012345.">
            <input
              id="tracking-meta-id"
              type="text"
              inputMode="numeric"
              value={values.metaPixelId}
              onChange={(event) => setField('metaPixelId', event.target.value)}
              className={inputClass}
              placeholder="123456789012345"
            />
          </Field>
        </ProviderCard>

        <ProviderCard
          title="Google Ads"
          description="Envia a conversão de compra para a sua conta de anúncios."
          enabled={values.googleAdsAtivo}
          onEnabledChange={(value) => setField('googleAdsAtivo', value)}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="ID da tag" htmlFor="tracking-ads-id" hint="Formato AW-123456789.">
              <input
                id="tracking-ads-id"
                type="text"
                value={values.googleAdsId}
                onChange={(event) => setField('googleAdsId', event.target.value)}
                className={inputClass}
                placeholder="AW-123456789"
              />
            </Field>
            <Field
              label="Rótulo de conversão"
              htmlFor="tracking-ads-label"
              hint="Opcional. Sem rótulo, a compra não é enviada como conversão."
            >
              <input
                id="tracking-ads-label"
                type="text"
                value={values.googleAdsRotulo}
                onChange={(event) => setField('googleAdsRotulo', event.target.value)}
                className={inputClass}
                placeholder="AbC123xyz"
              />
            </Field>
          </div>
        </ProviderCard>

        <ProviderCard
          title="Google Analytics 4"
          description="Registra visualizações de página, produtos, carrinho e compras de forma agregada."
          enabled={values.ga4Ativo}
          onEnabledChange={(value) => setField('ga4Ativo', value)}
        >
          <Field label="ID de medição" htmlFor="tracking-ga4-id" hint="Formato G-XXXXXXXXXX.">
            <input
              id="tracking-ga4-id"
              type="text"
              value={values.ga4Id}
              onChange={(event) => setField('ga4Id', event.target.value)}
              className={inputClass}
              placeholder="G-XXXXXXXXXX"
            />
          </Field>
        </ProviderCard>

        <ProviderCard
          title="Microsoft Clarity"
          description="Mapas de calor, sessões gravadas e insights de engajamento."
          enabled={values.clarityProjectId !== ''}
          onEnabledChange={(value) => setField('clarityProjectId', value ? String(value) : '')}
        >
          <Field label="Project ID" htmlFor="tracking-clarity-id" hint="ID do projeto no Clarity (ex: abc123def456).">
            <input
              id="tracking-clarity-id"
              type="text"
              value={values.clarityProjectId || ''}
              onChange={(event) => setField('clarityProjectId', event.target.value)}
              className={inputClass}
              placeholder="abc123def456"
            />
          </Field>
        </ProviderCard>

        <div className="flex flex-wrap items-center gap-4 border-t border-line pt-5">
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] rounded-full bg-ink px-6 py-2.5 text-sm font-semibold text-paper transition-colors hover:bg-terracotta disabled:opacity-60"
          >
            {busy ? 'Salvando…' : 'Salvar configurações'}
          </button>
          <p className="text-sm text-muted">As alterações valem para as próximas visitas.</p>
        </div>
      </form>

      <CatalogBehaviorSection />
    </div>
  );
}

function CatalogBehaviorSection() {
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    getSiteSettings()
      .then((settings) => {
        if (active) {
          setEnabled(settings.catalogAddGoesToCheckout);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSave() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const savedSettings = await adminUpdateSiteSettings({
        catalogAddGoesToCheckout: enabled,
      });
      setEnabled(savedSettings.catalogAddGoesToCheckout);
      setSaved(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-line bg-white/70 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">Catálogo e checkout</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Define o que acontece ao adicionar um material no catálogo.
          </p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm font-semibold text-ink">
          <input
            id="site-catalog-direct"
            type="checkbox"
            checked={enabled}
            disabled={loading || busy}
            onChange={(event) => {
              setEnabled(event.target.checked);
              setSaved(false);
            }}
            className="h-5 w-5 rounded border-line text-terracotta focus:ring-terracotta"
          />
          Direto ao checkout
        </label>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted">
        Ligado: adicionar no catálogo já vai ao pagamento. Desligado, volta o fluxo anterior: o
        material é adicionado, aparece “No carrinho” no card e o botão Carrinho leva à revisão com
        o total e as ofertas antes de pagar.
      </p>
      {error ? (
        <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="mt-4 rounded-xl border border-forest/20 bg-forest/10 p-3 text-sm text-forest">
          Comportamento salvo.
        </p>
      ) : null}
      <div className="mt-4">
        <button
          type="button"
          onClick={handleSave}
          disabled={busy || loading}
          className="min-h-[44px] rounded-full bg-ink px-6 py-2.5 text-sm font-semibold text-paper transition-colors hover:bg-terracotta disabled:opacity-60"
        >
          {busy ? 'Salvando…' : 'Salvar comportamento'}
        </button>
      </div>
    </section>
  );
}

function ProviderCard({
  title,
  description,
  enabled,
  onEnabledChange,
  children,
}: {
  title: string;
  description: string;
  enabled: boolean;
  onEnabledChange(value: boolean): void;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white/70 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{description}</p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm font-semibold text-ink">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => onEnabledChange(event.target.checked)}
            className="h-5 w-5 rounded border-line text-terracotta focus:ring-terracotta"
          />
          Ativo
        </label>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="text-sm font-semibold text-ink">
        {label}
      </label>
      {children}
      <p className="mt-1 text-xs leading-relaxed text-muted">{hint}</p>
    </div>
  );
}
