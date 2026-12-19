export function shouldNoindexPublicPath(
  pathname: string,
  isCmsPreview = false,
  isVercelPreview = typeof process !== 'undefined' && process.env.VERCEL_ENV === 'preview',
): boolean {
  const normalizedPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  return isVercelPreview
    || isCmsPreview
    || normalizedPath.startsWith('/admin')
    || normalizedPath === '/thank-you'
    || normalizedPath === '/privacy-policy'
    || normalizedPath === '/terms-and-conditions'
    || (normalizedPath.startsWith('/partners/') && normalizedPath !== '/partners/localdrop');
}
