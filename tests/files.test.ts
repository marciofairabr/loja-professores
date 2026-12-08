import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { InvalidFilePathError, resolvePrivatePath } from '../server/files';

describe('resolvePrivatePath', () => {
  it('resolve uploads e legado', () => {
    const opts = { uploadDir: 'C:\\tmp\\uploads', contentDir: 'C:\\tmp\\content' };
    expect(resolvePrivatePath('uploads/pdfs/a.pdf', opts)).toBe(
      path.join('C:\\tmp\\uploads', 'pdfs', 'a.pdf'),
    );
    expect(resolvePrivatePath('ebook.txt', opts)).toBe(path.join('C:\\tmp\\content', 'ebook.txt'));
  });

  it('recusa traversal e absoluto', () => {
    const opts = { uploadDir: '/tmp/uploads', contentDir: '/tmp/content' };
    for (const bad of [
      '../etc/passwd',
      '/etc/passwd',
      'uploads/../../etc/passwd',
      'C:\\Windows\\win.ini',
      'uploads/%2e%2e/etc/passwd',
    ]) {
      expect(() => resolvePrivatePath(bad, opts)).toThrow(InvalidFilePathError);
    }
  });

  it('não confunde diretório irmão com prefixo igual', () => {
    const opts = { uploadDir: '/tmp/uploads', contentDir: '/tmp/content' };
    expect(() => resolvePrivatePath('uploads-evil/a.pdf', opts)).toThrow(InvalidFilePathError);
  });

  it('recusa caminho vazio', () => {
    const opts = { uploadDir: '/tmp/uploads', contentDir: '/tmp/content' };
    expect(() => resolvePrivatePath('', opts)).toThrow(InvalidFilePathError);
  });
});
