import type { HealthView, OrderView } from '../../shared/types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: { 'content-type': 'application/json' },
    ...init,
  });

  const data = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;

  if (!response.ok) {
    throw new Error(data?.error ?? 'Não foi possível concluir a operação');
  }

  return data as T;
}

export function createOrder(productIds: string[]): Promise<OrderView> {
  return request<OrderView>('/api/orders', {
    method: 'POST',
    body: JSON.stringify({ productIds }),
  });
}

export function getOrder(id: string): Promise<OrderView> {
  return request<OrderView>(`/api/orders/${id}`);
}

export function demoPay(orderId: string, purchaseId: string): Promise<OrderView> {
  return request<OrderView>(`/api/demo/orders/${orderId}/purchases/${purchaseId}/pay`, {
    method: 'POST',
  });
}

export function getHealth(): Promise<HealthView> {
  return request<HealthView>('/api/health');
}
