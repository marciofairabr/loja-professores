# HTTPS local para acesso ao site (desenvolvimento) — desenho

Data: 2026-12-12
Status: aguardando aprovação

## Intenção

Acesso ao site (front Vite) por **HTTPS** neste PC e na rede local, sem domínio: `https://localhost:5173` (e pelo IP da rede), com a API interna continuando via proxy do Vite. Escopo aprovado: **local/desenvolvimento** — certificado público válido (Let's Encrypt/domínio) fica para uma etapa futura de publicação.

## Como funciona hoje

- `npm run dev`: Vite HTTP em `0.0.0.0/::` porta 5173 (`vite.config.ts`, `host: '::'`), proxy `/api` e `/uploads` → `http://localhost:3001`.
- API Express em HTTP na 3001 (interna; o navegador só fala com o Vite).
- Cookies de sessão: `httpOnly` sempre; `Secure` só em `NODE_ENV=production`.
- `CORS_ORIGIN` padrão: `http://localhost:5173`; a checagem de origem das mutações do admin aceita esse valor + `http(s)://<host interno do proxy>` — com a origem do navegador em `https://localhost:5173`, o admin daria 403 sem ajuste.

## Desenho

1. **Vite HTTPS com `@vitejs/plugin-basic-ssl`** (devDependency): plugin gera certificado autoassinado em tempo de execução e liga `server.https`. Nenhum binário externo (não há `mkcert`/`openssl` neste ambiente sem elevação).
   - Primeiro acesso por navegador/dispositivo: aviso de certificado → **Avançado → continuar** (persistido por host).
   - **Opcional futuro (fora desta entrega):** mkcert com CA instalado por administrador elimina o aviso **neste PC**; o celular continuaria avisando. Fica documentado como passo manual, sem bloquear esta entrega.
2. **Proxy inalterado**: `/api` e `/uploads` seguem para `http://localhost:3001` por dentro; para o navegador é mesma origem HTTPS.
3. **Origem/CORS do admin**: `config.ts` passa o padrão de `CORS_ORIGIN` para `https://localhost:5173` (e `.env.example` junto); `adminAuth.requireAdminMutation` passa a aceitar também a **variante https** do `corsOrigin` configurado (e vice-versa), para o fluxo HTTP→HTTPS não quebrar o painel.
4. **Cookies**: sem mudança de flags (em dev HTTPS funcionam; `Secure` continua automático em produção).
5. **Documentação**: README com os novos acessos `https://localhost:5173` (+ caminhos `/membros`, `/admin`), o aviso de certificado na primeira vez e a nota de que a API interna (3001) segue HTTP local, só acessível via proxy.
6. **URLs antigas `http://...:5173` deixam de funcionar** (porta passa a ser só TLS) — comunicar no relatório final. Rollback = remover plugin/`https` do Vite e reverter o padrão de `CORS_ORIGIN`.

## Fora de escopo

- HTTPS de produção/publicação (domínio, Caddy/Let's Encrypt, Express com TLS) — etapa futura.
- Instalar CA confiável (mkcert) e qualquer mudança na API além do ajuste de origem acima.

## Arquivos previstos

- `package.json`/`package-lock.json` — devDependency `@vitejs/plugin-basic-ssl`.
- `vite.config.ts` — plugin + `https: true` no server.
- `server/config.ts` — padrão `CORS_ORIGIN` para `https://localhost:5173`.
- `server/adminAuth.ts` — aceitar variante https/http do `corsOrigin`.
- `.env.example`, `README.md` — URLs e nota do certificado.

## Critérios de verificação

- `tsc`/`build`/suíte sem regressões (config do Vite não é exercitada pelos testes unitários; suíte deve continuar verde).
- Servidor dev reiniciado: `curl -k https://127.0.0.1:5173/` e `https://localhost:5173/api/products` → 200; `http://` na 5173 falha (TLS); login admin/membro pela origem https funciona (POST via proxy sem 403 de origem).
