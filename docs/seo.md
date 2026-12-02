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

## Phase D production release

The performance and SEO Management releases are deployed from `main`:

- `8faa786` defers Neo mascot initialization until after page load and an idle opportunity. The mascot, planet background, animations, and visual-vendor package remain in the product.
- `93b390b` adds the owner-only `/admin/seo-management` dashboard. It reads the existing Page Content Manager, Blog Management, published services, case studies, and catalogue APIs; it does not add metadata persistence or modify published content.
- `7d404af` separately pins the transitive `ws` dependency to patched `8.23.1`.

The dashboard has Overview, Page SEO, Blog SEO, Sitemap, Redirects, Technical Issues, Search Performance, and Activity sections. Page metadata continues to be managed through Page Content Manager; blog metadata and real article analytics remain in Blog Management. Code-managed fields are labeled, and the dashboard does not present non-persistent editing controls.

- Sitemap validation is manual, same-origin, no-cookie, limited to 50 URLs, processed in batches of four, and rate-limited to one run every five minutes per tab. It checks HTTP responses and metadata, not Google indexing.
- Redirects are read-only and compared with `vercel.json`; host-specific rules that cannot be checked from the current origin are explicitly left unverified.
- Search Console and GA4 are Not Connected. CSV previews are parsed locally, are not uploaded or saved, and do not establish report authenticity.
- Activity reuses Page Content Manager revisions; it is not represented as a complete SEO-wide audit log.
- Existing lead attribution stores the enquiry page and first-touch UTM source, medium, and campaign. First landing page and referrer domain are not persisted; no migration was applied.
- Production verification confirmed the canonical historical-article destination returns HTTP 200, both old host variants return a direct permanent HTTP 301, and the 25 sitemap URLs return HTTP 200. The destination is included and the redirected path is excluded. Public canonical URLs are self-referencing; `/admin` is `noindex, nofollow`.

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

Two post-deployment browser runs (lab observations, not field data) recorded these LCP ranges:

| Route / viewport | Pre-change LCP | Post-change LCP observations |
|---|---:|---:|
| Home · mobile | 4,280 ms | 3,150–3,540 ms |
| Services · mobile | 4,528 ms | 2,340–3,090 ms |
| Google Business Profile service · mobile | 4,164 ms | 1,700–2,080 ms |
| Blog listing · mobile | 3,896 ms | 1,930–3,800 ms |
| Blog article · mobile | 3,416 ms | 1,900–3,270 ms |
| Contact · mobile | 2,380 ms | 1,250–1,700 ms |
| Get Started · mobile | 940 ms | 1,290–1,440 ms |
| Home · desktop | 4,304 ms | 3,200–3,640 ms |
| Service detail · desktop | 2,268 ms | 2,230–2,720 ms |

CLS was 0 in the measured post-deployment runs, but this does not establish that the earlier shifts were fixed. A separate mobile homepage resource trace measured 409 KiB total transfer, 223 KiB JavaScript transfer, and 805 KiB decoded JavaScript. That browser had the persisted `neargrow-neo-hidden=true` preference, so the trace is not a controlled comparison of the mascot deferral. The earlier approximately 582 KiB transfer / 1.45 MiB decoded-JavaScript sample used different observed browser state; do not infer a precise percentage improvement from these samples. Post-run FCP and TTFB were not retained consistently enough for a route-by-route comparison.

## 90-day editorial and growth plan

The following are candidate priorities based on current published services, not measured query demand. Do not auto-publish; review every draft, claim, link, and CTA before publication.

| Week | Proposed publication(s) | Supporting growth work |
|---|---|---|
| 1 | How to Evaluate a Digital Marketing Agency in India; A Practical Marketing Audit Checklist Before Setting a 90-Day Plan | Establish a baseline from real Search Console/GA4 exports and enquiries; do not invent demand or results. |
| 2 | What Google Ads Management Should Cover Before Campaign Launch; Google Ads Account Review: Search Terms, Tracking, and Landing Pages | Link to Google Ads and website-development services; use a scoped campaign-review CTA. |
| 3 | A Business Website Development Brief; Choosing a Website Development Approach for Your Business | Link the articles to the website-development service and contact route. |
| 4 | Local SEO for Multi-Location Businesses; Google Business Profile or Local SEO: Which Work Belongs Where? | Confirm actual coverage; improve consistent business citations; do not create city doorway pages. |
| 5 | Website Launch QA; Website Conversion Review | Link to website development and Local SEO; use a non-urgent website-review CTA. |
| 6 | Managing Google Business Profile Reviews; Turn Customer Questions into an SEO Content Brief | Invite only genuine customer feedback; no incentives, fabricated reviews, or ranking promises. |
| 7 | Internal Linking for Service Businesses; When to Refresh an Existing Article Without Changing Its URL | Add contextual links to the best-fit service and preserve existing article URLs and IDs. |
| 8 | A Social Media Content Calendar | Support with real examples and a social-media service CTA. |
| 9 | Planning Short-Form Reels from Real Customer Questions | Repurpose only approved customer questions and consented material. |
| 10 | Choosing Instagram, LinkedIn, or Facebook for a Business Audience | Add relevant service links and a channel-planning CTA. |
| 11 | Map the Journey from Enquiry Form to CRM | Demonstrate only workflows the business actually offers; link to AI Automation. |
| 12 | Reliable Business Automation: Retries, Alerts, and Data Ownership | Use factual implementation examples, with customer permission where applicable. |
| 13 | Prepare for a Marketing Strategy Consultation | Review the quarter’s real search and lead data, refresh weak internal links, and prepare the next plan. |

Across the quarter, develop a case study only from verifiable source records and with customer approval; never fabricate outcomes. Pursue relevant editorial contributions, partner references, and accurate business citations rather than paid or manipulative links. Use the existing service and enquiry CTAs without promising results.

## Outstanding measurements and owner actions

- No reliable CrUX/field Core Web Vitals or INP data is available. The browser samples above are laboratory observations. Browser-derived long-task values are not Lighthouse TBT.
- The secondary `neargrowads-localdrop-dev` project was not reconfigured. It received its existing workflow check during deployment.
- The patched `ws@8.23.1` resolves the reported advisory in the current dependency tree; no application-level WebSocket usage was found.
- Search Console and GA4 account access and the missing CSV exports are required before reporting clicks, impressions, positions, CTR, search demand, or organic leads. Actual GA4 event delivery and key-event configuration remain unverified.
- First landing page and referrer domain would require an authorized additive database migration. No migration was created or applied.
- The old Hostinger archive/sitemap and owner verification of existing quantified case-study claims remain outstanding.

See the [historical technical SEO audit](./seo-audit-report-2026-12-02.md) for the original pre-SSR baseline and the [Phase B report](./seo-phase-b-foundation.md) for the current service, keyword, and topic audit.
