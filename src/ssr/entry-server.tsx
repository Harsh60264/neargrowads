import { PassThrough } from 'node:stream';
import { renderToPipeableStream } from 'react-dom/server';
import App from '../App';
import { registerServerBlogHtmlSanitizer } from '../utils/blogRichText';
import { sanitizeBlogHtmlSsr } from '../utils/blogRichTextSsr';
import type { PublicInitialRenderData } from './publicRenderData';

const RENDER_TIMEOUT_MS = 10_000;

registerServerBlogHtmlSanitizer(sanitizeBlogHtmlSsr);

export function renderPublicApp(data: PublicInitialRenderData): Promise<string> {
  return new Promise((resolve, reject) => {
    const output = new PassThrough();
    const chunks: Buffer[] = [];
    let renderError: unknown;
    let settled = false;
    let renderer: ReturnType<typeof renderToPipeableStream> | undefined;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      renderer?.abort();
      reject(new Error(`Public page SSR exceeded ${RENDER_TIMEOUT_MS}ms.`));
    }, RENDER_TIMEOUT_MS);

    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      reject(error);
    };

    output.on('data', (chunk: Buffer | string) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    output.on('error', fail);
    output.on('end', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (renderError) {
        reject(renderError);
        return;
      }
      resolve(Buffer.concat(chunks).toString('utf8'));
    });

    renderer = renderToPipeableStream(<App initialData={data} />, {
      onAllReady() {
        renderer?.pipe(output);
      },
      onShellError: fail,
      onError(error) {
        renderError ??= error;
      },
    });
  });
}
