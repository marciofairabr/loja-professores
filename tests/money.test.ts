import { describe, expect, it } from 'vitest';
import { formatBRL } from '../src/lib/money';

describe('formatBRL', () => {
  it('formata centavos em reais', () => {
    expect(formatBRL(3990).replace(/\u00a0/g, ' ')).toBe('R$ 39,90');
    expect(formatBRL(0).replace(/\u00a0/g, ' ')).toBe('R$ 0,00');
  });
});
