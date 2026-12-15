export interface ClientWorkspaceOrderSyncDependencies {
  databaseRequest(pathname: string, init?: RequestInit): Promise<Response>;
}

export class ClientWorkspaceOrderLinkError extends Error {
  constructor(
    readonly upstreamStatus: number,
    readonly databaseErrorCode?: string,
    readonly databaseErrorMessage?: string,
  ) {
    super('The verified purchase lookup failed.');
    this.name = 'ClientWorkspaceOrderLinkError';
  }
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function responseJson(response: Response): Promise<unknown> {
  try {
    return await response.json() as unknown;
  } catch {
    return undefined;
  }
}

export async function syncVerifiedServiceOrderToClientWorkspace(
  deps: ClientWorkspaceOrderSyncDependencies,
  serviceOrderId: string,
): Promise<string> {
  if (!uuidPattern.test(serviceOrderId)) throw new Error('The verified service order ID is invalid.');
  const response = await deps.databaseRequest('rest/v1/rpc/link_verified_service_order_to_client_workspace', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_service_order_id: serviceOrderId, p_user_id: null }),
  });
  const businessId = await responseJson(response);
  if (!response.ok || typeof businessId !== 'string' || !uuidPattern.test(businessId)) {
    throw new Error('The verified service order could not be linked to Client Workspace.');
  }
  return businessId;
}

export async function linkVerifiedClientOrdersToWorkspace(
  deps: ClientWorkspaceOrderSyncDependencies,
  userId: string,
  email: string,
): Promise<number> {
  if (!uuidPattern.test(userId) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('The confirmed client identity is invalid.');
  }
  const response = await deps.databaseRequest('rest/v1/rpc/link_verified_client_workspace_orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_user_id: userId, p_email: email }),
  });
  const result = await responseJson(response);
  if (!response.ok || typeof result !== 'number' ||
    !Number.isSafeInteger(result) || result < 0) {
    const errorCode = typeof result === 'object' && result !== null &&
      'code' in result && typeof result.code === 'string'
      ? result.code
      : undefined;
    const errorMessage = typeof result === 'object' && result !== null &&
      'message' in result && typeof result.message === 'string'
      ? result.message.slice(0, 240)
      : undefined;
    throw new ClientWorkspaceOrderLinkError(response.status, errorCode, errorMessage);
  }
  return result;
}
