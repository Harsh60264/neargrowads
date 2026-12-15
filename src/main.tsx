import {createRoot, hydrateRoot} from 'react-dom/client';
import App from './App.tsx';
import type { PublicInitialRenderData } from './ssr/publicRenderData';
import './index.css';
import './components/admin/adminThemeTokens.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('The NearGrow Ads application root element is missing.');

const initialDataElement = document.getElementById('ng-public-render-data');
let initialData: PublicInitialRenderData | undefined;
if (initialDataElement) {
  const parsed: unknown = JSON.parse(initialDataElement.textContent || '');
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
    typeof (parsed as Record<string, unknown>).pathname !== 'string' ||
    !(parsed as Record<string, unknown>).siteContent ||
    typeof (parsed as Record<string, unknown>).siteContent !== 'object') {
    throw new Error('The server-rendered public page data is invalid.');
  }
  initialData = parsed as PublicInitialRenderData;
  hydrateRoot(rootElement, <App initialData={initialData} />);
} else {
  createRoot(rootElement).render(<App />);
}
