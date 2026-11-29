export type DeliveryTeamRequestFailure = Error & {
  status: number;
  code?: string;
  retryAfterSeconds?: number;
};

type DeliveryTeamFailureListener = (failure: { status: number; code?: string; retryAfterSeconds?: number }) => void;

const pendingRequests = new Set<AbortController>();
const failureListeners = new Set<DeliveryTeamFailureListener>();

export function subscribeDeliveryTeamRequestFailures(listener: DeliveryTeamFailureListener): () => void {
  failureListeners.add(listener);
  return () => failureListeners.delete(listener);
}

export function cancelDeliveryTeamRequests(except?: AbortController): void {
  for (const controller of pendingRequests) {
    if (controller !== except) controller.abort();
  }
}

export function retryAfterSeconds(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric > 0) return Math.ceil(numeric);
  const retryAt = Date.parse(value);
  return Number.isFinite(retryAt) ? Math.max(1, Math.ceil((retryAt - now) / 1000)) : undefined;
}

function notifyRequestFailure(
  status: number,
  code: string | undefined,
  current: AbortController,
  retryAfter?: number,
): void {
  cancelDeliveryTeamRequests(current);
  for (const listener of failureListeners) listener({ status, code, retryAfterSeconds: retryAfter });
}

export async function requestDeliveryTeamJson<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const callerSignal = init?.signal;
  const abortFromCaller = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) abortFromCaller();
  else callerSignal?.addEventListener('abort', abortFromCaller, { once: true });
  pendingRequests.add(controller);

  try {
    const response = await fetch(path, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...init,
      signal: controller.signal,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    });
    if (!response.ok) {
      let message = `Delivery Team request failed (${response.status}).`;
      let code: string | undefined;
      try {
        const body = await response.json() as { message?: unknown; code?: unknown };
        if (typeof body.message === 'string') message = body.message;
        if (typeof body.code === 'string') code = body.code;
      } catch {
        // Infrastructure errors can return an empty response.
      }
      const error = new Error(message) as DeliveryTeamRequestFailure;
      error.status = response.status;
      error.code = code;
      error.retryAfterSeconds = retryAfterSeconds(response.headers.get('Retry-After'));
      if (response.status === 401 || response.status === 403 || response.status === 429 ||
        code === 'SECURITY_PROTECTION_UNAVAILABLE') {
        notifyRequestFailure(response.status, code, controller, error.retryAfterSeconds);
      }
      throw error;
    }
    return await response.json() as T;
  } finally {
    pendingRequests.delete(controller);
    callerSignal?.removeEventListener('abort', abortFromCaller);
  }
}
