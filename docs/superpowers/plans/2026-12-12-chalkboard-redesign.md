# Chalkboard Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reformular a identidade visual para "Lousa moderna": header/hero/footer em verde-lousa com giz, corpo branco, cor por matéria, Archivo nos títulos e Caveat pontual — sem mudar fluxos ou textos funcionais.

**Architecture:** Tokens do tema (`src/index.css`) remapeiam o site inteiro (componentes já usam classes de token); tratamentos pontuais em Header/Footer/DemoBanner, hero do catálogo, cards e páginas da loja. Fontes via `@fontsource-variable` (padrão atual do projeto).

**Tech Stack:** React + Vite + Tailwind CSS v4 (`@theme`), TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-12-chalkboard-redesign-design.md`

## Global Constraints

- Copy funcional, preços, fluxos e estrutura de páginas **inalterados**; só apresentação (tokens, classes, elementos decorativos).
- Contraste: texto giz sobre lousa e tinta sobre branco legíveis; amarelo-giz **nunca** como texto pequeno sobre branco (só sobre lousa ou como fundo com texto escuro).
- Sem novos rótulos em caixa alta decorativos; os existentes nas aberturas de seção da loja viram texto em sentence case (classe), mantendo o texto-fonte.
- Admin: nenhuma mudança de layout — só herda os tokens.
- Execução aprovada: **subagente por tarefa** com revisão do controlador (incl. screenshots) entre tarefas.

## Review Focus

1. Remapeamento de token quebra contraste/legibilidade em algum lugar (terracotta→verde como texto sobre branco; giz sobre lousa; badges) → conferir nas telas do screenshot final (Task 5).
2. Fonte nova falha ao carregar → stacks de fallback nos tokens (`Archivo Variable`, sans-serif genérica; `Caveat Variable`, cursiva genérica) e build verde prova o import.
3. Testes que buscam texto/classe decorativa antiga (eyebrows em caixa alta via CSS não afetam texto; remover o **elemento** pode afetar) → rodar testes das áreas tocadas e ajustar só asserts decorativos, reportando.
4. Hero/mobile: anotação manuscrita e chips de matéria não podem estourar a largura em 390px nem sobrepor o título (Task 5 screenshot mobile).
5. Páginas admin herdando fundo branco (`paper`): painéis `bg-white/70` sobre branco precisam continuar delimitados pela borda `line` — conferir numa tela admin no screenshot final.

---

### Task 1: Tokens, fontes e cores por matéria

**Files:**
- Modify: `package.json`/`package-lock.json` (deps `@fontsource-variable/archivo`, `@fontsource-variable/caveat` — mesma seção onde estão fraunces/inter)
- Modify: `src/main.tsx` (imports de fonte)
- Modify: `src/index.css` (`@theme`)
- Modify: `src/lib/catalog.ts` (adicionar `SUBJECT_COLORS`)

**Interfaces:**
- Tokens resultantes: `--color-paper:#FFFFFF`, `--color-ink:#1C2B26`, `--color-muted:#5C6B64`, `--color-line:#E3E8E2`, `--color-terracotta:#1E4634`, `--color-terracotta-dark:#173A2B`, `--color-forest:#2F6B4F`, `--color-board:#1E4634`, `--color-board-deep:#173A2B`, `--color-chalk:#F2C94C`, `--color-giz:#F7F3E8`; `--font-display:"Archivo Variable", ui-sans-serif, system-ui, sans-serif`; `--font-hand:"Caveat Variable", cursive`; `--font-sans` Inter inalterado.
- `SUBJECT_COLORS: Record<Subject, string>` = `{ matematica:'#1D4ED8', portugues:'#15803D', ciencias:'#0F766E', historia:'#B45309', geografia:'#0369A1', ingles:'#7C3AED' }` (tipo `Subject` do schema compartilhado, como já exportado/usado no arquivo).

- [ ] **Step 1:** Instalar os dois pacotes de fonte; trocar o import do Fraunces por Archivo+Caveat em `main.tsx` (conferir antes se `Fraunces` é citado em outro arquivo — grep `font-display` usa o token, não a família direto).
- [ ] **Step 2:** Aplicar os tokens acima em `index.css` (manter `::selection` e `:focus-visible` legíveis: seleção fundo chalk com texto ink; foco outline verde-lousa).
- [ ] **Step 3:** Adicionar `SUBJECT_COLORS` em `src/lib/catalog.ts` junto aos labels existentes.
- [ ] **Step 4: Verify** `npx tsc --noEmit` + `npm run build` limpos.
- [ ] **Step 5: Commit** — `feat: chalkboard theme tokens and fonts`

### Task 2: Header, Footer e faixa demo em lousa

**Files:**
- Modify: `src/components/Header.tsx`
- Modify: `src/components/Footer.tsx` (ler estrutura atual antes)
- Modify: `src/components/DemoBanner.tsx`

**Interfaces:**
- Consome tokens da Task 1 (`bg-board`, `text-giz`, `border-chalk`, `bg-chalk text-board-deep`, `font-hand` não usado aqui).
- Header: `bg-board text-giz border-b border-board-deep`; logo `font-display text-giz`; sufixo "para professores" em sentence case `text-giz/70` (sem uppercase); nav ativa `bg-white/15 text-white`, inativa `text-giz/75 hover:text-white`; link carrinho `border-giz/30 text-giz hover:border-chalk`, ativa `border-chalk text-chalk`; badge do contador `bg-chalk text-board-deep`.
- Footer: `bg-board text-giz/80`; títulos `text-giz`; links `hover:text-chalk`; divisórias `border-giz/15`.
- DemoBanner: `bg-chalk text-board-deep` (faixa amarela legível separada do header verde); manter texto/condicional atuais.

- [ ] **Step 1:** Implementar conforme acima, preservando textos, `aria-label`s, contagem do carrinho e estrutura de links.
- [ ] **Step 2: Verify** `npx tsc --noEmit`; rodar testes que renderizam o app (`tests/catalog-page.test.tsx` ou os que falharem por classe/texto — ajustar **só** asserts decorativos e reportar).
- [ ] **Step 3: Commit** — `feat: chalkboard header, footer and demo banner`

### Task 3: Hero do catálogo e cards

**Files:**
- Modify: `src/pages/CatalogPage.tsx` (ler o arquivo inteiro antes: hero, filtros, grid, estados)
- Modify: `src/components/ProductCard.tsx`

**Interfaces:**
- Consome: tokens (Task 1), `SUBJECT_COLORS` + labels de `src/lib/catalog.ts`.
- Hero: seção `rounded-3xl bg-board relative overflow-hidden` com textura via `style` (gradientes `repeating-linear-gradient` de grade sutis + vinheta radial escuros/claro sobre o verde); headline existente em `font-display font-extrabold tracking-tight text-giz` com marca-texto giz via `bg-[linear-gradient(transparent_64%,rgba(242,201,76,0.55)_64%)]` no **trecho inteiro** (não numa palavra); subtítulo `text-giz/80`; **remover** o eyebrow em caixa alta do hero; anotação `font-hand text-chalk text-2xl -rotate-6` posicionada no canto (oculta em telas pequenas `hidden sm:block`), texto: "feito à mão, pronto pra sua aula".
- Filtros de matéria (no hero, se já existirem ali — senão mantê-los onde estão): pills `border border-giz/30 text-giz` com ponto colorido (`style={{backgroundColor: SUBJECT_COLORS[m]}}`), ativa `bg-giz text-board font-semibold` (ponto mantém a cor); demais filtros (busca/ano/ordenação) permanecem funcionais com os mesmos labels/ids.
- Card: faixa superior `h-1.5` na cor da matéria (div no topo com `style` da cor, card `overflow-hidden`); selo existente como adesivo (`-rotate-3 bg-chalk text-board-deep font-bold`); preço em destaque como está.
- Sem mudar copy funcional, ordenação, busca, contadores ("9 materiais encontrados") nem navegação.

- [ ] **Step 1:** Implementar hero/cards conforme acima.
- [ ] **Step 2: Verify** `npx tsc --noEmit`; testes de catálogo/produto verdes (ajustar só asserts do eyebrow decorativo removido, se existirem, e reportar).
- [ ] **Step 3: Commit** — `feat: chalkboard catalog hero and subject-colored cards`

### Task 4: Varredura das páginas da loja

**Files:**
- Modify: `src/pages/ProductPage.tsx`, `src/pages/CartPage.tsx`, `src/pages/CheckoutPage.tsx`, `src/pages/ThankYouPage.tsx`, `src/pages/MembersPage.tsx`

**Interfaces:**
- Aberturas de seção que hoje são `<p className="... uppercase tracking-...">` decorativos: viram texto normal (`text-sm font-semibold text-terracotta` sem uppercase/tracking), mantendo o **texto** atual.
- `ProductPage`: chip da matéria com ponto colorido (`SUBJECT_COLORS`) junto ao título/categoria; demais painéis/botões herdam tokens sem trocar classes estruturais.
- Nada de lógica, textos de botões/erros ou preços muda.

- [ ] **Step 1:** Aplicar a varredura (grep por `uppercase` nas páginas da loja para achar todas — ignorar badges de status/carimbo que são informação, como `uppercase` em chips de status de pedido pode ficar; o alvo é só o eyebrow decorativo de seção).
- [ ] **Step 2: Verify** `npx tsc --noEmit`; testes das páginas tocadas verdes (ajustes só decorativos, reportados).
- [ ] **Step 3: Commit** — `feat: remove decorative uppercase eyebrows from storefront pages`

### Task 5: Verificação visual e suíte (controlador)

**Files:** nenhum novo (correções pontuais nas Tasks 1–4 se o screenshot reprovar algum ponto).

- [ ] **Step 1:** `npx tsc --noEmit`, `npm run build`, `npm test` → limpos (baseline 238/238).
- [ ] **Step 2:** Dev server HTTPS já rodando (HMR aplica CSS/componentes; restart só se `main.tsx`/deps exigirem — fontes novas incluem reload). Screenshots headless (`--ignore-certificate-errors`, perfil temporário): home 1280px, home 390px, página de produto 1280px; ler as imagens e conferir: contraste giz/lousa, grade do hero sem poluir, anotação sem sobrepor texto, chips/filtros usáveis, cards com faixa da matéria, header/footer lousa legíveis no mobile.
- [ ] **Step 3:** Uma tela admin (ex.: `/admin/membros` logado) para confirmar que a herança de tokens não quebrou leitura (painéis sobre branco delimitados).
- [ ] **Step 4:** Commit final se houve ajustes (`fix: ...`).

## Self-review

- **Cobertura do spec:** tokens/cores/fonte (T1), lousa em header/footer/faixa (T2), hero+cards (T3), fim das aberturas decorativas (T3/T4), admin só por herança (T1/T2 + conferência na T5), critérios com screenshots (T5). Nenhum item do desenho sem tarefa.
- **Review Focus:** contraste (T5 screenshots), fallback de fonte (T1 stacks), asserts decorativos (T2–T4Now), mobile do hero (T5), admin sobre branco (T5).
- **Consistência:** nomes de token (`board`, `board-deep`, `chalk`, `giz`, `font-hand`) e `SUBJECT_COLORS` idênticos do plano às tarefas; `terracotta` remapeado uma única vez na T1.
- **Proporção:** 5 tarefas para uma reformulação que toca tema global + 3 superfícies; sem transcrição de código além de valores de token.
