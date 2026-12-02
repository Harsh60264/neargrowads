import { rename } from 'node:fs/promises';
import path from 'node:path';

const distPath = path.resolve(process.cwd(), 'dist');
await rename(
  path.join(distPath, 'index.html'),
  path.join(distPath, 'app-shell.html'),
);
