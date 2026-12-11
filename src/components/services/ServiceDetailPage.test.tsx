import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ManagedWebsiteServiceDetailPage, ServiceDetailPage } from './ServiceDetailPage';
import { SERVICES } from '../../data/servicesData';
import { BLOG_POSTS } from '../../data/blogData';
import type { WebsiteService } from '../../data/websiteServices';

function toPublishedService(service: (typeof SERVICES)[number], displayOrder: number): WebsiteService {
  return {
    id: `service-${service.slug}`,
    slug: service.slug,
    title: service.title,
    badge: service.badge,
    shortDescription: service.shortDescription,
    icon: service.icon,
    deliverables: service.deliverables.map(({ title }) => title),
    primaryCtaLabel: 'Request a consultation',
    primaryCtaLink: '/get-started',
    secondaryCtaLabel: 'Contact NearGrow Ads',
    secondaryCtaLink: '/contact',
    backgroundImageUrl: '',
    backgroundEnabled: false,
    backgroundFit: 'cover',
    backgroundOpacity: 100,
    backgroundPositionX: 50,
    backgroundPositionY: 50,
    displayOrder,
    status: 'published',
  };
}

test('all published service pages render crawlable breadcrumbs, consultation CTAs and related service links', () => {
  const publishedServices = SERVICES.map(toPublishedService);

  for (const service of SERVICES) {
    const markup = renderToStaticMarkup(
      <ServiceDetailPage
        service={service}
        onNavigate={() => undefined}
        theme="light"
        initialPublishedServices={publishedServices}
        initialCaseStudies={[]}
        relatedBlogPosts={BLOG_POSTS}
      />,
    );

    assert.match(markup, /<a href="\/"[^>]*>Home<\/a>/);
    assert.match(markup, /<a href="\/services"[^>]*>Services<\/a>/);
    assert.match(markup, /href="\/get-started"/);
    assert.match(markup, /href="\/services\/[a-z0-9-]+"/);
    assert.match(markup, /href="\/catalogue"/);
    assert.match(markup, /id="service-consultation-form"/);
    for (const faq of service.faqs) {
      assert.ok(markup.includes(faq.question), `SSR should include FAQ question: ${faq.question}`);
      assert.ok(markup.includes(faq.answer), `SSR should include FAQ answer: ${faq.question}`);
    }

    if (service.slug === 'website-development') {
      assert.match(markup, /How much does website development cost\?/);
      assert.match(markup, /scoped to your requirements rather than one fixed published price/);
      assert.match(markup, /id="service-faq-answer-website-development-1" hidden=/);
    }

    if (service.slug === 'google-business-profile') {
      assert.match(markup, /href="\/gmb-audit"/);
      assert.match(markup, /Explore the Google Business Profile audit/);
    } else {
      assert.doesNotMatch(markup, /href="\/gmb-audit"/);
    }

    if (service.slug === 'ai-automation') {
      assert.match(markup, /href="\/blog\/practical-ai-automation-for-small-business"/);
      assert.match(markup, /Pragmatic AI Automation for Small Businesses: What Actually Works Today/);
    } else {
      assert.doesNotMatch(markup, /href="\/blog\/practical-ai-automation-for-small-business"/);
    }
  }
});

test('service pages omit related article links for unpublished posts', () => {
  const service = SERVICES.find((item) => item.slug === 'ai-automation');
  const article = BLOG_POSTS.find((post) => post.slug === 'practical-ai-automation-for-small-business');
  assert.ok(service);
  assert.ok(article);
  const markup = renderToStaticMarkup(
    <ServiceDetailPage
      service={service}
      onNavigate={() => undefined}
      theme="light"
      initialPublishedServices={SERVICES.map(toPublishedService)}
      initialCaseStudies={[]}
      relatedBlogPosts={[{ ...article, status: 'draft' }]}
    />,
  );
  assert.doesNotMatch(markup, /href="\/blog\/practical-ai-automation-for-small-business"/);
});

test('managed service pages link to the published package catalogue', () => {
  const service = toPublishedService(SERVICES[0], 1);
  const markup = renderToStaticMarkup(
    <ManagedWebsiteServiceDetailPage
      slug={service.slug}
      onNavigate={() => undefined}
      theme="light"
      initialService={service}
      initialServices={[service]}
    />,
  );

  assert.match(markup, /href="\/catalogue"/);
  assert.match(markup, /Explore related service packages/);
});
