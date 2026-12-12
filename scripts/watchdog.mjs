/**
 * Watchdog do site (Aula Pronta).
 *
 * A cada WATCHDOG_INTERVAL_MS (padrão: 180000 = 180s) verifica:
 *   1. https://127.0.0.1:5173/           (site Vite servindo)
 *   2. http://127.0.0.1:3001/api/health  (API respondeu ok)
 *   3. https://127.0.0.1:5173/api/health (proxy do Vite alcançando a API)
 *
 * Se qualquer verificação falhar, aguarda 10s e confirma; persistindo a
 * falha, encerra as árvores de processos do projeto (concurrently/vite/tsx)
 * e sobe `npm run dev` de novo (desacoplado), esperando recuperar.
 *
 * Variáveis de ambiente:
 *   WATCHDOG_INTERVAL_MS  intervalo entre verificações (padrão 180000)
 *   WATCHDOG_ONCE=1       roda uma verificação (com reinício se preciso) e sai
 *
 * Logs: logs/watchdog.log (rotação simples em 2 MB).
 * Uso: npm run watchdog            (primeiro plano; Ctrl+C para parar)
 */
import { appendFileSync, existsSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import https from 'node:https';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LOG_DIR = join(ROOT, 'logs');
const LOG_FILE = join(LOG_DIR, 'watchdog.log');
const DEV_OUT_LOG = join(ROOT, 'dev-out.log');
const INTERVAL_MS = Number(process.env.WATCHDOG_INTERVAL_MS ?? 180000) || 180000;
const ONCE = process.env.WATCHDOG_ONCE === '1';
const SITE_URL = 'https://127.0.0.1:5173/';
const API_HEALTH_URL = 'http://127.0.0.1:3001/api/health';
const PROXY_HEALTH_URL = 'https://127.0.0.1:5173/api/health';

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}`;
  console.log(line);
  try {
    mkdirSync(LOG_DIR, { recursive: true });
    if (existsSync(LOG_FILE) && statSync(LOG_FILE).size > 2 * 1024 * 1024) {
      renameSync(LOG_FILE, `${LOG_FILE}.old`);
    }
    appendFileSync(LOG_FILE, `${line}\n`, 'utf8');
  } catch {
    // log é best-effort: nunca derruba o watchdog
  }
}

function get(url, { insecure = false } = {}) {
  return new Promise((resolve) => {
    const lib = url.startsWith('https:') ? https : http;
    const req = lib.get(
      url,
      { rejectUnauthorized: !insecure, timeout: 5000 },
      (res) => {
        let body = '';
        res.on('data', (chunk) => {
          body += chunk;
          if (body.length > 8192) req.destroy();
        });
        res.on('end', () => resolve({ ok: res.statusCode >= 200 && res.statusCode < 400, status: res.statusCode, body }));
      },
    );
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, status: 0, body: 'timeout' });
    });
    req.on('error', (err) => resolve({ ok: false, status: 0, body: err.message }));
  });
}

async function checkAll() {
  const [site, api, proxy] = await Promise.all([
    get(SITE_URL, { insecure: true }),
    get(API_HEALTH_URL),
    get(PROXY_HEALTH_URL, { insecure: true }),
  ]);
  const apiOk = api.ok && api.body.includes('"ok":true');
  return {
    ok: site.ok && apiOk && proxy.ok,
    detail: `site=${site.status} api=${api.status}(${apiOk ? 'ok' : 'invalida'}) proxy=${proxy.status}`,
  };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function runPowerShell(script) {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { timeout: 30000 },
      (err, stdout, stderr) => {
        if (err) log(`powershell falhou: ${stderr || err.message}`);
        resolve(stdout ?? '');
      },
    );
  });
}

async function killDevTrees() {
  const script = [
    "$concs = Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -match 'concurrently' }",
    'foreach ($c in $concs) { taskkill /PID $c.ParentProcessId /T /F | Out-Null }',
    "$left = Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -match 'vite.js|tsx.*watch server/index' -and $_.CommandLine -match 'loja-professores' }",
    'foreach ($l in $left) { taskkill /PID $l.ProcessId /T /F | Out-Null }',
    "'morto'",
  ].join('; ');
  await runPowerShell(script);
  await sleep(2000);
}

async function restartDev() {
  log('reiniciando o site (npm run dev) via WMI...');
  await killDevTrees();
  // Via WMI (serviço do Windows): o processo novo nasce fora do job desta
  // sessão/processo e sobrevive mesmo se este watchdog for encerrado.
  const ps = `$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = 'cmd.exe /c cd /d "${ROOT}" && npm run dev >> "${DEV_OUT_LOG}" 2>&1'; CurrentDirectory = '${ROOT}' }; $r.ProcessId`;
  const out = await runPowerShell(ps);
  const pid = out.trim().split(/\s+/).pop();
  log(`processo do site iniciado via WMI (pid ${pid})`);
  for (let i = 0; i < 22; i++) {
    await sleep(2000);
    const status = await checkAll();
    if (status.ok) {
      log(`site recuperado: ${status.detail}`);
      return true;
    }
  }
  log('site ainda nao respondeu apos a reinicializacao; nova tentativa no proximo ciclo');
  return false;
}

let ticking = false;
async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const first = await checkAll();
    if (first.ok) {
      log(`ok: ${first.detail}`);
      return;
    }
    log(`falha detectada (${first.detail}); confirmando em 10s...`);
    await sleep(10000);
    const second = await checkAll();
    if (second.ok) {
      log(`recuperou sozinho: ${second.detail}`);
      return;
    }
    log(`falha confirmada (${second.detail}); reiniciando...`);
    await restartDev();
  } catch (err) {
    log(`erro inesperado na verificacao: ${err?.message ?? err}`);
  } finally {
    ticking = false;
  }
}

log(`watchdog iniciado (intervalo=${INTERVAL_MS}ms${ONCE ? ', one-shot' : ''})`);
await tick();
if (ONCE) {
  log('one-shot concluido; encerrando');
  process.exit(0);
}
setInterval(() => {
  void tick();
}, INTERVAL_MS);
