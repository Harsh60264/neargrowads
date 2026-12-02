# NearGrow Ads SEO Architecture

## Current implementation

- The public site is a React application built with Vite and rendered through the existing Express/Vercel server. The Vercel build preserves a separate application shell so the SSR route can render public page bodies before returning HTML.
- Public page data is loaded per request. Blogs, services, and case studies are filtered to published records; responses use `Cache-Control: no-store` so publication changes are not hidden behind stale page caches.
- The same React application hydrates the rendered HTML. Blog view tracking remains client-side and is not triggered by server rendering.
- Page titles, descriptions, robots directives, canonicals, and Open Graph metadata are resolved server-side. Published service pages use the CMS title and short description; longer service details and FAQ copy are maintained in `src/data/servicesData.ts`.
- Organization and WebSite JSON-LD are in the shared HTML shell. Page-level BlogPosting data is generated for published articles. Service pages receive Service, BreadcrumbList, and FAQPage data from published service records and the matching visible FAQ content.
- Canonical host: `https://www.neargrowads.com`. The known legacy advertising-history URL redirects directly to its canonical `/blog/` URL on both www and non-www hosts. The previous production verification found a valid 25-URL sitemap, with the destination included and the redirected path excluded.
- Private admin and partner areas remain subject to server authorization and are not made public by rendering changes. Robots directives are not access control.

## Phase B evidence and scope

- The four requested GA4/Search Console exports were not found in the repository. No query impressions, clicks, CTR, positions, organic leads, or search demand are claimed.
- The eight currently published service pages were checked against their live HTML. Their current descriptions, titles, headings, content structure, and candidate keyword mapping are recorded in [the Phase B SEO foundation report](./seo-phase-b-foundation.md).
- No city doorway pages, CMS writes, database migrations, or changes to Vercel project settings are part of this work.
- The Phase B source changes make service and blog navigation links crawlable without JavaScript, add relevant blog-to-service associations where verified, suppress one unrelated article/service association, and include page-specific service schema.

## Outstanding measurements and operations

- No reproducible Lighthouse run, CrUX report, or other Core Web Vitals measurement is available. The previously reported visual-vendor bundle warning is not a field-performance score.
- The secondary Vercel project has a previously observed 503; it was not reconfigured.
- The indirect `ws` advisory remains separately tracked and was not changed as part of this SEO work.
- Search Console, GA4, Hostinger history, backlink evidence, and business-owner substantiation for existing quantified case-study claims are still required before demand-led content expansion or reproducing those claims.

See the [historical technical SEO audit](./seo-audit-report-2026-12-02.md) for the original pre-SSR baseline and the [Phase B report](./seo-phase-b-foundation.md) for the current service, keyword, and topic audit.
