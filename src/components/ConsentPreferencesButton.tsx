import { useConsent } from '../context/ConsentContext';

interface ConsentPreferencesButtonProps {
  className?: string;
  label?: string;
}

export function ConsentPreferencesButton({
  className = 'hover:text-terracotta',
  label = 'Preferências de cookies',
}: ConsentPreferencesButtonProps) {
  const { openPreferences } = useConsent();

  return (
    <button type="button" onClick={openPreferences} className={className}>
      {label}
    </button>
  );
}
