import { useEffect } from 'react';

const DEFAULT_TITLE = 'Aula Pronta — materiais digitais para professores';

export function useDocumentTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} — Aula Pronta` : DEFAULT_TITLE;
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [title]);
}
