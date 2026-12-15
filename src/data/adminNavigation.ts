export function shouldRunPageTransition(currentPath: string, nextPath: string): boolean {
  const isAdminPath = (path: string) => path === '/admin' || path.startsWith('/admin/');
  return !isAdminPath(currentPath) && !isAdminPath(nextPath);
}
