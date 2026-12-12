import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  productDraftSchema,
  productPublishedSchema,
  type ProductDraft,
  type ProductRecord,
} from '../../../../shared/catalog/schema';
import { slugify } from '../../../../shared/slug';
import {
  AdminApiError,
  adminCreateProduct,
  adminGetProduct,
  adminPublish,
  adminUpdateProduct,
  adminUpload,
  type AdminProductInput,
  type UploadKind,
  type UploadResult,
} from '../../../lib/adminApi';
import type { FormIssue, FormValues, ProductFormApi } from './types';

const EMPTY_DRAFT: FormValues = {
  id: '',
  slug: '',
  nome: '',
  materia: 'matematica',
  anoEscolar: '6ano',
  descricao: '',
  resumo: '',
  inclui: [],
  bncc: undefined,
  precoCentavos: 0,
  precoDeCentavos: undefined,
  provedor: null,
  plataformaProdutoId: '',
  checkoutUrl: '',
  imagem: '',
  nota: 0,
  avaliacoes: 0,
  selo: undefined,
  tipo: 'material',
  formatoConteudo: undefined,
  paginasPreview: 3,
  previaArquivoCompleto: false,
  imagensPreview: [],
  modoLiberacao: 'apos_7_dias',
  upsellProductId: '',
  downsellProductId: '',
  status: 'rascunho',
  arquivoConteudo: null,
  amostraConteudo: null,
  arquivosConteudo: [],
};

function recordToDraft(record: ProductRecord): FormValues {
  const { criadoEm: _criadoEm, atualizadoEm: _atualizadoEm, ...rest } = record;
  return {
    ...rest,
    arquivoConteudo: rest.arquivoConteudo ?? null,
    amostraConteudo: rest.amostraConteudo ?? null,
    arquivosConteudo: rest.arquivosConteudo ?? [],
  };
}

function issuesToErrors(issues: FormIssue[]): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    if (issue.path && !errors[issue.path]) errors[issue.path] = issue.message;
  }
  return errors;
}

function toIssueList(issues: readonly { path: (string | number)[]; message: string }[]): FormIssue[] {
  return issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
}

function candidateFor(values: FormValues): ProductDraft {
  return {
    ...values,
    id: values.id || 'novo',
    slug: values.slug || slugify(values.nome) || 'novo',
  };
}

function toPayload(values: FormValues): AdminProductInput {
  const {
    id: _id,
    slug,
    status: _status,
    arquivoConteudo,
    amostraConteudo,
    ...rest
  } = values;

  return {
    ...rest,
    ...(slug ? { slug } : {}),
    arquivoConteudo,
    amostraConteudo,
  };
}

export function useProductForm(idParam?: string): ProductFormApi {
  const [values, setValues] = useState<FormValues>({ ...EMPTY_DRAFT });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [issueList, setIssueList] = useState<FormIssue[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [status, setStatus] = useState<ProductDraft['status']>('rascunho');
  const [loading, setLoading] = useState(Boolean(idParam));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [uploading, setUploading] = useState<UploadKind | null>(null);
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (!idParam) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    adminGetProduct(idParam)
      .then((record) => {
        if (!active) return;
        setValues(recordToDraft(record));
        setStatus(record.status);
        setSavedId(record.id);
        setIsDirty(false);
        dirtyRef.current = false;
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setLoadError(
          reason instanceof Error ? reason.message : 'Não foi possível carregar o material.',
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [idParam]);

  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const setField = useCallback(<K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setIsDirty(true);
    dirtyRef.current = true;
    setErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[String(key)];
      return next;
    });
  }, []);

  const handleApiError = useCallback((reason: unknown): void => {
    if (reason instanceof AdminApiError) {
      if (reason.status === 401) {
        setErrorMessage('Sessão expirada. Entre novamente.');
        return;
      }
      if (reason.status === 409) {
        setErrors((current) => ({ ...current, slug: reason.message }));
        setErrorMessage(reason.message);
        return;
      }
      if (reason.issues?.length) {
        setIssueList(reason.issues);
        setErrors(issuesToErrors(reason.issues));
      }
      setErrorMessage(reason.message);
      return;
    }
    setErrorMessage(
      reason instanceof Error ? reason.message : 'Não foi possível salvar o material.',
    );
  }, []);

  const persist = useCallback(async (): Promise<string | null> => {
    setErrorMessage(null);
    setNotice(null);

    const parsed = productDraftSchema.safeParse(candidateFor(values));
    if (!parsed.success) {
      const issues = toIssueList(parsed.error.issues);
      setIssueList(issues);
      setErrors(issuesToErrors(issues));
      setErrorMessage('Revise os campos destacados antes de salvar.');
      return null;
    }

    setIssueList([]);
    setErrors({});
    setSaving(true);
    try {
      const payload = toPayload(values);
      const record = savedId
        ? await adminUpdateProduct(savedId, payload)
        : await adminCreateProduct(payload);
      const nextId = record?.id ?? savedId ?? null;
      if (nextId) setSavedId(nextId);
      if (record?.slug) setValues((current) => ({ ...current, slug: record.slug }));
      setStatus(record?.status ?? status);
      setIsDirty(false);
      dirtyRef.current = false;
      setNotice(savedId ? 'Alterações salvas.' : 'Rascunho salvo.');
      return nextId;
    } catch (reason) {
      handleApiError(reason);
      return null;
    } finally {
      setSaving(false);
    }
  }, [handleApiError, savedId, status, values]);

  const publish = useCallback(async (): Promise<void> => {
    setErrorMessage(null);
    setNotice(null);

    const parsed = productPublishedSchema.safeParse(candidateFor(values));
    if (!parsed.success) {
      const issues = toIssueList(parsed.error.issues);
      setIssueList(issues);
      setErrors(issuesToErrors(issues));
      setErrorMessage('Revise os campos destacados antes de publicar.');
      return;
    }
    setIssueList([]);
    setErrors({});

    let id = savedId;
    if (!id) {
      id = await persist();
      if (!id) return;
    }

    setSaving(true);
    try {
      const record = await adminPublish(id);
      if (record?.id) {
        setValues(recordToDraft(record));
        setStatus(record.status);
        setSavedId(record.id);
      } else {
        setStatus('publicado');
      }
      setIsDirty(false);
      dirtyRef.current = false;
      setNotice('Material publicado.');
    } catch (reason) {
      handleApiError(reason);
    } finally {
      setSaving(false);
    }
  }, [handleApiError, persist, savedId, values]);

  const upload = useCallback(
    async (kind: UploadKind, file: File): Promise<UploadResult> => {
      setUploading(kind);
      setErrorMessage(null);
      try {
        return await adminUpload(kind, file);
      } catch (reason) {
        handleApiError(reason);
        throw reason;
      } finally {
        setUploading(null);
      }
    },
    [handleApiError],
  );

  return useMemo(
    () => ({
      values,
      setField,
      errors,
      issueList,
      errorMessage,
      notice,
      saving,
      savedId,
      status,
      loading,
      loadError,
      isDirty,
      save: async () => {
        await persist();
      },
      publish,
      upload,
      uploading,
    }),
    [
      values,
      setField,
      errors,
      issueList,
      errorMessage,
      notice,
      saving,
      savedId,
      status,
      loading,
      loadError,
      isDirty,
      persist,
      publish,
      upload,
      uploading,
    ],
  );
}

