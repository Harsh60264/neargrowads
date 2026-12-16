export interface ClientWorkspaceOrderSyncDependencies {
  databaseRequest(pathname: string, init?: RequestInit): Promise<Response>;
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
