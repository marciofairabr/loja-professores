import type { ProductDraft } from '../../../../shared/catalog/schema';
import type { ProductStatus } from '../../../../shared/types';
import type { UploadKind, UploadResult } from '../../../lib/adminApi';

export interface FormIssue {
  path: string;
  message: string;
}

export interface ProductFormApi {
  values: ProductDraft;
  setField<K extends keyof ProductDraft>(key: K, value: ProductDraft[K]): void;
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
