# NearGrow Ads — SEO Audit and Action Plan

> **Historical baseline:** This report records the pre-Phase-A2 crawlability audit. Its findings about empty initial HTML, missing route canonicals, and locally implemented SSR are superseded by the completed Phase A2 production release. See [the current SEO architecture](./seo.md) and [Phase B report](./seo-phase-b-foundation.md) for the current state. The original measurements below are retained as an audit trail, not current production results.

**Audit date:** 2026-12-02
**Production site:** <https://www.neargrowads.com>
**Evidence boundary:** Production HTTP checks and repository inspection. No Search Console, GA4, Hostinger backup, PageSpeed Insights, or CrUX account data was available. No search-volume, ranking, traffic, or Core Web Vitals figures are inferred.

## Executive summary

The canonical sitemap and the known legacy blog redirect are functioning in the audited production baseline. The largest verified technical issue is that crawlers receive an empty React root in initial HTML: all 25 tested sitemap URLs returned HTTP 200, but none contained the page's rendered heading/body content before client hydration. Static routes also returned generic/non-self-referencing canonical metadata. Local changes route static pages through the existing Vercel metadata handler, but that behavior is **not live-verified or deployed**.

The principal organic opportunity is to make important public page content available in the initial response, then use real Search Console and GA4 data to prioritize content and conversion work. The supplied keyword list is a set of hypotheses, not validated demand.

## Findings and priority

### Critical

1. **Important content is client-rendered only.** In the production crawl, the initial HTML for all 25 sitemap URLs had an empty React root and no page H1/body. Hydrated browser content was present, including a homepage H1. This presents a crawlability and user-perceived rendering risk. Evaluate server rendering or static generation for the highest-value marketing, service, and article routes; validate returned HTML and no-JavaScript availability before expanding.
2. **No measured acquisition baseline is available.** The four requested exports were not found: `Pages_and_screens_Page_title_and_screen_class.csv`, `Pages_and_screens_Page_path_and_screen_class.csv`, `Google_organic_search_traffic_Landing_page_+_query_string.csv`, and `Queries_Organic_Google_Search_query.csv`. Traffic, conversions, ranking opportunities, and losses therefore remain unknown.

### High

1. **Static-route canonical metadata was incorrect in production initial HTML.** `/services`, `/catalogue`, `/work`, `/about`, `/blog`, `/contact`, and `/get-started` had generic/non-self canonicals. Local Vercel rewrites and the page allowlist now send static routes through the existing handler. This is a local, uncommitted change; recheck every route after authorized deployment.
2. **Historical URL inventory is incomplete.** The known `/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen` path redirects directly to the canonical `/blog/...` article. Both www and non-www old hosts returned HTTP 301 to the final URL, and the query string tested was preserved. The new article is in the sitemap and returned HTTP 200 with a self-referencing canonical; the old URL is absent. No complete Hostinger URL inventory or backup was available, so this is not a comprehensive historical mapping.
3. **Initial document content needs broader rendering validation.** Correct head tags alone do not resolve the empty initial page body. Do not treat metadata rewrites as an SSR/SSG fix.

### Medium

1. **Sitemap coverage and responses:** `/sitemap.xml` was valid and contained 25 URLs; every listed URL returned HTTP 200. It included the canonical migrated article and excluded the redirected old URL. Revalidate after content publication and every deployment.
2. **Robots policy:** the production `/robots.txt` allowed crawling and referenced the canonical sitemap. Additional server-side disallow rules did not appear in the served file. Decide whether explicit disallow directives for crawl-heavy utility paths are useful, while keeping authentication/authorization as the actual privacy control.
3. **Structured data:** Organization and WebSite types are documented as implemented. A complete audit of every rendered JSON-LD object against each page's visible content and verified business facts remains outstanding. Do not add ratings, locations, credentials, or outcomes without evidence.
4. **Organic conversion and event attribution:** no GA4/Search Console exports or authorized account-level access were available, so event delivery and lead attribution could not be verified. First-party blog activity counters are not a substitute for GA4 conversion reporting.
5. **Internal/external links and broken links:** no complete automated link crawl was available; broken-link status and orphan-page status remain unverified.

### Low / not measured

- Mobile usability, responsive overflow, and real-device interaction were not comprehensively re-tested in this SEO pass.
- LCP, INP, CLS, TTFB, and FCP were not measured with a reproducible lab run or real-user data. The local production build warns that `AdminPage` (741.39 kB) and `visual-vendor` (565.80 kB) JavaScript chunks exceed 500 kB before gzip; this build warning is not a field-performance score and does not establish that the public route loads either chunk.
- Image transfer sizes and real-user Core Web Vitals were not measured. No PageSpeed or field-performance scores are claimed.
- Search intent, ranking positions, local demand, keyword volumes, backlinks, and off-page authority were not independently validated.

## Production baseline and URL mapping

| Old URL path | Current equivalent | Production evidence | Action |
|---|---|---|---|
| `/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen` | `/blog/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen` | Both www and non-www old hosts returned a direct 301 to the final `https://www.neargrowads.com/blog/...` URL. Destination returned 200, had a self-canonical, and was in the sitemap; old path was not in sitemap. | Keep the exact redirect; check it after production deployments. No broad catch-all redirect. |

No other historical URL mappings can be responsibly proposed without the old sitemap, Search Console/GA4 landing-page exports, or Hostinger archive. No content should be reconstructed from guesswork.

## Search data and baseline request

The following exact exports were not present in the workspace:

- `Pages_and_screens_Page_title_and_screen_class.csv`
- `Pages_and_screens_Page_path_and_screen_class.csv`
- `Google_organic_search_traffic_Landing_page_+_query_string.csv`
- `Queries_Organic_Google_Search_query.csv`

Also unavailable: a Hostinger backup/previous sitemap, Search Console API access, GA4 account access, keyword-tool results, PageSpeed Insights/CrUX records, and backlink data. Until provided, there is no verified baseline for impressions, clicks, CTR, query positions, organic leads, lost landing pages, or historical traffic.

## 90-day content roadmap (hypotheses; validate before commissioning)

The topics below derive from NearGrow Ads' stated service areas and the user's supplied keyword themes, not from measured search demand. Validate in Search Console and customer conversations before assigning production dates. Keep each article original, reviewed, and linked to the closest actual service; do not create a page if NearGrow Ads does not offer that service.

| Priority / timing | Proposed title and primary query hypothesis | Intent and supporting topics | Suggested URL | Related page / internal links | CTA | Evidence |
|---|---|---|---|---|---|---|
| P1 / days 1–15 | How Much Does a Business Website Cost in India? / business website cost in India | Commercial investigation; scope, ecommerce, maintenance, quote variables | `/blog/business-website-cost-india` | Website development service; contact | Request a scoped website estimate | User-supplied website-development themes; validate query demand |
| P1 / days 1–15 | Why Does My Website Get Traffic but No Enquiries? / website traffic no enquiries | Informational with commercial follow-up; UX, trust, speed, CTA, lead forms | `/blog/website-traffic-no-enquiries` | Website development; digital marketing; contact | Request a website/conversion review | Business problem named in the brief; validate against actual lead conversations |
| P1 / days 16–30 | Google Ads vs SEO for Small Businesses: How to Choose / Google Ads vs SEO for small business | Comparison; time horizon, budget, intent, measurement | `/blog/google-ads-vs-seo-small-business` | Google Ads and SEO service pages | Discuss a channel plan | User-supplied Google Ads/SEO themes; validate demand |
| P1 / days 16–30 | How to Choose a Digital Marketing Agency in India / choose digital marketing agency | Commercial investigation; scope, reporting, questions, red flags | `/blog/choose-digital-marketing-agency-india` | Digital marketing; contact | Book a consultation | User-supplied agency keyword group; validate query demand |
| P2 / days 31–45 | Google Business Profile Optimization: A Practical Checklist / Google Business Profile optimization | Informational/commercial; completeness, categories, media, reviews, measurement | `/blog/google-business-profile-optimization-checklist` | Local SEO/GBP service; relevant existing article | Request a profile review | Existing GBP offering and user-supplied theme; avoid ranking promises |
| P2 / days 31–45 | Local SEO for Businesses Serving Multiple Indian Cities / local SEO services India | Informational/commercial; service-area accuracy, location pages, citations | `/blog/local-seo-multi-city-business` | Local SEO; contact | Discuss a genuine service-area strategy | User-supplied Local SEO theme; validate query demand |
| P2 / days 46–60 | What Should Social Media Marketing Include for a Small Business? / social media marketing services | Commercial investigation; planning, content, community, paid campaigns | `/blog/small-business-social-media-marketing` | Social media marketing service | Request a channel scope | User-supplied social marketing themes; confirm actual service scope |
| P2 / days 46–60 | What to Measure Before Increasing a Google Ads Budget / Google Ads management | Informational/commercial; conversion tracking, search terms, landing pages | `/blog/measure-google-ads-before-scaling` | Google Ads / performance marketing | Request a campaign review | User-supplied Google Ads theme; only publish claims supported by platform data |
| P3 / days 61–75 | How Small Businesses Can Build a Consistent Brand / branding services small business | Informational/commercial; positioning, identity, consistency | `/blog/small-business-brand-consistency` | Branding; content creation | Discuss a brand brief | User-supplied branding theme; validate demand and current service delivery |
| P3 / days 61–75 | Physical Advertising and Hyperlocal Visibility: What to Verify First / hyperlocal advertising | Commercial investigation; format, service area, delivery proof, measurement | `/blog/hyperlocal-physical-advertising` | Wildcard Service only for verified deliverables | Ask whether the service fits the location | Wildcard Service named by user; confirm logistics, inventory, and availability before claims |
| P3 / days 76–90 | Marketing Automation for Small Businesses: What to Automate First / marketing automation small business | Informational/commercial; lead routing, follow-up, consent, human oversight | `/blog/marketing-automation-small-business` | Relevant automation service only if actually offered; contact | Discuss an automation assessment | User asked to evaluate AI/automation; publish only if current capabilities are verified |
| P3 / days 76–90 | A Simple Website and Marketing Brief for Your Next Agency Quote / digital marketing quote | Transactional preparation; goals, access, budget, service scope | `/blog/digital-marketing-agency-brief` | Contact/get-started; relevant services | Submit a concise project brief | Lead-generation objective in the brief; validate with sales workflow |

For every published article: assign a qualified author, a unique title/description/canonical, accurate publication/update dates, descriptive image alt text, visible citations for external factual claims, and contextual links to one relevant service and one next step. Avoid unsupported results, fabricated examples, keyword stuffing, or automatic publishing.

## Recommended implementation order

1. **Complete initial HTML rendering work:** choose SSR/SSG only after a route-by-route feasibility and hosting review. Start with homepage, highest-value service pages, and published articles. Test HTTP status, rendered text/H1, canonical, robots, JSON-LD, and client hydration.
2. **Deploy and verify the pending metadata routing change only after approval:** check canonical title/description/OG for all affected static routes, `/admin` noindex, current redirects, sitemap, and robots. The local code is not yet a production result.
3. **Establish data baseline:** export the four named reports, map landing pages to service and lead outcomes, separate branded/non-branded queries, and compare periods before proposing keyword priorities.
4. **Build a verified historical mapping:** collect old sitemap and GA4/Search Console landing pages or Hostinger backup; map only to close relevant equivalents, and return true 404/410 for pages with no relevant replacement.
5. **Technical validation:** run a complete internal/external link crawl; inspect canonicals, titles, descriptions, heading hierarchy, index directives, JSON-LD, image dimensions/alt, mobile layout, and status codes on canonical URLs.
6. **Conversions and performance:** verify consent-aware GA4 event delivery without PII and measure lab/field performance separately. Mark `generate_lead` or another genuine success event as a GA4 key event only when account access is authorized and actual successful submissions are distinguished from clicks.

## Owner-side Google Search Console and GA4 steps

These are instructions only; no account submission or setting change was performed.

1. In Google Search Console, select the verified `sc-domain:neargrowads.com` property (or the verified `https://www.neargrowads.com/` URL-prefix property).
2. Open **Indexing → Sitemaps**, enter `sitemap.xml` under **Add a new sitemap**, and submit. Confirm the resulting status and discovered URL count; investigate any fetch or parsing errors. Re-submit only if the sitemap endpoint or property changes.
3. For analysis, export the four named Search Console/GA4 reports above with a stated date range and attach them for evidence-based prioritization.
4. In GA4, first confirm a genuine successful enquiry event is received without email, phone, message text, or other PII. Then open **Admin → Data display → Events** and mark that success event as a key event. Do not mark a button click as a successful lead unless the click itself is the explicitly chosen business outcome.

## Ethical authority and local-market actions

- Verify business name, address, phone, website, and service areas against owner-approved records before changing listings or structured data.
- The owner can review Google Business Profile and Bing Places accuracy, keep LinkedIn company information consistent, and request genuine customer reviews without incentives or scripting.
- Prefer useful case studies with permission and verifiable outcomes, relevant partner contributions, and original operational insights. Do not purchase spam links, create fake listings/reviews, or submit third-party profiles without authorization.
- Do not create city doorway pages or claim offices where none exist. Create a location page only for a genuine service area with unique helpful information.

## Completion status

- **Verified in production baseline:** sitemap validity/25 listed URLs/200 responses; canonical migrated article included and legacy path excluded; exact old path redirects from www and non-www directly with 301; destination 200 and self-canonical; robots file references canonical sitemap.
- **Implemented locally, not deployed:** static public/admin routes are routed through the existing metadata handler; administrative route metadata uses noindex; article pages receive `og:type=article`; analytics consent prompt no longer appears automatically and optional analytics remain off absent an explicit choice.
- **Not completed or not verifiable:** full SSR/SSG content rendering, analytics/search-data analysis, Hostinger recovery, full historical URL map, full link crawl, page-by-page schema review, field/lab performance measurements, and account-level conversion event verification.
