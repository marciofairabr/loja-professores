import { useEffect, useRef, useState } from 'react';
import type { LibraryProduct, MemberContent, MemberFile } from '../lib/api';
import { memberContent } from '../lib/api';
import { createZip, uniqueEntryName } from '../lib/zip';
import { MemberMediaViewer } from './MemberMediaViewer';

interface WritableLike {
  write(data: Blob): Promise<void>;
  close(): Promise<void>;
}

interface FileHandleLike {
  createWritable(): Promise<WritableLike>;
}

interface DirectoryHandleLike {
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandleLike>;
  requestPermission?(options: { mode: 'readwrite' }): Promise<string>;
}

interface PickerWindow extends Window {
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<DirectoryHandleLike>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: { description?: string; accept: Record<string, string[]> }[];
  }) => Promise<FileHandleLike>;
}

type Saving = 'folder' | 'zip' | 'single' | null;

function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function fetchFile(url: string): Promise<Blob> {
  const response = await fetch(url, { credentials: 'include' });
  if (!response.ok) throw new Error('Não foi possível baixar um dos arquivos.');
  return response.blob();
}

function triggerDownload(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : 'Não foi possível salvar os arquivos.';
}

export function MemberDownloadDialog({
  product,
  onClose,
}: {
  product: LibraryProduct;
  onClose: () => void;
}) {
  const [content, setContent] = useState<MemberContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState<Saving>(null);
  const [viewing, setViewing] = useState<MemberFile | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const supportsFolder =
    typeof window !== 'undefined' &&
    typeof (window as PickerWindow).showDirectoryPicker === 'function';
  const supportsFilePicker =
    typeof window !== 'undefined' &&
    typeof (window as PickerWindow).showSaveFilePicker === 'function';

  useEffect(() => {
    closeRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !viewing) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, viewing]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    memberContent(product.id)
      .then((data) => {
        if (active) setContent(data);
      })
      .catch((cause: unknown) => {
        if (active) setError(errorMessage(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [product.id]);

  async function buildZipBlob(): Promise<Blob> {
    if (!content) throw new Error('Nenhum arquivo disponível.');
    const used = new Set<string>();
    const entries = [];
    for (const file of content.arquivos) {
      const blob = await fetchFile(file.downloadUrl);
      entries.push({
        name: uniqueEntryName(file.nome, used),
        data: new Uint8Array(await blob.arrayBuffer()),
      });
    }
    return createZip(entries);
  }

  async function saveZipDirect(message: string): Promise<void> {
    const zip = await buildZipBlob();
    triggerDownload(zip, `${product.slug}.zip`);
    setStatus(message);
  }

  async function saveToFolder() {
    const picker = (window as PickerWindow).showDirectoryPicker;
    if (!picker || !content) return;

    setError(null);
    setStatus(null);
    setSaving('folder');

    let handle: DirectoryHandleLike;
    try {
      handle = await picker({ mode: 'readwrite' });
    } catch (cause) {
      setSaving(null);
      if (!isAbort(cause)) setError(errorMessage(cause));
      return;
    }

    // Em alguns contextos a pasta é concedida apenas para leitura. Tenta pedir
    // escrita; se o navegador recusar, a escrita abaixo falha e cai no ZIP.
    if (typeof handle.requestPermission === 'function') {
      try {
        const state = await handle.requestPermission({ mode: 'readwrite' });
        if (state !== 'granted') {
          // Sem permissão de escrita: não adianta tentar gravar arquivo a arquivo.
          await saveZipDirect(
            'O navegador não liberou a escrita na pasta. Baixamos um ZIP com todos os arquivos.',
          );
          setSaving(null);
          return;
        }
      } catch {
        // segue para a escrita; se falhar, cai no ZIP abaixo
      }
    }

    try {
      const used = new Set<string>();
      let saved = 0;
      for (const file of content.arquivos) {
        const blob = await fetchFile(file.downloadUrl);
        const fileHandle = await handle.getFileHandle(uniqueEntryName(file.nome, used), {
          create: true,
        });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        saved += 1;
        setStatus(`${saved} de ${content.arquivos.length} arquivo(s) salvos…`);
      }
      setStatus(`Pronto! ${saved} arquivo(s) salvos na pasta escolhida.`);
    } catch {
      // Contexto sem permissão de escrita (app embutido, pasta protegida, etc.):
      // garante o salvamento pelo menos via ZIP.
      try {
        await saveZipDirect(
          'Não foi possível salvar direto na pasta. Baixamos um ZIP com todos os arquivos.',
        );
      } catch (zipCause) {
        setError(errorMessage(zipCause));
      }
    } finally {
      setSaving(null);
    }
  }

  async function downloadZip() {
    if (!content) return;

    setError(null);
    setStatus(null);

    let handle: FileHandleLike | null = null;
    if (supportsFilePicker) {
      try {
        handle = await (window as PickerWindow).showSaveFilePicker!({
          suggestedName: `${product.slug}.zip`,
          types: [{ description: 'Arquivo ZIP', accept: { 'application/zip': ['.zip'] } }],
        });
      } catch (cause) {
        if (isAbort(cause)) return;
        // Seletor indisponível neste contexto: segue com o download direto.
      }
    }

    setSaving('zip');
    try {
      const zip = await buildZipBlob();
      if (handle) {
        const writable = await handle.createWritable();
        await writable.write(zip);
        await writable.close();
        setStatus('Arquivo ZIP salvo.');
      } else {
        triggerDownload(zip, `${product.slug}.zip`);
        setStatus('Download do ZIP iniciado.');
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(null);
    }
  }

  async function downloadSingle(file: MemberFile) {
    setError(null);
    setStatus(null);
    setSaving('single');
    try {
      const blob = await fetchFile(file.downloadUrl);
      triggerDownload(blob, file.nome);
      setStatus('Download iniciado.');
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(null);
    }
  }

  const files = content?.arquivos ?? [];
  const busy = saving !== null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-download-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-line bg-paper shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-terracotta">
              Arquivos liberados
            </p>
            <h2 id="member-download-title" className="mt-1 font-display text-2xl font-semibold text-ink">
              {product.nome}
            </h2>
            <p className="mt-1 text-sm text-muted">
              Escolha uma pasta para salvar ou baixe os arquivos individualmente.
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="rounded-full border border-line px-3 py-1.5 text-sm font-semibold text-muted hover:border-terracotta hover:text-terracotta"
          >
            Fechar
          </button>
        </div>

        <div className="max-h-[50vh] overflow-y-auto px-6 py-4">
          {loading ? <p className="py-6 text-center text-sm text-muted">Carregando arquivos…</p> : null}

          {!loading && content && files.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">
              Nenhum arquivo disponível ainda. Tente novamente mais tarde.
            </p>
          ) : null}

          {files.length > 0 ? (
            <ul className="divide-y divide-line">
              {files.map((file) => (
                <li key={file.downloadUrl} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink" title={file.nome}>
                      {file.nome}
                    </p>
                    <p className="text-xs text-muted">
                      {formatBytes(file.tamanho) || 'Tamanho indisponível'}
                      {file.tipo !== 'unsupported' ? ` · ${file.tipo === 'video' ? 'Vídeo' : file.tipo === 'document' ? 'Documento' : file.tipo === 'spreadsheet' ? 'Planilha' : file.tipo === 'text' ? 'Texto' : file.tipo.toUpperCase()}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {file.tipo !== 'unsupported' ? (
                      <button
                        type="button"
                        onClick={() => setViewing(file)}
                        disabled={busy}
                        className="rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-paper hover:bg-terracotta disabled:opacity-60"
                      >
                        Visualizar
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void downloadSingle(file)}
                      disabled={busy}
                      className="rounded-full border border-line px-4 py-1.5 text-sm font-semibold text-ink hover:border-terracotta hover:text-terracotta disabled:opacity-60"
                    >
                      Baixar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="space-y-3 border-t border-line bg-white/60 px-6 py-4">
          {error ? (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          ) : null}
          {status ? (
            <p role="status" className="rounded-xl bg-forest/10 px-4 py-3 text-sm text-forest">
              {status}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-3">
            {supportsFolder ? (
              <button
                type="button"
                onClick={() => void saveToFolder()}
                disabled={busy || files.length === 0}
                className="inline-flex items-center gap-2 rounded-full bg-terracotta px-5 py-2.5 text-sm font-semibold text-white hover:bg-terracotta-dark disabled:opacity-60"
              >
                {saving === 'folder' ? 'Salvando…' : 'Escolher pasta e salvar'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void downloadZip()}
              disabled={busy || files.length === 0}
              className={`inline-flex items-center rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-60 ${
                supportsFolder
                  ? 'border border-line text-ink hover:border-terracotta hover:text-terracotta'
                  : 'bg-terracotta text-white hover:bg-terracotta-dark'
              }`}
            >
              {saving === 'zip' ? 'Preparando…' : 'Baixar todos (.zip)'}
            </button>
          </div>

          <p className="text-xs leading-relaxed text-muted">
            {supportsFolder
              ? 'O navegador vai pedir permissão para salvar na pasta escolhida. Se a escrita for bloqueada pelo navegador, um ZIP é baixado automaticamente.'
              : 'Seu navegador não oferece seleção de pasta. O ZIP reúne todos os arquivos para você salvar onde quiser.'}
          </p>
        </div>
      </div>
      {viewing ? <MemberMediaViewer file={viewing} onClose={() => setViewing(null)} /> : null}
    </div>
  );
}
