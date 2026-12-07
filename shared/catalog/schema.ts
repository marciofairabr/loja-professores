import { z } from 'zod';
import raw from './products.json' with { type: 'json' };

export const productSchema = z.object({
  id: z.string().min(1),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  nome: z.string().min(1),
  materia: z.enum(['matematica', 'portugues', 'ciencias', 'historia', 'geografia', 'ingles']),
  anoEscolar: z.enum(['6ano', '7ano', '8ano', '9ano', 'medio']),
  descricao: z.string().min(40),
  inclui: z.array(z.string().min(1)).min(3),
  bncc: z.string().optional(),
  precoCentavos: z.number().int().positive(),
  precoDeCentavos: z.number().int().positive().optional(),
  provedor: z.enum(['kiwify', 'hotmart']),
  plataformaProdutoId: z.string().min(1),
  checkoutUrl: z.string().url(),
  imagem: z.string().startsWith('/covers/'),
  nota: z.number().min(0).max(5),
  avaliacoes: z.number().int().nonnegative(),
  selo: z.string().optional(),
});

export type Product = z.infer<typeof productSchema>;

export function parseProducts(input: unknown): Product[] {
  return z.array(productSchema).parse(input);
}

export const PRODUCTS = parseProducts(raw);
