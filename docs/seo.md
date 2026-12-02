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

## Phase D work in progress

The current local changes add an owner-only `/admin/seo-management` section. They are not yet deployed. The dashboard reads the existing Page Content Manager, Blog Management, published services, case studies, and catalogue APIs; it does not add SEO metadata persistence or modify published content.

- Page metadata is editable only through the existing Page Content Manager. Blog metadata and actual article analytics remain in Blog Management. Code-managed fields are labeled as such.
- The sitemap check is manual, no-cookie, same-origin, limited to 50 URL entries, processed in batches of four, and rate-limited to one run every five minutes per tab. It checks HTTP responses and rendered metadata; it does not verify Google indexing.
- Redirects are listed from a tested mirror of `vercel.json`; the UI is read-only. Configuration edits require a reviewed deployment. Host-specific rules that cannot be checked from the current origin are explicitly left unverified.
- Search Console and GA4 remain Not Connected. CSV previews are parsed locally in the browser, are not uploaded or saved, and do not establish report authenticity.
- The activity section reuses Page Content Manager revisions and is not represented as a complete SEO-wide audit log.
- Existing lead attribution stores the enquiry page and first-touch UTM source, medium, and campaign. First landing page and referrer domain are not persisted; no migration is included.

### Performance baseline

The fresh pre-change readings below are laboratory observations from the production browser at 390×844 mobile and 1440×900 desktop, without explicit CPU/network throttling. They are not field Core Web Vitals. Post-change production measurements remain pending deployment approval; INP/CrUX data was unavailable.

| Route / viewport | TTFB | FCP | LCP | CLS | TBT |
|---|---:|---:|---:|---:|---:|
| Home · mobile | 34 ms | 3,612 ms | 4,280 ms | 0 | 389 ms |
| Services · mobile | 31 ms | 2,280 ms | 4,528 ms | 0.414 | 81 ms |
| Google Business Profile service · mobile | 28 ms | 1,772 ms | 4,164 ms | 0.414 | 96 ms |
| Blog listing · mobile | 28 ms | 2,404 ms | 3,896 ms | 0 | 50 ms |
| Blog article · mobile | 38 ms | 1,768 ms | 3,416 ms | 0.405 | 76 ms |
| Contact · mobile | 30 ms | 996 ms | 2,380 ms | 0 | 43 ms |
| Get Started · mobile | 31 ms | 848 ms | 940 ms | 0 | 101 ms |
| Home · desktop | 31 ms | 3,168 ms | 4,304 ms | 0 | 244 ms |
| Service detail · desktop | 32 ms | 1,932 ms | 2,268 ms | 0 | 70 ms |

The service/article layout-shift samples were attributed to footer movement/remounting in the browser trace; the cause remains unconfirmed. The build still reports `visual-vendor` at 566.30 kB minified / 140.04 kB gzip. The mascot change defers its Three.js-dependent mount rather than removing the asset or visual experience.

## Outstanding measurements and operations

- No Lighthouse run or CrUX/field Core Web Vitals data is available. The laboratory samples above are not real-user measurements.
- The secondary Vercel project has a previously observed 503; it was not reconfigured.
- The indirect `ws` advisory was remediated separately in commit `7d404af` with a supported override to `ws@8.23.1`; no application-level WebSocket usage was found. The SEO and performance changes remain separate from that security commit.
- Search Console, GA4, Hostinger history, backlink evidence, and business-owner substantiation for existing quantified case-study claims are still required before demand-led content expansion or reproducing those claims.

See the [historical technical SEO audit](./seo-audit-report-2026-12-02.md) for the original pre-SSR baseline and the [Phase B report](./seo-phase-b-foundation.md) for the current service, keyword, and topic audit.
