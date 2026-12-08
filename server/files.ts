import path from 'node:path';

export class InvalidFilePathError extends Error {
  constructor(value: string) {
    super(`Caminho de arquivo inválido: ${value}`);
    this.name = 'InvalidFilePathError';
  }
}

export function resolveContentRoot(): string {
  return path.join(process.cwd(), 'server', 'content');
}

export interface ResolvePrivatePathOptions {
  uploadDir: string;
  contentDir?: string;
}

export function resolvePrivatePath(
  value: string,
  { uploadDir, contentDir }: ResolvePrivatePathOptions,
): string {
  if (!value || value.includes('\0') || value.includes('\\')) {
    throw new InvalidFilePathError(value);
  }

  let normalized: string;
  try {
    normalized = decodeURIComponent(value);
  } catch {
    throw new InvalidFilePathError(value);
  }

  if (
    !normalized ||
    normalized.includes('\\') ||
    path.isAbsolute(normalized) ||
    normalized.startsWith('/')
  ) {
    throw new InvalidFilePathError(value);
  }

  normalized = path.posix.normalize(normalized);
  const segments = normalized.split('/');
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
    throw new InvalidFilePathError(value);
  }

  const contentBase = path.resolve(contentDir ?? resolveContentRoot());
  const uploadsBase = path.resolve(uploadDir);

  let root: string;
  let relative: string;
  if (normalized.startsWith('uploads/')) {
    root = uploadsBase;
    relative = normalized.slice('uploads/'.length);
  } else if (segments.length === 1) {
    root = contentBase;
    relative = normalized;
  } else {
    throw new InvalidFilePathError(value);
  }

  if (!relative) throw new InvalidFilePathError(value);

  const resolved = path.resolve(root, relative);
  const relation = path.relative(root, resolved);
  if (!relation || relation.startsWith('..') || path.isAbsolute(relation)) {
    throw new InvalidFilePathError(value);
  }

  return resolved;
}
