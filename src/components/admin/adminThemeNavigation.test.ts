import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const styles = readFileSync(new URL('./adminThemeTokens.css', import.meta.url), 'utf8');
const adminPage = readFileSync(new URL('./AdminPage.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');

test('admin theme tokens map low-contrast utility colors and controls in dark mode', () => {
  assert.match(styles, /--admin-light-text:\s*#18251E/);
  assert.match(styles, /--admin-light-text:\s*#EEF5EF/);
  assert.ok(styles.includes("html[data-theme='dark'] .admin-portal [class~='bg-[#F8FAF6]']"));
  assert.ok(styles.includes("html[data-theme='dark'] .admin-portal [class~='text-[#183322]']"));
  assert.match(styles, /:is\(input, select, textarea, button, a\):focus-visible/);
  assert.match(styles, /--admin-light-focus/);
});

test('section loading stays inside the shared CMS shell and uses a theme-aware skeleton', () => {
  assert.match(adminPage, /<Suspense fallback=\{<div className="admin-section-loading"/);
  assert.match(adminPage, /data-admin-theme=\{theme\} data-admin-ready="true"/);
  assert.match(styles, /\.admin-section-loading[\s\S]*?background-color:\s*var\(--admin-light-panel\)/);
  assert.match(styles, /\.admin-loading-placeholder[\s\S]*?background-color:\s*var\(--admin-light-sage\)/);
  assert.match(app, /shouldRunPageTransition\(currentPath, nextPath\)/);
  assert.doesNotMatch(app, /Loading admin workspace/);
});
