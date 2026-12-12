import type { CSSProperties } from 'react';
import type { SchoolYear, Subject } from '../../shared/types';
import { SUBJECT_COLORS, SUBJECT_LABELS, YEAR_LABELS } from '../lib/catalog';

const TRENDING: { title: string; subject: Subject; year: SchoolYear }[] = [
  { title: 'Funções na prática', subject: 'matematica', year: '8ano' },
  { title: 'Redação nota 1000', subject: 'portugues', year: '9ano' },
  { title: 'Planejamento Semanal', subject: 'portugues', year: 'medio' },
];

/**
 * Hero em estilo portal (reanimate): entrada fade-up escalonada autoral sobre
 * uma base que pinta na hora, com os dois loops ambientes do Yahoo clonados
 * nos tempos declarados (setinha trending 6s e pulso 1,5s).
 * Spec: .reanimate/yahoo-hero/spec.md
 */
export function Hero() {
  return (
    <section id="hero" className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <style>{`
        @keyframes heroRise {
          from { opacity: 0; transform: translateY(var(--rise, 24px)); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes heroImgIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes trendingArrowUp {
          0% { transform: translateY(100%); opacity: 1; animation-timing-function: ease-in-out; }
          1% { transform: translateY(50%); opacity: 1; animation-timing-function: ease-in-out; }
          8.33% { transform: translateY(0); opacity: 1; animation-timing-function: ease-in-out; }
          95% { transform: translateY(0); opacity: 1; animation-timing-function: ease-in-out; }
          100% { transform: translateY(-100%); opacity: 0; }
        }
        @keyframes mymovePing {
          0% { transform: scale(0); opacity: 0.8; animation-timing-function: ease-in-out; }
          50% { transform: scale(0.5); opacity: 0.6; animation-timing-function: ease-in-out; }
          75% { transform: scale(0.75); opacity: 0.4; animation-timing-function: ease-in-out; }
          100% { transform: scale(1); opacity: 0; }
        }
        .hero-rise {
          opacity: 0;
          animation-name: heroRise;
          animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
          animation-fill-mode: both;
        }
        .hero-img-in {
          opacity: 0;
          animation: heroImgIn 300ms cubic-bezier(0.33, 1, 0.68, 1) 550ms forwards;
        }
        .trending-arrow-roll {
          animation: trendingArrowUp 6000ms linear infinite;
          will-change: transform, opacity;
        }
        .hero-pulse-ring {
          animation: mymovePing 1500ms linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .hero-rise, .hero-img-in { opacity: 1 !important; transform: none !important; animation: none !important; }
          .trending-arrow-roll, .hero-pulse-ring { animation: none !important; }
        }
      `}</style>

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <aside
          className="hero-rise relative rounded-3xl bg-board p-5 text-giz"
          style={
            {
              '--rise': '32px',
              animationDelay: '120ms',
              animationDuration: '700ms',
            } as CSSProperties
          }
        >
          <h2 className="font-display text-xl font-bold">Em alta</h2>
          <ul className="mt-4 space-y-4">
            {TRENDING.map((item, index) => (
              <li
                key={item.title}
                className="hero-rise flex items-center gap-3"
                style={
                  {
                    '--rise': '16px',
                    animationDelay: `${240 + index * 90}ms`,
                    animationDuration: '600ms',
                  } as CSSProperties
                }
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-giz/40 text-xs font-bold">
                  {index + 1}
                </span>
                <span
                  aria-hidden="true"
                  className="h-10 w-10 shrink-0 rounded-lg"
                  style={{ backgroundColor: SUBJECT_COLORS[item.subject] }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{item.title}</span>
                  <span className="block text-xs text-giz/70">
                    {SUBJECT_LABELS[item.subject]} · {YEAR_LABELS[item.year]}
                  </span>
                </span>
                {index === TRENDING.length - 1 ? (
                  <span aria-hidden="true" className="inline-flex h-3 w-3 shrink-0 overflow-hidden">
                    <svg
                      className="trending-arrow-roll block h-full w-full text-chalk"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 19V5" />
                      <path d="m5 12 7-7 7 7" />
                    </svg>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
          <span
            aria-hidden="true"
            className="absolute bottom-5 left-5 hidden -rotate-6 font-hand text-2xl text-chalk lg:block"
          >
            feito à mão, pronto pra sua aula
          </span>
        </aside>

        <div
          className="hero-card hero-rise relative overflow-hidden rounded-3xl bg-board-deep"
          style={
            {
              '--rise': '28px',
              animationDelay: '300ms',
              animationDuration: '750ms',
            } as CSSProperties
          }
        >
          <img
            src="/covers/matematica-8ano-funcoes.svg"
            alt=""
            className="hero-img-in absolute inset-0 h-full w-full scale-110 object-cover brightness-50 blur-[1.5px]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/10"
          />
          <span className="absolute right-4 top-4 inline-flex items-center gap-2 rounded-full bg-black/45 px-3 py-1 text-xs font-semibold text-white">
            <span className="relative inline-flex h-2 w-2">
              <span className="hero-pulse-ring absolute inset-0 rounded-full bg-chalk" />
              <span className="relative h-2 w-2 rounded-full bg-chalk" />
            </span>
            1 de 9
          </span>

          <div className="relative flex min-h-[380px] flex-col justify-end p-6 sm:p-8">
            <p
              className="hero-rise flex items-center gap-2 text-sm font-semibold text-giz"
              style={
                {
                  '--rise': '14px',
                  animationDelay: '430ms',
                  animationDuration: '600ms',
                } as CSSProperties
              }
            >
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: SUBJECT_COLORS.matematica }}
              />
              Matemática · 8º ano
            </p>
            <h1
              className="hero-rise mt-3 max-w-2xl font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-white sm:text-5xl"
              style={
                {
                  '--rise': '24px',
                  animationDelay: '480ms',
                  animationDuration: '700ms',
                } as CSSProperties
              }
            >
              Sua próxima aula já está pronta.
            </h1>
            <p
              className="hero-rise mt-4 max-w-xl text-lg leading-relaxed text-giz/85"
              style={
                {
                  '--rise': '20px',
                  animationDelay: '580ms',
                  animationDuration: '700ms',
                } as CSSProperties
              }
            >
              Planos de aula, slides e bancos de questões alinhados à BNCC, organizados por matéria
              e ano. Baixe, adapte e use na sala de aula hoje mesmo.
            </p>
            <div
              className="hero-rise mt-6 flex flex-wrap gap-3"
              style={
                {
                  '--rise': '16px',
                  animationDelay: '680ms',
                  animationDuration: '600ms',
                } as CSSProperties
              }
            >
              <a
                href="/"
                className="rounded-full bg-chalk px-5 py-2.5 text-sm font-bold text-board-deep transition-colors hover:bg-giz"
              >
                Ver materiais
              </a>
              <a
                href="/membros"
                className="rounded-full border border-giz/40 px-5 py-2.5 text-sm font-semibold text-giz transition-colors hover:border-chalk"
              >
                Área de membros
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
