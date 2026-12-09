import { randomUUID } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readSync, renameSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Express, NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { requireAdmin, requireAdminMutation } from './adminAuth';
import type { AppConfig } from './config';

export const UPLOAD_KINDS = ['capas', 'galeria', 'pdfs', 'amostras'] as const;
export type UploadKind = (typeof UPLOAD_KINDS)[number];

const IMAGE_KINDS: ReadonlySet<string> = new Set(['capas', 'galeria']);
const PDF_KINDS: ReadonlySet<string> = new Set(['pdfs', 'amostras']);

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
  const sniffed = sniffUpload(tmpPath);
  if (!sniffed) {
    safeUnlink(tmpPath);
    throw new UploadRejectedError('tipo', 'Envie uma imagem ou um PDF válido.');
  }

  const isImage = sniffed.mime.startsWith('image/');
  const allowed = isImage ? IMAGE_KINDS.has(kind) : PDF_KINDS.has(kind);
  if (!allowed) {
    safeUnlink(tmpPath);
    throw new UploadRejectedError('tipo', 'Formato não permitido para este campo.');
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

  app.post(
    '/api/admin/uploads',
    requireAdmin(db),
    requireAdminMutation(config),
    (req: Request, res: Response, next: NextFunction) => {
      const kind = String(req.query.kind ?? '');
      if (!UPLOAD_KINDS.includes(kind as UploadKind)) {
        return res.status(400).json({ error: 'tipo de upload inválido' });
      }

      const upload = IMAGE_KINDS.has(kind) ? imageUpload : pdfUpload;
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
