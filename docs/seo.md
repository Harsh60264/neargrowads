# NearGrow Ads SEO Architecture

## Current implementation

- The public site is a React application built with Vite and rendered through the existing Express/Vercel server. The Vercel build preserves a separate application shell so the SSR route can render public page bodies before returning HTML.
- Public page data is loaded per request. Blogs, services, and case studies are filtered to published records; responses use `Cache-Control: no-store` so publication changes are not hidden behind stale page caches.
- The same React application hydrates the rendered HTML. Blog view tracking remains client-side and is not triggered by server rendering.
- Page titles, descriptions, robots directives, canonicals, and Open Graph metadata are resolved server-side. Published service pages use the CMS title and short description; longer service details and FAQ copy are maintained in `src/data/servicesData.ts`.
- Organization and WebSite JSON-LD are in the shared HTML shell. Page-level BlogPosting data is generated for published articles. Service pages receive Service, BreadcrumbList, and FAQPage data from published service records and the matching visible FAQ content.
- Canonical host: `https://www.neargrowads.com`. The known legacy advertising-history URL redirects directly to its canonical `/blog/` URL on both www and non-www hosts. The previous production verification found a valid 25-URL sitemap, with the destination included and the redirected path excluded.
- Private admin and partner areas remain subject to server authorization and are not made public by rendering changes. Robots directives are not access control.

## Phase B evidence and scope (historical baseline)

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

Blog focus keywords are stored as a CMS-compatible array of phrases. Blog SEO Health reports primary-keyword presence in the effective title, H1, introduction, and headings as editorial guidance, and separately identifies a contextual service-link opportunity. It does not add keyword density or ranking points to the score. The application does not emit a `meta keywords` tag, and focus keywords do not generate article metadata or headings. Indexing status is only reportable when Search Console evidence is available.

- Sitemap validation is manual, same-origin, no-cookie, limited to 50 URLs, processed in batches of four, and rate-limited to one run every five minutes per tab. It checks HTTP responses and metadata, not Google indexing.
- Redirects are read-only and compared with `vercel.json`; host-specific rules that cannot be checked from the current origin are explicitly left unverified.
- At Phase D, Search Console and GA4 were not connected. CSV previews are parsed locally, are not uploaded or saved, and do not establish report authenticity; Phase F live production evidence is recorded below.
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

## Phase F live search evidence

The following are authorized production API observations for `sc-domain:neargrowads.com` and GA4 property `565978280`. Search Console reports use complete days through 2026-11-29; query and landing-page rows are Google-returned top rows, not a guaranteed exhaustive export.

| Search Console period | Clicks | Impressions | CTR | Average position | Previous-period change |
|---|---:|---:|---:|---:|---|
| 7 days · 2026-11-23–2026-11-29 | 4 | 800 | 0.50% | 8.7 | Clicks +300.0%; impressions +77.8% |
| 28 days · 2026-11-02–2026-11-29 | 27 | 2,504 | 1.08% | 10.3 | Clicks −20.6%; impressions +12.6% |
| 90 days · 2026-09-01–2026-11-29 | 89 | 7,412 | 1.20% | 10.5 | Clicks +67.9%; impressions +92.5% |
| 6 months · 2026-05-29–2026-11-29 | 147 | 11,306 | 1.30% | 11.2 | — |
| 12 months · 2025-11-30–2026-11-29 | 292 | 12,014 | 2.43% | 11.1 | Prior-year comparison not comparable |

The 28-day click decline alongside impression growth is a CTR/intent review signal. The production dashboard also reported these declining landing pages versus the previous 28-day period: homepage 13 clicks / 141 impressions / position 5.1 / clicks −45.8%; `/gmb-optimization-bihar` 0 / 7 / position 7.0 / clicks −100%; `/gmb-services-across-india` 0 / 2 / position 8.5 / clicks −100%; `/store` 0 / 1 / position 11.0 / clicks −100%; and the redirected advertising-history root URL 0 / 1,843 / position 8.6 / clicks −100%. These are comparisons, not proof of why clicks changed.

The dashboard’s multiple-page query heuristic flags the navigational brand query `neargrowads` across the homepage, `/hi`, `/contact`, and `/gmb-audit` (among other returned rows). This is a review signal only; it is not proof of harmful keyword cannibalization. Review branded-query intent and canonical page roles before taking action.

### Query-to-page and commercial evidence

Over six months, Search Console mapped these zero-click informational queries to the historical advertising article URL, which now redirects to its canonical `/blog/` URL:

| Query | Impressions | Clicks | Average position |
|---|---:|---:|---:|
| who invented ads | 565 | 0 | 7.4 |
| who invented commercials | 340 | 0 | 9.3 |
| who made ads | 292 | 0 | 7.3 |
| who invented advertisements | 264 | 0 | 6.8 |
| who invented advertising | 243 | 0 | 7.9 |
| who created ads | 165 | 0 | 6.5 |
| who invented ads and why | 151 | 0 | 6.1 |

These are informational, non-branded opportunities; Search Console may continue to report the old landing URL while Google processes the redirect. Monitor the canonical destination before changing article content. Its six-month historical URL row had 7,424 impressions, 22 clicks, 0.30% CTR, and average position 9.1. A title/description review is justified, but verify the article’s historical citations before changing claims. Suggested owner-reviewed snippet: **“Who Invented Advertising? A History of Ads”**; description: **“Advertising was not invented by one person. Explore key milestones from ancient notices through print, broadcast, and digital advertising.”** Keep the existing canonical URL and published body unchanged unless separately approved.

Commercial Search Console evidence is sparse and must not be described as market search volume: six-month examples include `gmb marketing agency` (2 impressions, position 27), `gmb optimization service near me` (2 impressions, position 41.5), and `best google ads services in kerala` (1 impression, position 3). The data supports keeping one clear canonical page per existing service, not forecasting demand or creating location doorway pages.

Six-month device observations were Mobile 86 clicks / 5,743 impressions / 1.50% CTR / position 7.1; Desktop 58 / 5,161 / 1.12% / position 16.1; Tablet 3 / 402 / 0.75% / position 6.7. Country rows included India 120 / 2,624 / 4.57% / position 15.0 and USA 3 / 3,277 / 0.09% / position 12.3. International impressions do not establish qualified service demand or service coverage.

### Historical URL recovery mapping

The prior-equivalent six-month landing-page report and production response checks found:

| Historical path | GSC evidence | Current response / owner-review classification |
|---|---|---|
| `/how-to-run-google-meta-ads-guide` | 9 clicks, 1,884 impressions, 0.48% CTR, position 12.4 | 404. **Restore original content** if it is recoverable from the Hostinger archive; otherwise draft an owner-reviewed replacement on Google/Meta campaign planning. Preserve this path if the replacement is equivalent. |
| `/store` | 5 clicks, 422 impressions, 1.18% CTR, position 7.3 | 404. **Restore original content** from archive if available. A redirect to `/catalogue` is only a candidate after confirming the old store and current catalogue serve the same purpose. |
| `/gmb-optimization` | 6 clicks, 496 impressions, 1.21% CTR, position 29.1 | 404. **Direct 301 to `/services/google-business-profile`** only after owner confirms the old offer is substantially equivalent; otherwise recover/create a useful service page. |
| `/gmb-optimization-bihar` | 2 clicks, 62 impressions, 3.23% CTR, position 8.8 | 404. **Retain 404 pending evidence** of archived content, actual Bihar coverage, and a distinct user need. Do not create a location doorway page. |
| `/google-ads-boost` | 2 clicks, 99 impressions, 2.02% CTR, position 7.3 | 404. **Direct 301 to `/services/google-ads`** only after confirming equivalent intent; otherwise restore or replace the historical offer. |
| `/gmb-services-across-india` | No retained six-month row; latest 28-day report: 0 clicks, 2 impressions, position 8.5. | 404. **Retain 404 pending URL-filtered GSC query evidence and archive review.** |
| `/gmb-audit` | 7 clicks, 125 impressions, 5.60% CTR, position 8.6 | HTTP 200 and present in the sitemap. **Retain the working page**; no redirect or rewrite indicated by this evidence. |

Additional six-month 404 candidates include `/local-seo` (2 clicks, 322 impressions, position 9.0) and `/digital-marketing-blog`, `/ajay`, `/gmb-optimization-packages`, `/refund-policy`, `/jyoti-neargrow-ads-team`, and `/your-local-business-deserves-to-actually-get-found-heres-how`. Their detailed query and archive evidence is not retained here; do not redirect them without further review. The existing `/google-ads-delhi` permanent redirect to `/services/google-ads` and advertising-history article redirect remain in place.

No historical article archive or Hostinger backup content was found in the repository search. The GSC export captured for this report did not retain per-URL query rows for every 404 candidate, nor last-seen timestamps; those details remain unavailable, not zero. In the latest 28-day report, `/how-to-run-google-meta-ads-guide` had 3 clicks / 302 impressions / 0.99% CTR / position 15.5; `/google-ads-boost` had 1 / 8 / 12.50% / 12.1; `/gmb-optimization` had 3 / 66 / 4.55% / 19.8; `/gmb-optimization-bihar` had 0 / 7 / 0% / 7.0; `/store` had 0 / 1 / 0% / 11.0; and `/gmb-services-across-india` had 0 / 2 / 0% / 8.5. These are 28-day rows and should not be added to the six-month totals.

The live Search Console sitemap API returned five submitted sitemap entries. `https://www.neargrowads.com/sitemap.xml` was submitted 2026-11-06 and downloaded 2026-12-02 with 0 reported sitemap errors/warnings and `0 indexed / 25 submitted`. The non-www sitemap entry had `0 indexed / 66 submitted`, last downloaded 2026-04-12. Additional non-www entries included a pending `/refund-policy.xml` with one error and `/refund-policy` plus an old article path with two errors each. The 25-URL public sitemap remains served; the Google sitemap totals and obsolete submissions require owner review in Search Console. This account-level state was inspected read-only and not changed.

The read-only URL Inspection API returned 21 records. It reported the homepage, major service pages other than `/services` and `/services/ai-automation`, `/blog`, `/contact`, and the canonical advertising-history article as `Submitted and indexed` with matching Google/user canonicals for returned canonical URLs. The canonical article was last crawled 2026-11-30; its redirected old root URL was unknown to Google, while the canonical destination was indexed and self-canonical. `/gmb-audit` returned HTTP 200 and has GSC traffic but its inspection result said “URL is unknown to Google”; this conflicts with the report/page evidence and needs owner-side URL Inspection in Search Console. The supplied 404 candidates were also unknown to Google and had no inspection crawl time. These API responses are individual URL snapshots, not proof every sitemap URL is indexed.

### GA4, CRM, and attribution boundary

The six-month GA4 report returned 16 active users, 43 sessions, 13 Organic Search sessions, and 22 engaged sessions. In the 28-day report, channels included 30 Direct sessions and 13 Organic Search sessions. `generate_lead` events, key events, and organic `generate_lead` events were all 0 in the reported 28-day and 12-month windows. This does **not** show that the CRM received no enquiries: consent requirements, event delivery/configuration, reporting delay, time zones, and different attribution rules can all separate GA4 from CRM counts.

The deployed Phase F dashboard exposes an owner-only endpoint that returns only aggregate lead count, date window, time zone, and storage source; it never returns lead records or PII. For 2026-11-02–2026-11-29, the production database returned **1** record from Supabase while GA4 reported **0** `generate_lead` events/key events. CRM dates use `Asia/Kolkata`; GA4 uses the property timezone, so counts are separate aggregates, not user-matched attribution. If storage is process-local memory, its count is incomplete and is labeled accordingly. The one CRM record does not establish that it came from organic search.

For `generate_lead`, the owner should verify the event in GA4 DebugView/Realtime using an authorized test submission, confirm the event is sent only after successful form delivery and accepted analytics consent, then mark the event as a key event in GA4 Admin if it is not already. Do not create a fake production enquiry. Compare GA4 totals with the aggregate Leads Database count for matching calendar windows, while retaining the different timezone and attribution caveats.

### Phase F 30/60/90-day growth plan

All work below is a recommendation for owner review. Search Console impressions are observed property visibility, not estimated market search volume. Do not auto-publish, change canonical URLs, redirect historical pages, or guarantee rankings/leads.

| Horizon / priority | Evidence and target | Action and business purpose |
|---|---|---|
| Days 1–30 · P0 | `/how-to-run-google-meta-ads-guide`: 1,884 impressions, 9 clicks, position 12.4, currently 404 | Recover verified original content first. If unavailable, prepare an owner-reviewed replacement that answers the Google/Meta ads-guide intent and routes qualified readers to the paid-ad service. |
| Days 1–30 · P0 | `/store`, `/gmb-optimization`, `/gmb-optimization-bihar`, `/google-ads-boost`: historical clicks/impressions but current 404s | Review archive and URL-filtered query rows; then choose restore, genuinely equivalent permanent redirect, useful replacement, or keep 404. Prevent loss of historical visits without sending mismatched traffic to the homepage. |
| Days 1–30 · P1 | Advertising-history article: 7,424 impressions, 22 clicks, 0.30% CTR, average position 9.1; query rows target the redirected path | Let Google process the existing redirect, then compare the canonical blog URL and refine the title/description only after factual-source review. Purpose: improve relevant informational click-through without changing the URL or body. |
| Days 1–30 · P1 | 28-day CTR 1.08%, with clicks down 20.6% while impressions grew 12.6% | Review search-result snippets and intent for the highest-impression page/query pairs; separate redirect/404 recovery from snippet work. |
| Days 1–30 · P1 | For 2026-11-02–2026-11-29, Supabase has 1 lead record while GA4 reports 0 `generate_lead` events/key events | Verify consent-gated successful-submission delivery and the GA4 key-event setting; compare aggregate counts, not identities or attribution. |
| Days 31–60 · P1 | `/services/local-seo` has an existing title that emphasizes international SEO; historical `/local-seo` had 322 impressions, 2 clicks, position 9.0 | Review Search Console query rows and align title, description, visible H1, and internal links with the actual local/multi-location offer. Purpose: make service intent and India-wide coverage clearer without doorway pages. |
| Days 31–60 · P2 | Commercial query evidence is sparse; existing pages cover Google Ads, GBP, web development, social, Local SEO, content, automation, and consultation | Improve one canonical service page at a time using actual query evidence, useful deliverables, transparent scope, and a relevant enquiry CTA. Do not add estimated volumes, unsupported prices, or guaranteed outcomes. |
| Days 31–60 · P2 | Organic traffic is low-volume in GA4 (13 organic sessions in the 28-day report; 13 in six months as reported) | Review consent-safe conversion flow and relevant service-to-article internal links; judge lead quality from authorized CRM aggregates, not traffic alone. |
| Days 61–90 · P1 | 90-day Search Console totals grew versus the prior period (+67.9% clicks, +92.5% impressions), while 28-day clicks declined | Re-run the same 7/28/90/180-day reports, URL recovery checks, and page/query comparisons; continue only changes associated with improved relevant clicks and qualified enquiries. |
| Days 61–90 · P2 | Existing service pages include case-study panels, but quantified claims require verification | Publish or expand a case study only from source records and with customer approval. Pursue accurate business citations, relevant partner references, and editorial links; avoid paid/manipulative link schemes. |

The existing Phase B topic list remains a candidate bank, not a demand forecast. Build only the topics supported by new query evidence, real customer questions, or documented service expertise.

## Catalogue indexing readiness

The public sitemap is generated from currently published, public Catalogue records on each request. Package URLs are deduplicated by canonical path, excluded when unpublished or not in an active visible category, and use the CMS `updatedAt` value for `lastmod`; sitemap inclusion does not submit the sitemap again or imply Google indexing. `robots.txt` points to the canonical production sitemap.

In Admin → SEO Management → Catalogue, the dashboard checks each published package's HTTP response, server-rendered title and description, package-specific H1, self-canonical, robots directives, Service/Offer structured data, sitemap entry, and crawlable link from the category-grouped catalogue directory when the tab opens or inventory is refreshed. **Audit all packages** reruns the check, and **Download audit CSV** exports the current results and recommended technical follow-ups. The timestamp and results are held in the current Admin session; no SEO record or database schema is changed.

Google URL Inspection uses the existing owner-authorized read-only Search Console integration. Catalogue URLs are checked in explicit batches of at most 25 per click; the owner may continue through remaining batches. No Request Indexing action is automated. A URL without an inspection result is shown as not inspected, not as unindexed.

## Outstanding measurements and owner actions

- No reliable CrUX/field Core Web Vitals or INP data is available. The browser samples above are laboratory observations. Browser-derived long-task values are not Lighthouse TBT.
- The secondary `neargrowads-localdrop-dev` project was not reconfigured. It received its existing workflow check during deployment.
- The patched `ws@8.23.1` resolves the reported advisory in the current dependency tree; no application-level WebSocket usage was found.
- All four production Google variables are configured (presence only was shown in the owner dashboard), and successful GSC/GA4 reports plus read-only sitemap/URL Inspection API responses are verified. CSV exports and exhaustive query/page rows remain unavailable. The 28-day aggregate CRM-vs-GA4 comparison returned 1 Supabase record and 0 GA4 events; event delivery and key-event configuration still need owner verification.
- In Search Console, review the stale/non-www submitted sitemap entries and their errors, then confirm the current `https://www.neargrowads.com/sitemap.xml` submission and coverage. The integration is read-only and did not modify sitemap submissions or request indexing.
- First landing page and referrer domain would require an authorized additive database migration. No migration was created or applied.
- The old Hostinger archive/sitemap and owner verification of existing quantified case-study claims remain outstanding.

See the [historical technical SEO audit](./seo-audit-report-2026-12-02.md) for the original pre-SSR baseline and the [Phase B report](./seo-phase-b-foundation.md) for the current service, keyword, and topic audit.
