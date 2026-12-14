import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useConsent } from '../context/ConsentContext';

export function ConsentBanner() {
  const { decided, preferencesOpen } = useConsent();

  if (preferencesOpen) return <PreferencesDialog />;
  if (decided) return null;
  return <ConsentNotice />;
}

function ConsentNotice() {
  const { acceptAll, rejectOptional, openPreferences } = useConsent();

  return (
    <section
      role="region"
      aria-label="Consentimento de cookies"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-3xl rounded-2xl border border-line bg-paper/98 p-5 shadow-xl backdrop-blur sm:inset-x-6 sm:p-6"
    >
      <p className="font-display text-lg font-semibold text-ink">Sua privacidade, sua escolha</p>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Usamos armazenamento essencial para manter o carrinho e sua sessão. Com sua permissão,
        também podemos usar dados de análise e marketing. Saiba mais na{' '}
        <Link to="/privacidade" className="font-semibold text-terracotta hover:underline">
          política de privacidade
        </Link>
        .
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={acceptAll}
          className="min-h-[44px] rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper hover:bg-terracotta"
        >
          Aceitar todos
        </button>
        <button
          type="button"
          onClick={rejectOptional}
          className="min-h-[44px] rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
        >
          Recusar opcionais
        </button>
        <button
          type="button"
          onClick={openPreferences}
          className="min-h-[44px] rounded-full px-4 py-2.5 text-sm font-semibold text-muted hover:text-terracotta"
        >
          Preferências
        </button>
      </div>
    </section>
  );
}

function PreferencesDialog() {
  const { consent, save, closePreferences, revoke } = useConsent();
  const [analise, setAnalise] = useState(consent?.analise ?? false);
  const [marketing, setMarketing] = useState(consent?.marketing ?? false);
  const [clarity, setClarity] = useState(consent?.clarity ?? false);
  const analyticsRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    analyticsRef.current?.focus();
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
      onKeyDown={(event) => {
        if (event.key === 'Escape') closePreferences();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="consent-title"
        aria-describedby="consent-description"
        className="w-full max-w-lg rounded-2xl border border-line bg-paper p-6 shadow-xl"
      >
        <h2 id="consent-title" className="font-display text-xl font-semibold text-ink">
          Preferências de cookies
        </h2>
        <p id="consent-description" className="mt-2 text-sm leading-relaxed text-muted">
          Escolha o que podemos usar. Os itens essenciais garantem o funcionamento da loja e não
          podem ser desativados.
        </p>

        <div className="mt-5 space-y-4">
          <PreferenceRow
            id="consent-essential"
            title="Essenciais"
            description="Carrinho, último pedido e sessão da Área de Membros."
            checked
            disabled
          />
          <PreferenceRow
            id="consent-analise"
            title="Análise"
            description="Ajuda a entender como a loja é usada para melhorar a experiência."
            checked={analise}
            onChange={setAnalise}
            inputRef={analyticsRef}
          />
          <PreferenceRow
            id="consent-marketing"
            title="Marketing"
            description="Permite medir campanhas e mostrar conteúdo mais relevante."
            checked={marketing}
            onChange={setMarketing}
          />
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          {consent ? (
            <button
              type="button"
              onClick={revoke}
              className="mr-auto min-h-[44px] text-sm font-semibold text-red-600 hover:underline"
            >
              Revogar consentimento
            </button>
          ) : null}
          <button
            type="button"
            onClick={closePreferences}
            className="min-h-[44px] rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => save({ analise, marketing, clarity })}
            className="min-h-[44px] rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper hover:bg-terracotta"
          >
            Salvar preferências
          </button>
        </div>
      </div>
    </div>
  );
}

function PreferenceRow({
  id,
  title,
  description,
  checked,
  disabled,
  onChange,
  inputRef,
}: {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange?: (value: boolean) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-white/70 p-4">
      <div>
        <label htmlFor={id} className="text-sm font-semibold text-ink">
          {title}
        </label>
        <p className="mt-1 text-sm leading-relaxed text-muted">{description}</p>
      </div>
      <input
        ref={inputRef}
        id={id}
        type="checkbox"
        checked={disabled ? true : checked}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.checked)}
        className="mt-1 h-5 w-5 shrink-0 rounded border-line text-terracotta focus:ring-terracotta disabled:opacity-60"
      />
    </div>
  );
}
