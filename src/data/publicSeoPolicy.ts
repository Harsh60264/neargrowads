export function shouldNoindexPublicPath(pathname: string, isCmsPreview = false): boolean {
  const normalizedPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  return isCmsPreview
    || normalizedPath.startsWith('/admin')
    || normalizedPath === '/thank-you'
    || normalizedPath === '/privacy-policy'
    || normalizedPath === '/terms-and-conditions'
    || (normalizedPath.startsWith('/partners/') && normalizedPath !== '/partners/localdrop');
}
