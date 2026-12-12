const PARTNER_FLOW_PATHS = new Set([
  '/partners/portal-preview',
  '/partners/dashboard',
  '/partners/login',
  '/partners/register',
  '/partners/recovery',
]);

export function isPartnerFlowPath(pathname: string): boolean {
  return PARTNER_FLOW_PATHS.has(pathname);
}
