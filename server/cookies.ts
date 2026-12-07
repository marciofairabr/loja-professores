import type { Response } from 'express';

export interface CookieOptions {
  maxAgeMs?: number;
  httpOnly?: boolean;
  sameSite?: 'lax' | 'strict' | 'none';
  secure?: boolean;
  path?: string;
}

export function parseCookies(header: string | undefined): Record<string, string> {
  if (!header) return {};
  return Object.fromEntries(
    header
      .split(';')
      .map((part) => {
        const idx = part.indexOf('=');
        if (idx < 0) return null;
        return [part.slice(0, idx).trim(), decodeURIComponent(part.slice(idx + 1).trim())];
      })
      .filter((entry): entry is [string, string] => Boolean(entry && entry[0])),
  );
}

export function setCookie(
  res: Response,
  name: string,
  value: string,
  opts: CookieOptions = {},
): void {
  res.cookie(name, value, {
    httpOnly: opts.httpOnly ?? true,
    sameSite: opts.sameSite ?? 'lax',
    secure: opts.secure ?? process.env.NODE_ENV === 'production',
    path: opts.path ?? '/',
    ...(opts.maxAgeMs !== undefined ? { maxAge: opts.maxAgeMs } : {}),
  });
}

export function clearCookie(res: Response, name: string, path = '/'): void {
  res.clearCookie(name, { path });
}
