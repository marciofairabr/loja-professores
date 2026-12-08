import { Link } from 'react-router-dom';

export interface LegalSection {
  title: string;
  paragraphs: string[];
  items?: string[];
}

interface LegalDocumentProps {
  eyebrow: string;
  title: string;
  intro: string;
  updatedAt: string;
  sections: LegalSection[];
  relatedLink: { to: string; label: string };
  afterSections?: React.ReactNode;
}

export function LegalDocument({
  eyebrow,
  title,
  intro,
  updatedAt,
  sections,
  relatedLink,
  afterSections,
}: LegalDocumentProps) {
  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-terracotta">{eyebrow}</p>
      <h1 className="mt-3 font-display text-4xl font-semibold leading-tight text-ink sm:text-5xl">
        {title}
      </h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{intro}</p>
      <p className="mt-3 text-xs font-medium uppercase tracking-[0.14em] text-muted">
        Última atualização: {updatedAt}
      </p>

      <div className="mt-10 space-y-6">
        {sections.map((section, index) => (
          <section
            key={section.title}
            className="rounded-2xl border border-line bg-white/75 p-6 shadow-xs"
          >
            <h2 className="font-display text-xl font-semibold text-ink">
              {index + 1}. {section.title}
            </h2>
            <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted">
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
            {section.items && section.items.length > 0 ? (
              <ul className="mt-4 space-y-2 text-sm leading-relaxed text-ink">
                {section.items.map((item) => (
                  <li key={item} className="flex gap-3">
                    <span aria-hidden="true" className="font-bold text-terracotta">
                      •
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </div>

      {afterSections ? <div className="mt-6">{afterSections}</div> : null}

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 text-sm">
        <Link to="/" className="font-semibold text-muted hover:text-terracotta">
          ← Voltar ao catálogo
        </Link>
        <Link to={relatedLink.to} className="font-semibold text-terracotta hover:underline">
          {relatedLink.label} →
        </Link>
      </div>
    </main>
  );
}
