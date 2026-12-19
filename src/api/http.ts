export class ApiError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

/** GET JSON avec délai maximum, pour ne jamais bloquer l'écran. */
export async function getJson<T>(url: string, timeoutMs = 15000, signal?: AbortSignal): Promise<T> {
  const ctrl = new AbortController();
  if (signal?.aborted) throw new ApiError('Requête annulée');
  const cancel = () => ctrl.abort();
  signal?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new ApiError(`HTTP ${res.status} sur ${url}`, res.status);
    return (await res.json()) as T;
  } catch (e) {
    if (signal?.aborted) throw new ApiError('Requête annulée');
    if (e instanceof ApiError) throw e;
    throw new ApiError(ctrl.signal.aborted ? 'Délai dépassé' : 'Réseau indisponible');
  } finally {
    signal?.removeEventListener('abort', cancel);
    clearTimeout(timer);
  }
}

export function qs(params: Record<string, string | number | undefined>): string {
  return Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
}

