# Reformulação visual “Lousa moderna” — desenho

Data: 2026-12-12
Status: aguardando aprovação
Skill: `frontend-design` (dois passes: plano → revisão anti-template → construção)

## Diagnóstico do visual atual

O tema atual (`paper #faf7f2` + serifada Fraunces + terracota `#b4532a` + rótulos em caixa alta em toda seção) cai exatamente no cluster genérico nº 1 que a skill lista como padrão de IA. A reformulação troca esse eixo por uma identidade tirada do salão de aula brasileiro: **lousa verde + giz**, com o corpo claro para leitura.

## Conceito

**Lousa na abertura, caderno no corpo.** Header e hero em verde-lousa com tipografia de giz; o resto do site em branco com tinta verde-azulada; cor por matéria (abas de fichário) como sistema de informação nos cards/filtros; um toque de “mão de professora” (anotação manuscrita pontual) como o elemento memorável — o resto disciplinado.

```
┌──────────────────────────────────────────────────────────────┐
│ HEADER (lousa)  Aula Pronta        Catálogo  Membros  Carrinho│
├──────────────────────────────────────────────────────────────┤
│ HERO (lousa)                                                   │
│  Sua próxima aula já está pronta.      ✎ feito à mão,        │
│  Planos de aula, slides e bancos de…     pronto p/ aula      │
│  [●Matemática][●Português][●Ciências]…  (anotação caveat)   │
│  9 materiais · acesso imediato · BNCC                         │
├──────────────────────────────────────────────────────────────┤
│ Filtros (branco)                                               │
│ [card+faixa da matéria][card+faixa][card+faixa] …             │
│ FOOTER (lousa)                                                 │
└──────────────────────────────────────────────────────────────┘
```

## Tokens (passo 1 do plano)

- **Lousa:** `--color-board: #1E4634` (verde-lousa), `--color-board-deep: #173A2B`
- **Giz:** `#F7F3E8` (texto sobre lousa), `--color-chalk: #F2C94C` (amarelo-giz, acento raro: sublinhado do hero, badge do carrinho, seleção)
- **Corpo:** `--color-paper: #FFFFFF`, `--color-ink: #1C2B26`, `--color-muted: #5C6B64`, `--color-line: #E3E8E2`
- **Ação:** remapeia `terracotta` → verde-lousa (`#1E4634`/`#173A2B`) para que botões/links atuais virem verdes sem reescrever componentes; `forest` permanece verde de sucesso, ajustado à paleta.
- **Matéria (abas):** mapa único em `src/lib/catalog.ts` — matemática `#1D4ED8`, português `#15803D`, ciências `#0F766E`, história `#B45309`, geografia `#0369A1`, inglês `#7C3AED` — usado como faixa dos cards e ponto/chip dos filtros.

## Tipografia (passo 1)

- **Display:** Archivo Variable (800, tracking fechado) nos títulos — presença de lettering de lousa sem soar clichê manuscrito.
- **Texto:** Inter Variable (mantém).
- **Anotação:** Caveat Variable **somente** em 1–2 detalhes (nota manuscrita no hero), nunca em títulos/botões.
- Pacotes `@fontsource-variable/archivo` e `@fontsource-variable/caveat`; remoção do Fraunces se nenhum uso restar.

## Revisão anti-template (passo 2)

- Nada de fundo escuro total: a lousa ocupa header/hero/footer; o corpo é branco (foge do cluster “fundo preto + acento ácido”).
- Sem rótulos em caixa alta decorativos nas aberturas de seção (substituir por frase normal ou pela anotação manuscrita).
- Sem palavra única destacada em itálico/cor no headline — o gesto é o sublinhado de giz (elemento gráfico), não a palavra pintada.
- Cards deixam de ser idênticos: a cor da matéria é informação estrutural; selos viram adesivos discretos.
- Movimento: nenhum decorativo novo (respeitar `prefers-reduced-motion` já existente).

## Construção por áreas

1. **Tokens/fontes:** `index.css` (tokens acima), imports de fonte em `main.tsx`, mapa de cores em `lib/catalog.ts`.
2. **Header/Footer:** tratamento lousa (fundo `board`, texto giz, navegação em pills claras, contador do carrinho em amarelo-giz).
3. **Catálogo:** hero-lousa com textura sutil de lousa (gradientes CSS), headline Archivo, sublinhado de giz, chips de matéria com ponto colorido, anotação Caveat; filtros no corpo branco; cards com faixa da matéria.
4. **Página do produto:** faixa da matéria no título, painel de compra limpo sobre branco (botões herdam o verde via token).
5. **Varredura da loja:** carrinho, checkout, confirmação e membros — retirar as aberturas em caixa alta decorativas (frase normal), mantendo textos que testes/verificação usam.
6. **Admin:** sem redesign de layout; herda tokens (fundo branco/acentos verdes) — fora de escopo redesenhar painéis.

## Fora de escopo

- Fluxos, textos funcionais, preços, checkout/pagamentos e área de membros (funcionalidade intacta).
- Novas imagens/fotografia de capa (mantém as artes atuais dos produtos).
- Modo escuro completo (a lousa é localizada: header/hero/footer).

## Verificação

- `tsc`, `build` e suíte completa sem regressões (ajustar asserts só se copiarem classes/texto decorativo removido).
- Screenshots desktop + mobile da home e da página de produto antes/depois, conferindo contraste (giz sobre lousa, tinta sobre branco) e foco visível.
