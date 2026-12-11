import { readFileSync } from 'node:fs';
import path from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import * as mammoth from 'mammoth';
import sanitizeHtml from 'sanitize-html';
import WordExtractor from 'word-extractor';
import * as XLSX from 'xlsx';

export type ViewKind =
  | 'video'
  | 'pdf'
  | 'image'
  | 'document'
  | 'spreadsheet'
  | 'text'
  | 'unsupported';

const VIDEO_MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  ogv: 'video/ogg',
  ogg: 'video/ogg',
  avi: 'video/x-msvideo',
};

const DOC_MIME: Record<string, string> = {
  docx: 'application/msword',
  doc: 'application/msword',
  odt: 'application/vnd.oasis.opendocument.text',
};

const SHEET_MIME: Record<string, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  csv: 'text/csv',
};

const TEXT_MIME: Record<string, string> = {
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  markdown: 'text/markdown; charset=utf-8',
  log: 'text/plain; charset=utf-8',
};

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif']);
const DOC_EXTS = new Set(['docx', 'doc', 'odt']);
const SPREADSHEET_EXTS = new Set(['xlsx', 'xls', 'ods', 'csv']);
const TEXT_EXTS = new Set(['txt', 'md', 'markdown', 'log']);

const MAX_SHEET_ROWS = 5000;
const MAX_SHEET_COLS = 40;

export const MEDIA_EXTENSIONS = new Set([
  ...Object.keys(VIDEO_MIME),
  ...Object.keys(DOC_MIME),
  ...Object.keys(SHEET_MIME),
  ...Object.keys(TEXT_MIME),
]);

export function extensionOf(value: string): string {
  const base = value.split(/[\\/]/).pop() ?? value;
  const dot = base.lastIndexOf('.');
  if (dot < 0) return '';
  return base.slice(dot + 1).toLowerCase();
}

export function isMediaExtension(ext: string): boolean {
  return MEDIA_EXTENSIONS.has(ext.toLowerCase());
}

export function viewKindFor(nameOrPath: string): ViewKind {
  const ext = extensionOf(nameOrPath);
  if (VIDEO_MIME[ext]) return 'video';
  if (ext === 'pdf') return 'pdf';
  if (IMAGE_EXTS.has(ext)) return 'image';
  if (DOC_EXTS.has(ext)) return 'document';
  if (SPREADSHEET_EXTS.has(ext)) return 'spreadsheet';
  if (TEXT_EXTS.has(ext)) return 'text';
  return 'unsupported';
}

export function mimeForView(nameOrPath: string): string {
  const ext = extensionOf(nameOrPath);
  if (IMAGE_EXTS.has(ext)) {
    return ext === 'jpg' || ext === 'jpeg'
      ? 'image/jpeg'
      : ext === 'png'
        ? 'image/png'
        : ext === 'webp'
          ? 'image/webp'
          : ext === 'gif'
            ? 'image/gif'
            : 'image/avif';
  }
  if (ext === 'pdf') return 'application/pdf';
  return (
    VIDEO_MIME[ext] ??
    DOC_MIME[ext] ??
    SHEET_MIME[ext] ??
    TEXT_MIME[ext] ??
    'application/octet-stream'
  );
}

/** True when the browser can display the raw file with a native viewer/player. */
export function isStreamable(kind: ViewKind): boolean {
  return kind === 'video' || kind === 'pdf' || kind === 'image';
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      ...sanitizeHtml.defaults.allowedTags,
      'img',
      'h1',
      'h2',
      'h3',
      'table',
      'thead',
      'tbody',
      'tfoot',
      'tr',
      'th',
      'td',
      'colgroup',
      'col',
      'sup',
      'sub',
      'u',
      's',
      'mark',
      'del',
      'ins',
      'figure',
      'figcaption',
    ],
    allowedAttributes: {
      ...sanitizeHtml.defaults.allowedAttributes,
      img: ['src', 'alt', 'width', 'height'],
      td: ['colspan', 'rowspan'],
      th: ['colspan', 'rowspan'],
      table: ['border'],
      '*': ['class'],
    },
    allowedSchemes: ['data', 'https', 'http'],
  });
}

function textToHtml(text: string): string {
  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br/>')}</p>`)
    .join('');
  return normalizeHtml(paragraphs || '<p></p>');
}

function odtBodyToHtml(xml: string): string {
  let body = xml;
  const bodyStart = body.indexOf('<office:body');
  if (bodyStart >= 0) body = body.slice(bodyStart);

  body = body
    .replace(/<text:h[^>]*>/g, '<h2>')
    .replace(/<\/text:h>/g, '</h2>')
    .replace(/<text:p[^>]*>/g, '<p>')
    .replace(/<\/text:p>/g, '</p>')
    .replace(/<text:span[^>]*>/g, '<span>')
    .replace(/<\/text:span>/g, '</span>')
    .replace(/<text:tab\s*\/>/g, '\t')
    .replace(/<text:line-break\s*\/>/g, '<br/>')
    .replace(/<text:s\s*\/>/g, ' ')
    .replace(/<table:table-row[^>]*>/g, '<tr>')
    .replace(/<\/table:table-row>/g, '</tr>')
    .replace(/<table:table-header-cell[^>]*>/g, '<th>')
    .replace(/<\/table:table-header-cell>/g, '</th>')
    .replace(/<table:table-cell[^>]*>/g, '<td>')
    .replace(/<\/table:table-cell>/g, '</td>')
    .replace(/<table:table[^>]*>/g, '<table>')
    .replace(/<\/table:table>/g, '</table>')
    // Remove leftover OpenDocument/XML tags while keeping their text content.
    .replace(
      /<\/?(?:text|office|table|draw|style|number|fo|dc|meta|config|svg|math|loext|anim|presentation|chart|form|script|dr3d):[^>]*>/g,
      '',
    )
    .replace(/<\?xml[^>]*\?>/g, '');

  return normalizeHtml(body);
}

function spreadsheetToHtml(buffer: Buffer): string {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const parts: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      blankrows: false,
      defval: '',
    });
    const limited = rows.slice(0, MAX_SHEET_ROWS).map((row) => {
      const cells = Array.isArray(row) ? row.slice(0, MAX_SHEET_COLS) : [row];
      return cells
        .map((cell) => `<td>${escapeHtml(String(cell ?? ''))}</td>`)
        .join('');
    });
    parts.push(
      `<h2>${escapeHtml(sheetName)}</h2><table><tbody>${
        limited.map((row) => `<tr>${row}</tr>`).join('') ||
        '<tr><td>Planilha vazia</td></tr>'
      }</tbody></table>`,
    );
  }
  return normalizeHtml(`<div class="planilha">${parts.join('')}</div>`);
}

export interface RenderedDocument {
  kind: ViewKind;
  mime: string;
  html?: string;
}

export async function renderDocument(
  absolutePath: string,
  displayName: string,
): Promise<RenderedDocument> {
  const kind = viewKindFor(displayName);
  const mime = mimeForView(displayName);

  if (kind === 'document') {
    const ext = extensionOf(displayName);
    if (ext === 'docx') {
      const result = await mammoth.convertToHtml({ path: absolutePath });
      return { kind, mime: 'text/html; charset=utf-8', html: normalizeHtml(result.value) };
    }
    if (ext === 'odt') {
      const zip = unzipSync(new Uint8Array(readFileSync(absolutePath)));
      const entry = zip['content.xml'];
      if (!entry) throw new Error('conteúdo do ODT não encontrado');
      return { kind, mime: 'text/html; charset=utf-8', html: odtBodyToHtml(strFromU8(entry)) };
    }
    const extractor = new WordExtractor();
    const extracted = await extractor.extract(absolutePath);
    return { kind, mime: 'text/html; charset=utf-8', html: textToHtml(extracted.getBody()) };
  }

  if (kind === 'spreadsheet') {
    return {
      kind,
      mime: 'text/html; charset=utf-8',
      html: spreadsheetToHtml(readFileSync(absolutePath)),
    };
  }

  if (kind === 'text') {
    return {
      kind,
      mime: 'text/html; charset=utf-8',
      html: textToHtml(readFileSync(absolutePath, 'utf8')),
    };
  }

  return { kind, mime };
}

export function documentPage(title: string, html: string): string {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0; background: #f7f4ee; color: #26211c; font-family: Inter, system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 960px; margin: 0 auto; padding: 32px 20px 64px; background: #fff; min-height: 100vh; box-sizing: border-box; }
  h1, h2, h3 { font-family: Fraunces, Georgia, serif; line-height: 1.25; }
  h2 { margin-top: 2em; }
  p, li, td, th { font-size: 15px; line-height: 1.7; }
  table { border-collapse: collapse; width: 100%; margin: 16px 0; font-size: 13px; }
  th, td { border: 1px solid #ddd6c8; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #f3ede2; }
  img { max-width: 100%; height: auto; }
  pre { white-space: pre-wrap; word-break: break-word; background: #f7f4ee; padding: 16px; border-radius: 12px; }
  .planilha h2 { margin-top: 2em; }
</style>
</head>
<body><main>${html}</main></body>
</html>`;
}

export function fileNameFromPath(value: string): string {
  return path.posix.basename(value);
}
