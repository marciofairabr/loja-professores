import { describe, expect, it } from 'vitest';
import { crc32, createZip, uniqueEntryName } from '../src/lib/zip';

const encoder = new TextEncoder();

describe('gerador de ZIP', () => {
  it('calcula o CRC32 conhecido', () => {
    expect(crc32(encoder.encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
  });

  it('monta um ZIP sem compressão com os nomes e tamanhos corretos', async () => {
    const data = encoder.encode('%PDF-1.4 plano');
    const blob = createZip([{ name: 'Plano A.pdf', data }], new Date(2026, 0, 1, 12, 0, 0));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);

    expect(blob.type).toBe('application/zip');
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint16(8, true)).toBe(0);
    expect(view.getUint32(18, true)).toBe(data.length);
    expect(view.getUint32(22, true)).toBe(data.length);
    expect(new TextDecoder().decode(bytes.slice(30, 30 + 11))).toBe('Plano A.pdf');

    const eocd = bytes.length - 22;
    expect(view.getUint32(eocd, true)).toBe(0x06054b50);
    expect(view.getUint16(eocd + 10, true)).toBe(1);
    const centralOffset = view.getUint32(eocd + 16, true);
    expect(view.getUint32(centralOffset, true)).toBe(0x02014b50);
  });

  it('agrupa vários arquivos', async () => {
    const blob = createZip([
      { name: 'a.pdf', data: encoder.encode('a') },
      { name: 'b.pdf', data: encoder.encode('b') },
    ]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const eocd = bytes.length - 22;
    expect(view.getUint16(eocd + 10, true)).toBe(2);
  });

  it('evita nomes duplicados na mesma pasta', () => {
    const used = new Set<string>();
    expect(uniqueEntryName('Plano.pdf', used)).toBe('Plano.pdf');
    expect(uniqueEntryName('Plano.pdf', used)).toBe('Plano (2).pdf');
    expect(uniqueEntryName('Plano.pdf', used)).toBe('Plano (3).pdf');
    expect(uniqueEntryName('sem-extensao', used)).toBe('sem-extensao');
  });
});
