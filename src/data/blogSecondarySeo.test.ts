import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BLOG_POSTS,
  MOBILE_WEBSITE_CONVERSION_GUIDE,
  PRACTICAL_AI_AUTOMATION_GUIDE,
} from './blogData';

test('mobile conversion fallback covers five practical usability checks without unsupported statistics', () => {
  const post = MOBILE_WEBSITE_CONVERSION_GUIDE;
  const content = post.contentSections.flatMap((section) => [section.heading, ...section.paragraphs]).join(' ');

  assert.equal(post.title, '5 Mobile Website Mistakes That Make Enquiries Harder');
  assert.equal(post.publishedDate, 'September 14, 2026');
  assert.equal(post.author.name, 'NearGrow Ads Engineering Team');
  assert.equal(post.contentSections.filter((section) => /^\d\./.test(section.heading)).length, 5);
  assert.ok(post.faqs && post.faqs.length >= 3);
  assert.match(content, /\/services\/website-development/);
  assert.match(content, /mobile connection|mobile phone/i);
  assert.doesNotMatch(content, /\b(?:80%|12%|21 times)\b/i);
});

test('AI automation fallback gives small-business examples and keeps human review explicit', () => {
  const post = PRACTICAL_AI_AUTOMATION_GUIDE;
  const content = post.contentSections.flatMap((section) => [section.heading, ...section.paragraphs]).join(' ');

  assert.equal(post.title, 'Practical AI Automation for Small Businesses: Useful Examples');
  assert.equal(post.publishedDate, 'August 22, 2026');
  assert.equal(post.author.name, 'NearGrow Ads Automation Team');
  assert.ok(post.focusKeywords?.length === 4);
  assert.ok(post.faqs && post.faqs.length >= 3);
  assert.match(content, /\/services\/ai-automation/);
  assert.match(content, /human/i);
  assert.match(content, /manual fallback/i);
  assert.ok(content.split(/\s+/).length > 300);
});

test('the public seed and server fallback use the same improved article records', () => {
  for (const post of [MOBILE_WEBSITE_CONVERSION_GUIDE, PRACTICAL_AI_AUTOMATION_GUIDE]) {
    assert.equal(BLOG_POSTS.find((item) => item.slug === post.slug), post);
    assert.ok(post.metaTitle);
    assert.ok(post.metaDescription);
    assert.ok(post.focusKeywords?.length);
  }
});
