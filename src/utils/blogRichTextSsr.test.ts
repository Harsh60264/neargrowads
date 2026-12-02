import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeBlogHtmlSsr } from './blogRichTextSsr';

test('SSR blog sanitization preserves safe content and removes unsafe markup', () => {
  const html = sanitizeBlogHtmlSsr(
    '<h2>Useful heading</h2><p><a href="/services/seo">SEO service</a><script>alert(1)</script><a href="javascript:alert(1)">unsafe</a></p>',
  );

  assert.match(html, /<h2>Useful heading<\/h2>/);
  assert.match(html, /<a href="\/services\/seo">SEO service<\/a>/);
  assert.doesNotMatch(html, /<script|javascript:/i);
  assert.match(html, />unsafe<\/a>/);
});

test('SSR blog sanitization places inline images between valid content blocks once', () => {
  const image = {
    id: 'hero-image',
    url: 'https://www.neargrowads.com/images/blog/hero.webp',
    altText: 'A campaign dashboard',
    caption: 'Campaign overview',
  };
  const html = sanitizeBlogHtmlSsr(
    '<p>Before <span data-blog-image-id="hero-image"></span> after</p><p><span data-blog-image-id="hero-image"></span> repeated</p>',
    [image],
  );

  assert.match(html, /<p>Before <\/p><figure[^>]*><img/);
  assert.match(html, /<p> after<\/p>/);
  assert.match(html, /repeated<\/p>/);
  assert.equal((html.match(/data-blog-image-id="hero-image"/g) ?? []).length, 1);
});
