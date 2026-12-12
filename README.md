# Aula Pronta — loja de materiais digitais para professores

Loja online de materiais escolares digitais (planos de aula, slides e bancos de questões) para
professores do Ensino Fundamental e Médio. Catálogo com busca e filtros por matéria e ano, carrinho
persistente e checkout sequencial que envia cada item para a plataforma que o vende — **Kiwify** ou
**Hotmart** — sem processar cartão na própria loja.

O pagamento é hospedado: a loja cria um pedido local, redireciona o comprador para o checkout da
plataforma e confirma o status pelos webhooks assinados de cada provedor.

## Requisitos

- Node.js 22 ou superior (usa `node:sqlite` nativo)
- npm 10 ou superior

## Instalação

```bash
cd loja-professores
npm install
cp .env.example .env
```

O `cp` acima funciona em macOS/Linux. No Windows (PowerShell):

```powershell
Copy-Item .env.example .env
```

## Rodando em desenvolvimento

```bash
npm run dev
```

Isso sobe a interface Vite em <https://localhost:5173> e a API Express em
<http://localhost:3001>. O Vite faz proxy de `/api` e `/uploads` para a API.

> O acesso de desenvolvimento é **HTTPS** com certificado autoassinado
> (plugin básico do Vite): no primeiro acesso, o navegador mostra um aviso —
> clique em **Avançado → continuar**. A API interna (3001) segue em HTTP
> apenas local, acessada pelo proxy. Para acesso sem aviso neste PC, é
> possível instalar um CA local confiável (mkcert) como administrador.

Outros comandos:

```bash
npm test          # suíte completa (vitest)
npm run test:watch
npm run build     # checagem de tipos + build de produção
npm start         # sobe apenas a API (modo produção com NODE_ENV=production)
```

## Watchdog (verificação automática a cada 180s)

Com o site no ar, um watchdog pode reiniciá-lo sozinho se ele cair:

```bash
npm run watchdog   # primeiro plano; Ctrl+C para parar
```

A cada 180 segundos ele verifica o site HTTPS (5173), a API (`/api/health`,
3001) e o proxy; com falha confirmada numa segunda checagem (10s depois),
ele encerra os processos do projeto e sobe `npm run dev` de novo via WMI,
registrando tudo em `logs/watchdog.log`. Para rodar em segundo plano no
Windows (sobrevive ao fechamento do terminal), inicie via serviço WMI:

```powershell
$cmd = 'cmd.exe /c cd /d <raiz-do-projeto> && node scripts\watchdog.mjs >> <raiz-do-projeto>\logs\watchdog-console.log 2>&1'
Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd; CurrentDirectory = '<raiz-do-projeto>' }
```

Intervalo configurável com `WATCHDOG_INTERVAL_MS` (padrão `180000`).
Para verificar uma única vez: `$env:WATCHDOG_ONCE='1'; npm run watchdog`.

## Modo demonstração

O padrão é `PAYMENT_MODE=demo`. Nesse modo:

- nenhuma cobrança real acontece;
- o botão de pagamento do checkout chama `POST /api/demo/orders/:orderId/purchases/:purchaseId/pay`;
- a rota monta um evento normalizado, assina e processa pelo mesmo caminho dos webhooks reais;
- o banner terracota no topo da loja avisa que o ambiente é de demonstração.

O teste de fumaça cobre assinatura inválida, duplicata idempotente e a transição parcial → pago.

## Área administrativa

O painel fica em <https://localhost:5173/admin> e usa login próprio, separado da área de membros.
Em modo demo, a senha é `demo-admin`. Em produção, defina `ADMIN_PASSWORD` com 12 caracteres ou
mais; o servidor recusa subir em modo live sem essa senha.

O que o painel permite:

- criar e editar materiais, com rascunho mínimo (nome, matéria e ano);
- enviar capa, imagens da galeria, vários PDFs do material e PDF de amostra;
- montar a prévia do ebook (resumo, galeria e primeiras páginas do PDF);
- publicar, despublicar, arquivar e excluir materiais;
- acompanhar preço, plataforma de pagamento, ID do produto e URL de checkout;
- ver membros e pedidos, liberar acesso manualmente (por e-mail ou membro) e revogar acessos em **Membros**;
- configurar Meta Pixel, Google Ads e Google Analytics 4 em **Rastreamento**.

O cookie de administrador é `ap_admin` (httpOnly) e as mutações exigem o header
`x-admin-request: 1` e uma `Origin` válida. A sessão dura `ADMIN_SESSION_HOURS` horas.

## Catálogo e sementes

O catálogo vive no SQLite (`DATABASE_PATH`). Na primeira execução, o servidor semeia os 9 materiais
de `shared/catalog/products.json`; depois disso, o JSON é apenas semente e não sobrescreve edições
feitas no painel. Para recomeçar do zero, apague o banco.

O cliente carrega o catálogo uma vez por contexto (`CatalogContext`); o carrinho ignora itens que
saíram do catálogo. Materiais digitais sempre entram com quantidade 1 e o pedido aceita no máximo
20 itens.

## Uploads

Os arquivos ficam em `UPLOAD_DIR` (padrão `./server/data/uploads`), organizados em
`capas/`, `galeria/`, `pdfs/`, `amostras/` e `midias/`. Limites: imagens até `MAX_IMAGE_MB` (5 MB),
PDFs até `MAX_PDF_MB` (60 MB) e vídeos/documentos/planilhas até `MAX_MEDIA_MB` (300 MB). O tipo é
validado pelos magic bytes, não pela extensão; SVG é recusado.

Capas e imagens da galeria são servidas publicamente em `/uploads/capas` e `/uploads/galeria`.
PDFs completos, amostras e mídias ficam fora do diretório público: o acesso passa por
`/api/members/download/:id/:indice` ou `/api/members/view/:id/:indice` (com entitlement) ou pela
prévia assinada.

Cada material aceita até 50 arquivos de conteúdo, misturando PDFs, vídeos, documentos e planilhas. O
primeiro arquivo da lista continua acessível pelo endpoint antigo `/api/members/download/:id`, para
não quebrar links já emitidos.

## Downloads e visualização na área de membros

Ao clicar em **Baixar / Acessar**, o comprador vê a lista de arquivos daquele material com nome,
tamanho e tipo. Ele pode:

- **visualizar** PDFs, imagens e vídeos direto no navegador;
- **visualizar** documentos (DOC, DOCX, ODT) e planilhas (XLS, XLSX, ODS, CSV) convertidos em HTML
  pelo servidor;
- escolher uma pasta do computador e salvar todos os arquivos de uma vez (File System Access API,
  disponível em navegadores Chromium);
- baixar um ZIP com todos os arquivos, quando o navegador não oferece seleção de pasta;
- baixar cada arquivo individualmente.

O botão só aparece para materiais com pelo menos um arquivo. As permissões de acesso continuam sendo
validadas no servidor em cada visualização e download.

## Prévia do ebook

A prévia combina resumo, galeria de imagens e as primeiras páginas de um PDF. O recomendado é
enviar um PDF de amostra separado (`amostras/`), com apenas as páginas que podem ser públicas.

Se marcar “Usar o PDF completo na prévia”, o arquivo inteiro ficará acessível a quem abrir a prévia.
Use somente quando o material puder ser público. O link do PDF é assinado e expira em 5 minutos.

## Publicação

Rascunhos exigem apenas nome, matéria e ano. Para publicar, o material também precisa de:

- descrição com pelo menos 40 caracteres e resumo com pelo menos 40 caracteres;
- pelo menos 3 itens inclusos;
- capa enviada;
- preço maior que zero (e preço “de” maior que o atual, se houver);
- plataforma de pagamento, ID do produto e URL de checkout `https`.

Editar um material publicado preserva o status. Para tirá-lo da loja, use **Despublicar**; para
guardar sem apagar, use **Arquivar**. **Excluir** só aparece para arquivados e é recusado se o
material já tiver sido vendido.

## Rastreamento e pixels

O painel em `/admin/rastreamento` guarda os identificadores públicos de:

- **Meta Pixel** (`123456789012345`) — eventos de página, produto, carrinho e compra;
- **Google Ads** (`AW-123456789`) — conversão de compra, com rótulo opcional;
- **Google Analytics 4** (`G-XXXXXXXXXX`) — eventos de navegação e comércio eletrônico.

As tags nunca carregam antes da escolha do visitante. Meta e Google Ads dependem do consentimento de
**Marketing**; o GA4 depende de **Análise**. Se o visitante recusar ou revogar, a loja não envia novos
eventos, mesmo que a configuração esteja ativa no painel.

Eventos enviados: `PageView`, `ViewContent` (página do material), `AddToCart`,
`InitiateCheckout` (checkout aberto) e `Purchase`. A compra é registrada uma vez por pedido no
navegador; o GA4 recebe `purchase` e o Google Ads recebe `conversion` com `transaction_id`. Sem o
rótulo de conversão do Google Ads, a compra não é enviada como conversão.

Os IDs de pixel e de medição são públicos por natureza. Nunca coloque segredos, tokens de API ou
senhas nesses campos. A API pública expõe apenas provedores ativos:
`GET /api/tracking` devolve `{ metaPixelId, googleAds, ga4Id }`, com `null` para o que está desligado.

## Configurando a Kiwify

1. No painel administrativo da loja (`/admin`), ajuste `checkoutUrl` e `plataformaProdutoId` de
   cada material vendido na Kiwify. O preço do catálogo (`precoCentavos`) **precisa espelhar** a
   oferta da plataforma — divergência é erro de configuração.
2. Copie o token de webhook da Kiwify para `KIWIFY_WEBHOOK_SECRET` no `.env`.
3. Cadastre a URL de webhook na Kiwify:

   ```
   https://seu-dominio.com/api/webhooks/kiwify
   ```

   A Kiwify envia `?signature=<hmac-sha1-hex>` calculado sobre o corpo bruto com o segredo. A loja
   valida a assinatura em tempo constante antes de processar.

O checkout da loja acrescenta `?ref=<orderId>.<purchaseId>` à URL de pagamento (configurável por
`CHECKOUT_REF_PARAM`). Na Kiwify, esse valor volta no campo `order_ref`. Se ele se perder, a loja
tenta casar pelo id externo e, por último, por produto + e-mail do comprador nas últimas 72 h.

## Configurando a Hotmart

1. No painel administrativo, ajuste `checkoutUrl` e `plataformaProdutoId` dos materiais vendidos na
   Hotmart.
2. Copie o `hottok` do painel da Hotmart para `HOTMART_HOTTOK`.
3. Cadastre a URL de webhook:

   ```
   https://seu-dominio.com/api/webhooks/hotmart
   ```

   A Hotmart envia o segredo no header `x-hotmart-hottok`. A loja compara em tempo constante.

A referência do pedido vai em `external_reference` (`<orderId>.<purchaseId>`). Eventos sem mudança
de status respondem `200` sem alterar nada; eventos sem compra correspondente ficam em
`unmatched_events` e respondem `202` para reenvio.

## Modo live

Defina `PAYMENT_MODE=live` apenas quando os dois segredos estiverem configurados:

```env
PAYMENT_MODE=live
KIWIFY_WEBHOOK_SECRET=...
HOTMART_HOTTOK=...
```

O servidor **recusa subir** em modo live sem os dois segredos. A rota de pagamento demo deixa de
existir (responde `404`).

Webhooks exigem uma URL pública. Em desenvolvimento, use um túnel (por exemplo
`ngrok http 3001`) e cadastre a URL gerada nas plataformas.

## Variáveis de ambiente

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `PORT` | `3001` | Porta da API |
| `PAYMENT_MODE` | `demo` | `demo` ou `live` |
| `CORS_ORIGIN` | `https://localhost:5173` | Origem liberada para o front |
| `DATABASE_PATH` | `./server/data/loja.db` | Arquivo SQLite |
| `DEMO_SECRET` | `segredo-demo` | Segredo do modo demo |
| `CHECKOUT_REF_PARAM` | `ref` | Parâmetro de referência na URL de checkout |
| `KIWIFY_WEBHOOK_SECRET` | vazio | Segredo HMAC da Kiwify |
| `HOTMART_HOTTOK` | vazio | Token de webhook da Hotmart |
| `ADMIN_PASSWORD` | `demo-admin` em demo | Senha do painel (12+ em produção) |
| `ADMIN_SESSION_HOURS` | `12` | Duração da sessão do painel |
| `UPLOAD_DIR` | `./server/data/uploads` | Pasta dos uploads |
| `MAX_IMAGE_MB` | `5` | Limite de imagem (MB) |
| `MAX_PDF_MB` | `60` | Limite de PDF (MB) |
| `MAX_MEDIA_MB` | `300` | Limite de vídeo/documento/planilha (MB) |
| `PREVIEW_SECRET` | derivado em demo | Segredo dos links de prévia |

## Como o pedido funciona

- Um pedido agrupa de 1 a 20 materiais; cada material vira uma **compra** no provedor dono dele.
- As compras são criadas todas de uma vez, com snapshot de preço e URL de checkout.
- O checkout mostra uma etapa por compra, agrupando a ordem por provedor (Kiwify, depois Hotmart).
- O status do pedido é derivado: `pendente`, `parcial`, `pago`, `recusado`, `reembolsado` ou
  `abandonado` (pendente por mais de 24 h).
- A página `/obrigado` retoma o último pedido salvo no navegador (`loja:ultimo-pedido`) quando a URL
  perde a referência, e consulta o status a cada 5 s enquanto houver etapa pendente.
- O carrinho usa `localStorage` (`loja:carrinho`, versão 1), ignora itens que saíram do catálogo e
  tolera JSON corrompido.

## Estrutura

```
shared/            tipos, catálogo semente e slugs (usados pelo front e pela API)
server/            Express, SQLite, pedidos, uploads, prévia e webhooks
  data/            banco e uploads (ignorados pelo git)
src/               React + Vite + Tailwind
  components/      cabeçalho, rodapé, filtros, cards, capas e prévia
  pages/           catálogo, produto, carrinho, checkout, obrigado
  pages/admin/     login, lista, formulário e abas do painel
  lib/             moeda, catálogo, carrinho, checkout, API
tests/             vitest (unidade, API com supertest e páginas com jsdom)
public/covers/     capas SVG dos materiais
```

## Testes e build

```bash
npm test
npm run build
```

O build falha se houver erro de tipo. Os testes de página rodam em jsdom; os de API usam SQLite em
memória via `supertest`.

## Deploy

1. `npm ci && npm run build`
2. Configure as variáveis de ambiente no host (nunca comite o `.env`), incluindo `ADMIN_PASSWORD`
   forte e `PREVIEW_SECRET` próprio.
3. Rode `NODE_ENV=production npm start` com um volume persistente para `DATABASE_PATH` e
   `UPLOAD_DIR`.
4. Aponte o proxy para a porta da API; em produção o Express também serve o `dist/`.
5. Cadastre as URLs de webhook da Kiwify e da Hotmart no domínio final.
6. Faça backup periódico de `server/data` (banco e uploads).

## Checklist de produção

- `PAYMENT_MODE=live` com `KIWIFY_WEBHOOK_SECRET` e `HOTMART_HOTTOK` configurados;
- `ADMIN_PASSWORD` com 12+ caracteres e diferente da senha de demonstração;
- `PREVIEW_SECRET` aleatório (não reuse o `DEMO_SECRET`);
- URLs públicas de webhook cadastradas nas duas plataformas;
- `DATABASE_PATH` e `UPLOAD_DIR` em volume persistente com backup;
- preços do painel espelhando as ofertas reais das plataformas;
- catálogo público sem caminhos privados (apenas URLs de capa e galeria).

## Aviso sobre preços

O catálogo exibe o preço para o professor, mas quem cobra é a Kiwify ou a Hotmart. Sempre que mudar
uma oferta na plataforma, atualize `precoCentavos` no painel administrativo. Preço divergente não é
corrigido automaticamente: é um erro de configuração.
