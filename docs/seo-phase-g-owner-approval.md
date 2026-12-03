# NearGrow Ads SEO Phase G — Owner Approval Report

**Prepared:** 2026-12-03
**Status:** Owner-approved implementation is in the worktree and awaiting validation/deployment. No production CMS write, account-level Google action, or production deployment has been completed.

## Executive decision

The highest-value recovery is `/how-to-run-google-meta-ads-guide`: Search Console recorded 9 clicks and 1,884 impressions in the six-month evidence window, but the live route is a 404 and no historical article copy was found. An original, source-managed article and a direct permanent redirect to `/blog/how-to-run-google-meta-ads-guide` are now prepared in the worktree. The article has not yet been verified in the production CMS or deployed.

The archived `/google-ads-boost` page is a paid Google Ads package, so its intent is equivalent to the current `/services/google-ads` service. Recommend a direct permanent redirect to that page; do not restore the old offer, prices, credits, or performance guarantees.

For the remaining paths, the old content and query-to-page details are not sufficient to assert exact equivalence. Keep `/gmb-optimization-bihar` and `/store` at 404 pending owner evidence. The owner confirmed India-wide service coverage and approved direct redirects for `/gmb-optimization` and `/gmb-services-across-india` to the current Google Business Profile service.

The approved article and redirect rules are prepared in code. The approved service-page source copy and SEO metadata are also updated. Existing CMS-managed short descriptions and deliverables still take precedence for those specific visible fields; no production CMS record was edited. No production result is claimed until deployment and HTTP/HTML verification complete.

## Evidence reviewed

### Historical content and route checks

- Current production checks on 2026-12-03: all six requested historical URLs return HTTP 404. The replacement pages `/services/google-ads`, `/services/google-business-profile`, `/services/local-seo`, `/catalogue`, and `/gmb-audit` return HTTP 200.
- Git history and tracked blog seed data contain no article matching `how-to-run-google-meta-ads-guide` and no recoverable copies for the requested old routes. The seed `data/blog-posts.json` has no such article.
- Internet Archive CDX searches returned no matching HTML snapshots for the Google/Meta guide, `/gmb-optimization`, `/gmb-optimization-bihar`, `/gmb-services-across-india`, or `/store`.
- The Archive does have a `200` HTML snapshot of `/google-ads-boost` from 2026-03-18. It describes a commercial Google Ads management package. The archived offer also makes unverified claims about clicks, ROAS, a platform credit, a refund, launch times, and a promotional price. These are historical evidence only and must not be copied into new content or represented as current offers.
- The production CMS could not be inspected in an authenticated owner session during this review. The current public Blog Management and service-page content, repository seed data, and archived public copy were inspected; no private CMS records were accessed.

### Search Console evidence

The Phase F owner-authorized report covered the six months through 2026-11-29. These are Search Console impressions, not estimated market search volume:

| Landing URL | Clicks | Impressions | CTR | Avg. position | Current response |
|---|---:|---:|---:|---:|---|
| `/how-to-run-google-meta-ads-guide` | 9 | 1,884 | 0.48% | 12.4 | 404 |
| `/gmb-optimization` | 6 | 496 | 1.21% | 29.1 | 404 |
| `/store` | 5 | 422 | 1.18% | 7.3 | 404 |
| `/google-ads-boost` | 2 | 99 | 2.02% | 7.3 | 404 |
| `/gmb-optimization-bihar` | 2 | 62 | 3.23% | 8.8 | 404 |
| `/gmb-services-across-india` | No six-month row retained; latest 28-day result was 0 clicks / 2 impressions / position 8.5 | — | — | — | 404 |

For the latest retained 28-day report (2026-11-02–2026-11-29), the Ads guide had 3 clicks / 302 impressions / 0.99% CTR / position 15.5; `/google-ads-boost` had 1 / 8 / 12.50% / 12.1; `/gmb-optimization` had 3 / 66 / 4.55% / 19.8; `/gmb-optimization-bihar` had 0 / 7 / 0% / 7.0; and `/store` had 0 / 1 / 0% / 11.0. These 28-day figures are separate from, and must not be added to, the six-month totals.

The 28-day query rows included “how to run google ads and meta ads” (1 click / 8 impressions / position 7.1), “gmb services in madhya pradesh” (13 impressions / position 12.7), “gmb marketing agency” (2 impressions / position 27), and “gmb optimization services delhi” (3 impressions / position 23). The retained query and landing-page tables are separate summaries; they do not prove these specific queries mapped to these historical URLs.

Commercial query evidence remains sparse. For website development, performance marketing, social media marketing, content marketing, consultation, and AI automation, no defensible demand estimate is available from the retained report. Lack of a query in a limited top-rows API result is not proof of zero demand or zero visibility. Use Search Console impressions only as observed NearGrow Ads property visibility.

### Replacement-page equivalence

| Old path | Relevant current page | Evidence-based disposition |
|---|---|---|
| `/how-to-run-google-meta-ads-guide` | `/blog/how-to-run-google-meta-ads-guide` | No original page located. An original, source-cited replacement and direct 301 are prepared in code. |
| `/google-ads-boost` | `/services/google-ads` | Archive describes a paid Google Ads campaign-management package. Current page describes Google Ads account setup, conversion tracking, query management, and landing-page recommendations. Owner-approved direct 301; archived offer claims are retired. |
| `/gmb-optimization` | `/services/google-business-profile` | Strong semantic match: the old slug is a Google Business Profile optimization service, and the current page offers profile management/optimization. Owner-approved direct 301. |
| `/gmb-services-across-india` | `/services/google-business-profile` | Similar service intent; owner confirmed India-wide service coverage and approved a direct 301. A service-area claim is not an office-location claim. |
| `/gmb-optimization-bihar` | No confirmed Bihar-specific replacement | Keep 404 unless the owner verifies the original offer or confirms an equivalent, genuinely available service. Do not claim a Bihar office or create a thin duplicate location page. |
| `/store` | `/catalogue` | The current Catalogue sells published marketing-service packages. No historic store snapshot or content establishes that it served the same purpose. Keep 404 pending owner/archive evidence; do not redirect only to remove a 404. |

The GSC historic row for `/gmb-services-across-india` is limited and not a zero-impressions conclusion. The supplied 28-day window has only 2 impressions. No automatic homepage redirects are proposed.

Approved permanent redirects:

| Source path | Permanent destination | Approval condition |
|---|---|---|
| `/how-to-run-google-meta-ads-guide` | `https://www.neargrowads.com/blog/how-to-run-google-meta-ads-guide` | Owner-approved original guide recovery. |
| `/google-ads-boost` | `https://www.neargrowads.com/services/google-ads` | Owner-approved mapping of the archived paid Google Ads service; retire historic promotional claims. |
| `/gmb-optimization` | `https://www.neargrowads.com/services/google-business-profile` | Owner-approved mapping to the current GBP management service. |
| `/gmb-services-across-india` | `https://www.neargrowads.com/services/google-business-profile` | Owner confirmed India-wide service coverage. |
| `/gmb-optimization-bihar` | No redirect proposed | Keep 404 unless the owner provides evidence of an equivalent, available service. |
| `/store` | No redirect proposed | Keep 404 unless the owner provides evidence that its purpose matches the current Catalogue. |

Each approved redirect is an exact Vercel 301 path rule placed before the generic apex-host redirect. No catch-all is added. Verify both apex and www requests go directly to the destination and preserve query parameters.

## Approved article and redirect implementation

### Blog Management fields

- **Slug:** `how-to-run-google-meta-ads-guide`
- **Canonical:** `https://www.neargrowads.com/blog/how-to-run-google-meta-ads-guide`
- **SEO title:** `Google Ads vs Meta Ads: A Practical Small-Business Guide | NearGrow Ads`
- **Meta description:** `Compare Google Ads and Meta Ads, choose a campaign objective, plan a controlled budget, reach a relevant audience, and measure genuine enquiries.`
- **Excerpt:** `A practical guide to comparing Google Ads and Meta Ads, planning a controlled campaign, measuring real enquiries, and choosing a channel that fits your business.`
- **Category:** `Google Ads`
- **Related service:** `google-ads`
- **Suggested read time:** `8 min read`

### Configured permanent redirect

This exact path redirect is configured in `vercel.json`, above the generic non-www host redirect:

```json
{
  "source": "/how-to-run-google-meta-ads-guide",
  "destination": "https://www.neargrowads.com/blog/how-to-run-google-meta-ads-guide",
  "statusCode": 301
}
```

The path rule serves both www and non-www old hosts directly to the final canonical URL, avoiding an apex-to-www-to-blog chain. Preserve incoming query parameters (for example UTMs) and verify with an actual HTTP request after deployment. The canonical blog post is the only indexable copy; the old root path is a redirect and must not be added to the sitemap.

### Original article draft

# Google Ads vs Meta Ads: How Small Businesses Can Choose

Google Ads and Meta Ads can both help a business reach potential customers, but they begin from different signals. Google Search ads can meet people while they are actively looking for a product or service. Meta ads can introduce a business to people as they use Facebook, Instagram, Messenger, and related placements.

Neither platform is automatically the right choice, and neither guarantees enquiries or sales. Start with the customer action you need, the audience you can serve, the creative and landing page you can provide, and the amount you can afford to test.

## How Google Ads works

Google Ads is a campaign platform with several campaign types and placements. A Search campaign can show an ad in response to a relevant search, while other campaign types can reach people across different Google properties and partner inventory. In Search, an ad auction determines eligibility and relative placement. Google says Ad Rank considers factors including the bid, ad and landing-page quality, auction competitiveness, search context, and expected impact of assets. A larger bid alone does not determine every result.

This makes Google Search useful to test when customers already use specific terms to find a solution. It also means the campaign needs relevant keywords and settings, a clear offer, a useful landing page, and conversion measurement. A click is a visit, not proof of a qualified lead.

Google Ads campaign objectives can guide setup toward outcomes such as sales, leads, or website traffic. The campaign type then affects where ads can appear and which controls are available. Choose the objective and campaign type based on the action the business can actually complete and measure, not on the label that sounds most ambitious.

## How Meta Ads works

Meta ads can reach people across placements such as Facebook and Instagram feeds, Reels, Messenger, and other supported inventory. Rather than relying only on a person typing a service query at that moment, advertisers can define an audience and use creative to earn attention while people browse.

Meta’s campaign objectives include options such as awareness, traffic, engagement, leads, app promotion, and sales. The objective tells the delivery system what kind of action the campaign is designed to pursue. The ad auction considers more than the highest bid; audience relevance, campaign objective, budget, duration, and creative all matter.

Meta can be worth testing when the business has a visual or demonstrable offer, a clear audience, useful creative, and a follow-up process for leads or messages. Audience definitions and available placements change over time, so use the controls shown in the current Ads Manager and follow Meta’s advertising and data policies.

## Google Ads and Meta Ads compared

| Planning question | Google Ads | Meta Ads |
|---|---|---|
| Typical starting signal | A search, intent, or interaction that matches the campaign type | Audience, context, creative, and the campaign objective |
| Useful test when | People already search for the specific product or service | The business can introduce a relevant offer to a defined audience |
| Creative emphasis | Match search language and the destination page; formats vary by campaign type | Visual or written creative suited to the selected placement and audience |
| Main planning risk | Paying for irrelevant searches or sending visitors to a weak page | Broad or poorly matched creative, audience, or follow-up |
| Measurement focus | Relevant conversions and their value, not just clicks | Leads, sales, messages, or other actions that match the chosen objective |

This is a planning comparison, not a promise that one platform always performs better. Actual delivery depends on the campaign, competition, audience, creative, market, measurement setup, and business offer.

## Choose the campaign objective first

Write down one primary business action before building a campaign. Examples include a qualified enquiry, a completed purchase, a booked consultation, or an attended appointment. Decide what makes an enquiry qualified, who will respond, and how the business will know whether the action happened.

For a Google Search test, a specific, high-intent service may be a better starting point than a broad “grow my business” message. For Meta, an awareness or engagement objective may suit early discovery, while lead or sales objectives need a credible destination and a process to handle those responses. The platform’s objective cannot compensate for an unclear offer or a slow response to real enquiries.

## Select an audience you can actually serve

Begin with the business’s real service area, customer type, eligibility requirements, and capacity. For Google, review search terms, campaign location settings, language, and relevant exclusions. For Meta, select appropriate audience and placement settings, then ensure the creative speaks to the intended customer.

Avoid targeting based on sensitive personal information or making claims about a person’s protected traits. Do not advertise in a location the business cannot serve. For a service-area business, distinguish the areas where customers are served from places where the company has an office.

## Plan the budget without guessing

Set a maximum test amount the business can afford to spend, a test period, and a rule for reviewing results before launch. Include creative, landing-page, and lead-follow-up work in the plan; media spend is only one part of campaign cost.

Google Ads uses campaign budget settings such as an average daily budget. Meta offers daily and lifetime budget options. Platform delivery and spending behavior can vary according to current settings and policies, so review the live account controls and billing guidance before launch. Do not treat a platform recommendation as a commitment to spend, and do not assume a small budget will produce a predictable number of leads.

Check results against the total approved budget and the quality of enquiries. If the test has not collected enough reliable conversion information, record that limitation rather than declaring a winner from a few clicks.

## Set up conversion tracking before judging results

Choose the actions that matter: for example, an enquiry form that was successfully submitted, a completed booking, or a verified purchase. Make sure a “lead” event is not triggered by a form open, button click, validation error, duplicate callback, or failed submission.

Use the platform’s current tag or analytics integration guidance, test the event, and compare the reporting with business records. Document the event definition, consent behavior, attribution window, and reporting time zone. Collect only data the business is authorized to use, honor the site’s consent choices, and avoid sending personal form details to analytics tags.

Treat clicks, reach, and impressions as delivery indicators. They are not equivalent to qualified prospects, revenue, or profit. A CRM record and an attributed platform conversion can differ because of consent, browser limitations, duplicate events, timing, attribution rules, or incomplete follow-up.

## Common campaign mistakes

1. **Choosing an objective before defining the business outcome.** Decide what a meaningful result is and who will handle it.
2. **Using one generic message for every audience.** Match the ad to a real customer need and the page that answers it.
3. **Sending paid traffic to an unrelated or weak destination.** Keep the promise, page heading, offer, and next step consistent.
4. **Changing too many settings at once.** Record changes and allow enough time and data to learn what changed; avoid claiming statistical certainty from small samples.
5. **Ignoring irrelevant searches or poor-quality leads.** Review search terms and lead quality, then make careful exclusions and adjustments.
6. **Counting every click as a conversion.** Measure successful outcomes and deduplicate events.
7. **Setting an uncapped budget or using borrowed “industry average” spend.** Define the total amount and review account billing controls before launch.
8. **Using unsupported claims or incentives.** Verify every price, result, testimonial, and promotion before it appears in an ad.
9. **Ignoring consent and platform policies.** Review current Google and Meta policies and the site’s consent configuration before activating tracking.

## Which platform should a small business test?

- **Consider Google Search first** when people already search for the service, the business can identify relevant search terms, and a focused page explains the offer.
- **Consider Meta first** when the business can create relevant visual or educational content, knows whom it can serve, and has a clear path for messages, forms, or purchases.
- **Test both only when** the business has enough budget, distinct creative and landing experiences, and measurement capacity to interpret each channel separately.
- **Prioritize the foundation first** when the offer, service area, website, follow-up, or conversion tracking is not ready. Paying for more visits will not fix those gaps.

The answer can change by product, season, location, sales cycle, and available creative. Compare like-for-like test periods and evaluate qualified outcomes, not only platform-reported engagement.

## When professional campaign management can help

Professional help can be useful when an account has multiple products or markets, tracking is unclear, search terms need regular review, landing pages need work, or the team cannot maintain campaign changes and reporting. Before hiring, ask who owns the ad account, who pays media spend, how changes are approved, what counts as a lead, what is included in the management scope, and how results will be reported. Keep business access and billing under the business owner’s control.

NearGrow Ads’ current public Google Ads service describes campaign/account setup, conversion tracking, query and negative-keyword review, and landing-page recommendations. See [Google Ads & Paid Advertising](/services/google-ads) or [request a marketing consultation](/services/marketing-consultation) to discuss fit. The public service list does not establish that Meta paid campaign management is currently offered; confirm that scope before engaging.

## Frequently asked questions

### Is Google Ads better than Meta Ads?

Not for every business. Google Search can meet existing search intent; Meta can introduce an offer to people while they use its platforms. Compare them against the business’s goal, audience, creative, service area, and measurement capability.

### How much should a small business spend?

There is no universal safe or effective amount. Set a maximum the business can afford, review the platforms’ current budget controls, and choose a test that can be assessed without assuming a fixed number of leads.

### Can an ad platform guarantee sales or a return on ad spend?

No campaign setup can guarantee a particular sales result or return. Outcomes depend on the offer, market, competition, audience, page, follow-up, and measurement as well as campaign settings.

### Should both platforms run at the same time?

Only if the business can fund, measure, and follow up on each test separately. Otherwise, start with the channel most closely aligned with customer behavior and business readiness.

### Does a click mean the tracking works?

No. Confirm that the intended action is recorded once after it succeeds, then compare aggregate analytics reporting with business records while accounting for consent and attribution differences.

## Sources

- Google Ads, [About campaign objectives](https://support.google.com/google-ads/answer/7450050?hl=en)
- Google Ads, [About Ad Rank and the ad auction](https://support.google.com/google-ads/answer/1722122?hl=en)
- Google Ads, [Set and change an average daily budget](https://support.google.com/google-ads/answer/2375420?hl=en)
- Google Ads, [Set up web conversions](https://support.google.com/google-ads/answer/16560108?hl=en)
- Meta, [Ads overview and business objectives](https://www.facebook.com/business/ads)
- Meta, [Ad objectives](https://www.facebook.com/business/ads/ad-objectives)
- Meta, [How the ad auction works](https://www.facebook.com/business/ads/ad-auction)
- Meta, [Budget and ad scheduling](https://www.facebook.com/business/ads/ad-budget-schedule)

Platform interfaces, objectives, policies, and documentation can change. Recheck the cited official material at publication time.

## Existing advertising-history article review

The existing canonical article remains `/blog/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen`; preserve its current URL, canonical, and working old-path redirect. Its six-month Search Console rows included “who invented ads” (565 impressions, zero clicks, position 7.4) and “who made ads” (292 impressions, zero clicks, position 7.3). The canonical URL was reported indexed with a self-referencing Google/user canonical and a 2026-11-30 crawl. Do not repeat metadata edits while the recent redirect is being processed.

The article addresses informational intent, but needs a citation-quality review before future factual edits: its visible body cites secondary sources such as Wikipedia, Testbook, G2, Feedough, and Swaay without source links for several historical superlatives. The “world’s first,” first newspaper advertisement, first TV commercial, and 44% first-banner CTR claims should be checked against primary or authoritative historical sources before they are stated as fact. The current rendered article also contains blank heading/FAQ slots, and its related GBP articles are not the most relevant internal links for this topic. If a later edit is approved, make headings substantive, link naturally to the Google Ads service and the existing Google Ads comparison article, and remove or qualify any claim that cannot be verified. No change is proposed in this approval round.

## Eight published service pages — exact copy proposals

The production pages are SSR-rendered and currently return HTTP 200. Updated source content and metadata are prepared in the worktree, not yet deployed; the live CMS still controls short descriptions and deliverables, which have not been edited. This is not a search-volume claim. The changes clarify the actual offering and avoid guaranteed outcomes. The full public service-page audit and current-page text are in [the Phase B service audit](./seo-phase-b-foundation.md).

| Current page | Proposed SEO title | Proposed meta description | Proposed H1 and opening copy |
|---|---|---|---|
| `/services` (portfolio overview) | `Digital Marketing Services in India \| NearGrow Ads` | `Explore NearGrow Ads services for search visibility, websites, paid advertising, social content, and business workflows. Discuss scope and fit with our team.` | **H1:** `Digital Marketing Services for Your Next Business Goal` **Opening:** `Choose a focused service based on the customers you need to reach, the work your team can support, and the outcomes you can measure. We will clarify scope before recommending a next step.` |
| `/services/google-business-profile` | `Google Business Profile Management \| NearGrow Ads` (keep existing title) | `Manage eligible Google Business Profiles with accurate information, appropriate categories, review-response guidance, and clear reporting for the locations your business serves.` | **H1:** `Google Business Profile Management for Eligible Locations` **Opening:** `Keep profile details useful and consistent with your real business operations. Work can include an audit, approved information updates, category review, review-response guidance, and reporting for locations you are authorized to manage.` |
| `/services/local-seo` | `Local SEO & Multi-Location SEO Services \| NearGrow Ads` | `Improve search visibility in the markets your business genuinely serves with technical SEO, useful local information, accurate listings, and non-duplicative site structure.` | **H1:** `Local SEO for Businesses Serving Defined Markets` **Opening:** `We review the site, service areas, local information, and customer search intent before recommending technical, content, and listing work. Each location page should help a real customer and reflect confirmed operations.` |
| `/services/google-ads` | `Google Ads Management & Campaign Optimization \| NearGrow Ads` | `Plan and manage Google Ads campaigns with account structure, conversion tracking, search-term review, and landing-page recommendations. Budget and outcomes depend on the approved scope and market.` | **H1:** `Google Ads Campaign Management Built Around a Clear Goal` **Opening:** `Start with the business action to measure, the audience and service area you can serve, and a landing page that answers the search. Campaign scope and media budget are agreed before launch.` |
| `/services/social-media-marketing` | `Social Media Marketing Services \| NearGrow Ads` | `Plan consistent social content for Facebook, Instagram, and LinkedIn with an editorial calendar, creative direction, short-form video support, and reviewable reporting.` | **H1:** `A Consistent Social Content Plan for Your Audience` **Opening:** `We organize useful content around your customers’ questions, your team’s capacity, and the platforms that fit your business. Content is planned for review; reach and engagement are not guaranteed.` |
| `/services/website-development` | `Business Website Development \| NearGrow Ads` | `Plan and build responsive business websites with clear service information, technical SEO foundations, enquiry forms, and agreed integrations. Scope is confirmed before implementation.` | **H1:** `Website Development Built Around Your Customers’ Next Step` **Opening:** `We map the pages, information, and contact paths customers need, then implement and test the agreed experience across screen sizes. Performance depends on hosting, media, integrations, and real usage conditions.` |
| `/services/seo-content-marketing` | `SEO & Content Marketing Services \| NearGrow Ads` | `Research search intent, improve page structure, prepare useful content briefs, and strengthen internal links. Track search visibility without promising specific rankings.` | **H1:** `Useful SEO Content Aligned With Real Search Intent` **Opening:** `We connect a page to a clear audience question, verify claims, and make the next useful step easy to find. Search Console evidence guides review; rankings and traffic are not guaranteed.` |
| `/services/ai-automation` | `AI Automation & Business Systems \| NearGrow Ads` (keep service name) | `Plan practical business workflows for enquiry capture, routing, notifications, and repetitive administration, with agreed safeguards, ownership, and handover.` | **H1:** `Practical Automation for Repetitive Business Work` **Opening:** `We identify a bounded workflow, its inputs and exceptions, and the people responsible for it before choosing automation. Each delivery includes agreed testing, safeguards, and handover; results depend on the connected systems and process.` |
| `/services/marketing-consultation` | `Marketing Consultation & Growth Strategy \| NearGrow Ads` (keep service name) | `Review your website, channels, measurement, and current constraints with a marketing consultation that prioritizes practical next steps without promising a return.` | **H1:** `A Clearer Plan for Your Marketing Decisions` **Opening:** `Bring your business goal, current channels, and known constraints. We will review the available evidence, identify gaps, and outline options you can evaluate before committing to implementation.` |

For consistency, choose the eight service pages after the portfolio row above; `/services` is an overview, not an additional service. The proposed titles/descriptions are conservative editorial copy, not verified demand data. Ask the owner to confirm current service areas, current ad-management scope, and any implementation commitments before publication.

### Exact FAQ and implementation-copy proposals

These are proposed CMS/static page-copy changes, not claims about current CMS editability. Retain the existing audience, problem, deliverable, process, and FAQ sections where accurate; add or replace only the following after owner review. Existing public service data notes that long-form service copy is code-managed, so if a requested field is not editable in Blog/Page Content Management, do not add a new CMS field or database migration for this phase.

| Page | Proposed implementation/deliverable clarification | Proposed FAQ |
|---|---|---|
| Google Business Profile | Replace the weekly/geo-tagged-photo line with: “Review profile details and categories against information approved by the business. Prepare accurate, genuine photos and customer updates when they are useful and available; follow current Google Business Profile rules.” | **Can you work in every city in India?** “We confirm the business’s eligible locations and service areas before agreeing on scope. We do not claim an office or local presence where none has been verified.” |
| Local SEO | Add to the process: “Confirm which locations and markets the business genuinely serves; review existing pages and listings; prioritize technical, content, and internal-link updates; measure changes in Search Console.” | **Do you create a separate page for every city?** “Only when there is a real customer need and distinct, useful information for that location. We do not recommend pages that only replace one place name with another.” |
| Google Ads | Add to the deliverables: “Agree the primary conversion definition, approved media-spend cap, account ownership, and lead-quality review before launch.” | **Can you guarantee a number of leads or a return?** “No. Results depend on the offer, market, competition, budget, page, and follow-up. We agree what will be measured and report observed results without guaranteeing a number.” |
| Social Media Marketing | Add to the process: “Confirm audience, content pillars, available source material, approval owner, publishing cadence, and the engagement measures relevant to the brief.” | **Do you guarantee follower growth or enquiries?** “No. We plan and produce the agreed content and review available platform metrics; audience response and business enquiries are not guaranteed.” |
| Website Development | Replace “Core Web Vitals compliance targeting sub-2-second load times” with: “Optimize representative pages for responsive behavior and Core Web Vitals, then test in documented conditions. Results can vary with hosting, media, scripts, integrations, device, and network.” | **Do you guarantee a particular speed score?** “No. We can agree on test pages and conditions, optimize the implementation, and share measured results. Scores vary across tools and real-user conditions.” |
| SEO & Content Marketing | Replace “content that earns sustainable organic search rankings” with: “content planned around user intent, technical foundations, and evidence from search reporting; rankings and traffic are not guaranteed.” | **How soon will rankings improve?** “There is no reliable fixed timeline. Search changes depend on competition, site history, technical condition, content usefulness, and how search engines process updates.” |
| AI Automation | Add to the process: “Map the current workflow, exceptions, data access, human review, failure alert, owner, and rollback path before implementation.” | **Will automation replace a person or run without oversight?** “Not by default. We scope a specific workflow and its safeguards with the business. Human review, escalation, and ownership are agreed before an automation is used.” |
| Marketing Consultation | Add to the deliverable: “A prioritized written next-step list that separates confirmed evidence, assumptions, dependencies, and decisions for the owner.” | **Does a consultation guarantee growth or return?** “No. It provides an evidence-based review and options to consider; execution and results depend on the business, market, and chosen actions.” |

### Required on-page accuracy checks before publishing service edits

- The live Google Business Profile page currently says its approach includes “geo-tagged” photo uploads and weekly updates, and links profile/ranking outcomes to review velocity. Do not assert that these practices are ranking signals without current authoritative support; use the neutral profile-accuracy wording proposed above.
- Public Google Ads and GBP pages display quantified case-study claims (including percentages and inquiry/visibility changes). No source dataset or client approval for those figures was located in the accessible repository. Keep them unchanged only if the owner confirms source records, period, denominator, attribution, and permission; otherwise remove or qualify them in a separately approved edit.
- The website-development copy includes a sub-two-second target and “Core Web Vitals compliance” language. Keep a target distinct from a guaranteed delivered result; validate representative routes and conditions before using measured results.
- Remove absolute or time-bound performance promises, and do not add prices, certifications, testimonials, office locations, or guaranteed returns without evidence and owner confirmation.
- Keep the premium design, SSR structure, existing canonical URLs, and light/dark theme. The text proposals do not request visual redesign or new location pages.

## Search Console sitemap and indexing owner actions

Phase F’s read-only Search Console Sitemap API showed five submissions. The canonical `https://www.neargrowads.com/sitemap.xml` entry was submitted 2026-11-06 and downloaded 2026-12-02, with 0 reported errors and warnings but `0 indexed / 25 submitted`. A non-www sitemap entry had `0 indexed / 66 submitted` and was last downloaded 2026-04-12. Additional non-www records included pending `/refund-policy.xml` (1 error), `/refund-policy` (2 errors), and `/your-local-business-deserves-to-actually-get-found-heres-how` (2 errors). The current public 25-URL sitemap responds successfully and lists the canonical advertising-history blog URL, not its redirected root URL.

This is not evidence that every sitemap URL is unindexed: URL Inspection separately reported the homepage, major service pages, `/blog`, `/contact`, and the canonical advertising-history page as submitted/indexed with matching canonicals. The latter was last crawled 2026-11-30. Conversely, `/gmb-audit` currently returns 200, appears in the public sitemap, and has Search Console traffic, while its URL Inspection result said “URL is unknown to Google.” Treat that as a property/reporting discrepancy to investigate, not proof the page is absent from Google.

**Owner steps in Search Console (read-only review first):**

1. Select the `sc-domain:neargrowads.com` property and open **Indexing → Sitemaps**.
2. Confirm `https://www.neargrowads.com/sitemap.xml` is the current sitemap and inspect its fetch history and coverage. Do not remove it merely because the aggregate API reports zero indexed items.
3. Review the old non-www entries and error rows. Confirm the apex URLs redirect to the www canonical host and that `refund-policy.xml`, `/refund-policy`, and `/your-local-business-deserves-to-actually-get-found-heres-how` are not intended current sitemap resources.
4. If obsolete entries are confirmed, remove only those stale submissions from Search Console. Do not delete the live public sitemap or remove current public URLs from the sitemap. Re-submit the current www sitemap only if the current submission is missing or needs a corrected fetch.
5. Use **URL Inspection** on `/gmb-audit` and compare the inspected URL, canonical property, last crawl, and live test result. Check that the selected property and exact HTTPS/www URL are consistent. Request indexing only if the page is important, technically eligible, and its live canonical/content are correct.

**Prioritized URL Inspection list:** (1) `/gmb-audit` to resolve the 200/traffic versus “unknown” discrepancy; (2) `/blog/how-to-run-google-meta-ads-guide` after deployment and sitemap inclusion; (3) `/services/google-ads`, `/services/google-business-profile`, and `/services/local-seo` after deployed content changes; (4) the canonical advertising-history URL on a normal follow-up crawl, not repeated immediate requests. Inspect redirect destinations, not the old redirect sources. Manual indexing requests do not guarantee indexing.

No Google permissions were expanded, and no sitemap/account writes or indexing requests were made.

## Suggested 30/60/90-day sequence

| Timing | Approved work | Measurement/business purpose |
|---|---|---|
| Days 1–30 | Recover the highest-impression guide if approved; implement only owner-approved exact-equivalence redirects; inspect and remove stale sitemap submissions only after owner verification; resolve the `/gmb-audit` inspection discrepancy. | Restore relevant historical entry points; avoid mismatched redirects; establish correct sitemap/inspection baselines. |
| Days 31–60 | Apply approved service copy edits; validate claims and customer permissions for current case studies; review Search Console page/query pairs for the affected canonical pages. | Clarify genuine scope and improve relevance for commercial visitors; distinguish actual impressions from broader market demand. |
| Days 61–90 | Compare equivalent 28/90-day search windows, qualified CRM aggregates, and GA4 events; check article and redirect indexing once after Google has had time to recrawl. | Keep, refine, or roll back only changes supported by relevant clicks and qualified enquiries; no ranking or acquisition guarantee. |

## GA4 conversion verification

For 2026-11-02 through 2026-11-29, GA4 reported 0 `generate_lead` events/key events while the owner-only Supabase aggregate endpoint returned 1 lead record. These are separate counts, use potentially different time zones and attribution, and do not establish which channel produced the CRM lead.

The source implementation fires `generate_lead` only after the server confirms the submission and after accepted analytics consent; it deduplicates successful submission IDs in the page session. Rejected consent, a failure before a successful server response, tag/trigger configuration, browser blocking, event reporting delay, or a difference between the CRM date window and GA4 property timezone can explain a discrepancy. The production integration showed zero reported events; it did not establish which of these causes occurred.

**Owner verification steps:**

1. In GA4 Admin → **Data display → Events**, check whether the exact event name `generate_lead` has been received and whether it is marked as a key event. Do not mark generic CTA clicks as lead conversions.
2. If an event has never appeared, review the existing GTM/GA4 event tag and trigger. Verify it listens for the application’s successful `generate_lead` data-layer event, not button clicks or failed form submits. Confirm the GA4 Measurement ID/property is correct and that no duplicate tags fire.
3. With the owner’s approval, run one genuine, consented test enquiry through a test-appropriate process; do not create a fake production lead. Confirm the server success response, then check GTM Preview/GA4 DebugView and Realtime for one `generate_lead` event without personal form values.
4. If the event is received and is the business’s primary conversion, mark it as a key event in GA4 Admin. Allow reporting/attribution time, then compare aggregate CRM and GA4 totals for aligned date windows while noting time-zone and attribution differences.
5. Preserve rejected-consent behavior. Do not loosen consent requirements or add personal information to analytics events.

## Approval and remaining owner actions

The owner approved the following implementation:

1. **Ads guide:** Add the original article as a published source-managed record at `/blog/how-to-run-google-meta-ads-guide`, then verify its rendering and CMS behavior after deployment.
2. **`/google-ads-boost`:** Direct 301 to `/services/google-ads`; historical promotional claims are not carried forward.
3. **`/gmb-optimization` and `/gmb-services-across-india`:** Direct 301s to `/services/google-business-profile`, based on owner-confirmed India-wide service coverage.
4. **`/gmb-optimization-bihar` and `/store`:** Retain 404; no redirect is configured without evidence of equivalent available content.
5. **Eight service pages:** Approved static page content, SEO titles/descriptions, FAQs, and structured-data descriptions are updated. The published CMS still controls each page's short description and deliverables, so those two fields require an authenticated CMS update before they can be claimed as changed publicly.
6. **Search Console/GA4:** Review stale sitemap submissions and verify `generate_lead` tracking using the owner steps above. No account-level changes, indexing requests, or fake enquiries are included.

## Implementation and verification state

Exact Vercel 301 rules are in the worktree ahead of the generic apex-host redirect. The guide is merged into the existing blog read path as one published article; no migration or duplicate indexable page was added. The existing sitemap reads published blog records, so the guide should be included when deployed; this remains to be verified against production. The old root URL is not a sitemap entry. The existing advertising-history redirect is unchanged.

Production HTTP status and `Location` for www/non-www sources, query-string preservation, redirect-chain count, article initial HTML/status/title/description/canonical/schema, sitemap destination inclusion/source exclusion, service page initial HTML/canonical, and regression/build checks are still pending. Deployment must use the existing `main`/Vercel workflow and only isolated approved changes. The user-interrupted Chrome session prevented authenticated CMS inspection; no CMS edit was attempted.

**No ranking, traffic, indexing, enquiry, or client-acquisition result is guaranteed.**
