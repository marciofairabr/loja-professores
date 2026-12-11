import { randomUUID } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readSync, renameSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Express, NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { requireAdmin, requireAdminMutation } from './adminAuth';
import type { AppConfig } from './config';

export const UPLOAD_KINDS = ['capas', 'galeria', 'pdfs', 'amostras', 'midias'] as const;
export type UploadKind = (typeof UPLOAD_KINDS)[number];

const IMAGE_KINDS: ReadonlySet<string> = new Set(['capas', 'galeria']);
const PDF_KINDS: ReadonlySet<string> = new Set(['pdfs', 'amostras']);
const MEDIA_KINDS: ReadonlySet<string> = new Set(['midias']);

const MEDIA_EXT_MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  ogv: 'video/ogg',
  ogg: 'video/ogg',
  avi: 'video/x-msvideo',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  odt: 'application/vnd.oasis.opendocument.text',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  csv: 'text/csv',
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  markdown: 'text/markdown; charset=utf-8',
  log: 'text/plain; charset=utf-8',
};

const VIDEO_EXTS = new Set(['mp4', 'm4v', 'mov', 'webm', 'ogv', 'ogg', 'avi']);
const ZIP_DOC_EXTS = new Set(['docx', 'odt']);
const ZIP_SHEET_EXTS = new Set(['xlsx', 'ods']);
const OLE_EXTS = new Set(['doc', 'xls']);
const TEXT_EXTS = new Set(['csv', 'txt', 'md', 'markdown', 'log']);

export interface UploadResult {
  path: string;
  url: string | null;
  bytes: number;
  mime: string;
  name: string;
}

export class UploadRejectedError extends Error {
  constructor(
    readonly reason: 'tipo' | 'kind',
    message: string,
  ) {
    super(message);
    this.name = 'UploadRejectedError';
  }
}

function safeUnlink(filePath: string): void {
  try {
    if (existsSync(filePath)) unlinkSync(filePath);
  } catch {
    // arquivo temporário já removido ou em uso
  }
}

export function sniffUpload(filePath: string): { mime: string; ext: string } | null {
  const fd = openSync(filePath, 'r');
  const buffer = Buffer.alloc(32);
  let read = 0;
  try {
    read = readSync(fd, buffer, 0, buffer.length, 0);
  } finally {
    closeSync(fd);
  }

  const bytes = buffer.subarray(0, read);
  const ascii = (start: number, end: number) => bytes.toString('latin1', start, end);

  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(1, 4) === 'PNG') {
    return { mime: 'image/png', ext: 'png' };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    return { mime: 'image/webp', ext: 'webp' };
  }
  if (bytes.length >= 12 && ascii(4, 8) === 'ftyp' && (ascii(8, 12) === 'avif' || ascii(8, 12) === 'avis')) {
    return { mime: 'image/avif', ext: 'avif' };
  }
  if (bytes.length >= 5 && ascii(0, 5) === '%PDF-') {
    return { mime: 'application/pdf', ext: 'pdf' };
  }

  return null;
}

function readHead(filePath: string, length = 64): Buffer {
  const fd = openSync(filePath, 'r');
  const buffer = Buffer.alloc(length);
  let read = 0;
  try {
    read = readSync(fd, buffer, 0, buffer.length, 0);
  } finally {
    closeSync(fd);
  }
  return buffer.subarray(0, read);
}

export function sniffMedia(
  filePath: string,
  originalName: string,
): { mime: string; ext: string } | null {
  const ext = (originalName.split('.').pop() ?? '').toLowerCase();
  const mime = MEDIA_EXT_MIME[ext];
  if (!mime) return null;

  const bytes = readHead(filePath, 4096);
  if (bytes.length === 0) return null;
  const ascii = (start: number, end: number) => bytes.toString('latin1', start, end);

  const isZip =
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05) &&
    (bytes[3] === 0x04 || bytes[3] === 0x06);
  const isOle =
    bytes.length >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0 &&
    bytes[4] === 0xa1 &&
    bytes[5] === 0xb1 &&
    bytes[6] === 0x1a &&
    bytes[7] === 0xe1;
  const isFtyp = bytes.length >= 12 && ascii(4, 8) === 'ftyp';
  const isWebm = bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  const isOgg = bytes.length >= 4 && ascii(0, 4) === 'OggS';
  const isAvi = bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'AVI ';
  const hasNull = bytes.includes(0);

  if (VIDEO_EXTS.has(ext)) {
    if (!(isFtyp || isWebm || isOgg || isAvi)) return null;
  } else if (ZIP_DOC_EXTS.has(ext) || ZIP_SHEET_EXTS.has(ext)) {
    if (!isZip) return null;
  } else if (OLE_EXTS.has(ext)) {
    if (!isOle) return null;
  } else if (TEXT_EXTS.has(ext)) {
    if (hasNull) return null;
  } else {
    return null;
  }

  return { mime, ext };
}

export function storeUpload({
  kind,
  tmpPath,
  size,
  originalName,
  config,
}: {
  kind: UploadKind;
  tmpPath: string;
  size: number;
  originalName?: string;
  config: AppConfig;
}): UploadResult {
  const isMediaKind = MEDIA_KINDS.has(kind);
  const sniffed = isMediaKind
    ? sniffMedia(tmpPath, originalName ?? '')
    : sniffUpload(tmpPath);
  if (!sniffed) {
    safeUnlink(tmpPath);
    throw new UploadRejectedError(
      'tipo',
      isMediaKind
        ? 'Envie um vídeo, documento ou planilha válidos.'
        : 'Envie uma imagem ou um PDF válido.',
    );
  }

  const isImage = sniffed.mime.startsWith('image/');
  if (!isMediaKind) {
    const allowed = isImage ? IMAGE_KINDS.has(kind) : PDF_KINDS.has(kind);
    if (!allowed) {
      safeUnlink(tmpPath);
      throw new UploadRejectedError('tipo', 'Formato não permitido para este campo.');
    }
  }

  const fileName = `${randomUUID()}.${sniffed.ext}`;
  const destDir = join(config.uploadDir, kind);
  mkdirSync(destDir, { recursive: true });
  renameSync(tmpPath, join(destDir, fileName));

  return {
    path: `uploads/${kind}/${fileName}`,
    url: isImage ? `/uploads/${kind}/${fileName}` : null,
    bytes: size,
    mime: sniffed.mime,
    name: displayName(originalName, sniffed.ext),
  };
}

export function displayName(value: string | undefined, ext: string): string {
  const base = (value ?? '').split(/[\\/]/).pop() ?? '';
  const cleaned = base
    .replace(/\.[A-Za-z0-9]{1,8}$/, '')
    .replace(/[\u0000-\u001f<>:"|?*]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
    .trim();
  return `${cleaned || 'arquivo'}.${ext}`;
}

function handleUploadError(res: Response, error: unknown): void {
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: 'Arquivo maior que o limite permitido.' });
    return;
  }
  res.status(400).json({ error: 'Não foi possível ler o arquivo enviado.' });
}

export function registerUploadRoutes(
  app: Express,
  { db, config }: { db: DatabaseSync; config: AppConfig },
): void {
  const tmpDir = join(config.uploadDir, 'tmp');
  for (const kind of [...UPLOAD_KINDS, 'tmp']) {
    mkdirSync(join(config.uploadDir, kind), { recursive: true });
  }

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, tmpDir),
    filename: (_req, _file, cb) => cb(null, randomUUID()),
  });
  const imageUpload = multer({
    storage,
    limits: { fileSize: Math.floor(config.maxImageMb * 1024 * 1024) },
  });
  const pdfUpload = multer({
    storage,
    limits: { fileSize: Math.floor(config.maxPdfMb * 1024 * 1024) },
  });
  const mediaUpload = multer({
    storage,
    limits: { fileSize: Math.floor(config.maxMediaMb * 1024 * 1024) },
  });

  app.post(
    '/api/admin/uploads',
    requireAdmin(db),
    requireAdminMutation(config),
    (req: Request, res: Response, next: NextFunction) => {
      const kind = String(req.query.kind ?? '');
      if (!UPLOAD_KINDS.includes(kind as UploadKind)) {
        return res.status(400).json({ error: 'tipo de upload inválido' });
      }

      const upload = IMAGE_KINDS.has(kind)
        ? imageUpload
        : MEDIA_KINDS.has(kind)
          ? mediaUpload
          : pdfUpload;
      upload.single('file')(req, res, (error: unknown) => {
        if (error) return handleUploadError(res, error);

        const file = (req as Request & { file?: Express.Multer.File }).file;
        if (!file) return res.status(400).json({ error: 'arquivo ausente' });

        try {
          const result = storeUpload({
            kind: kind as UploadKind,
            tmpPath: file.path,
            size: file.size,
            originalName: file.originalname,
            config,
          });
          return res.status(201).json(result);
        } catch (storeError) {
          safeUnlink(file.path);
          if (storeError instanceof UploadRejectedError) {
            return res.status(415).json({ error: storeError.message });
          }
          return next(storeError);
        }
      });
    },
  );
}
