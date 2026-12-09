import type { ProductDraft, ProductFile } from '../../../../shared/catalog/schema';
import type { ProductStatus } from '../../../../shared/types';
import type { UploadKind, UploadResult } from '../../../lib/adminApi';

export interface FormIssue {
  path: string;
  message: string;
}

export type FormValues = ProductDraft & {
  arquivoConteudo: string | null;
  amostraConteudo: string | null;
  arquivosConteudo: ProductFile[];
};

export interface ProductFormApi {
  values: FormValues;
  setField<K extends keyof FormValues>(key: K, value: FormValues[K]): void;
  errors: Record<string, string>;
  issueList: FormIssue[];
  errorMessage: string | null;
  notice: string | null;
  saving: boolean;
  savedId: string | null;
  status: ProductStatus;
  loading: boolean;
  loadError: string | null;
  isDirty: boolean;
  save(): Promise<void>;
  publish(): Promise<void>;
  upload(kind: UploadKind, file: File): Promise<UploadResult>;
  uploading: UploadKind | null;
}

export type TabProps = { form: ProductFormApi };
