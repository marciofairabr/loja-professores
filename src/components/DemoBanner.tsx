import { useEffect, useState } from 'react';

export function DemoBanner() {
  const [isDemo, setIsDemo] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { mode?: string } | null) => {
        if (active) setIsDemo(data?.mode === 'demo');
      })
      .catch(() => {
        if (active) setIsDemo(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!isDemo) return null;

  return (
    <div
      role="status"
      className="bg-chalk px-4 py-2 text-center text-sm font-medium text-board-deep"
    >
      Ambiente de demonstração — nenhuma cobrança real é feita.
    </div>
  );
}
