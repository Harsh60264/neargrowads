# NearGrow Ads SEO Phase B — Evidence, Service Mapping, and Editorial Plan

## Evidence boundary

At the time of the Phase B audit, the four requested files were not found in the repository:

- `Pages_and_screens_Page_title_and_screen_class.csv`
- `Pages_and_screens_Page_path_and_screen_class.csv`
- `Google_organic_search_traffic_Landing_page_+_query_string.csv`
- `Queries_Organic_Google_Search_query.csv`

No impression, click, CTR, position, organic-conversion, or search-volume figures were available for this Phase B audit. Keyword terms below are candidate topics from the request and current published offerings, not measured demand. Phase F later connected authorized production APIs; its dated observations and the expanded URL recovery evidence are recorded in [the current SEO report](./seo.md).

The eight service URLs below were checked against production HTML: each returned HTTP 200, had a self-referencing canonical, and included its page title, description, H1, service body, and internal links before JavaScript. The earlier Phase A2 production verification also confirmed the 25-URL sitemap and the known permanent redirect. Do not interpret these checks as ranking or Core Web Vitals measurements.

## Published service-page audit

All eight live pages use the same detailed page structure: intended audience, business challenge, deliverables, implementation method, realistic-expectations copy, FAQs, consultation form, and complementary service links. Each contains three contextual service links in addition to the shared site navigation. The shared navigation/footer and the service cards give internal links, but the service breadcrumbs, the main consultation CTA, and the case-study CTA were buttons without crawlable destinations; this release changes those navigational controls to anchors while preserving their client-side behavior.

| Canonical page | Live title and meta description | Live H1 and visible content | Intent and target keyword hypothesis | Contextual links / CTA / case study | Gaps and cautions |
|---|---|---|---|---|---|
| `/services/google-business-profile` | **Google Business Profile Management \| NearGrow Ads** — “Manage and optimize Google Business Profiles for single- and multi-location brands so customers can discover accurate, useful business information in the markets you serve.” | “Make Every Business Location Easier to Discover.” Audience, profile accuracy, profile audit, updates, review guidance, reporting, FAQs. | Commercial local-discovery intent. Primary: Google Business Profile management. Support: Google Business Profile optimization, Google Maps visibility, multi-location profile management. | Links: Local SEO, Website Development, Google Ads. Consultation form and WhatsApp. Published case-study panel is present. | H1 is benefit-led rather than service-named. The service title and description are explicit. Verify the case-study metrics and all quantified outcomes with the owner before promoting them further. |
| `/services/local-seo` | **SEO & International Search \| NearGrow Ads** — “Build organic visibility across international markets and multiple locations through technical SEO, market research, localized content, and scalable site architecture.” | “Build Search Visibility Across Markets and Locations.” Audience, market/site architecture, localization, technical SEO, deliverables, FAQs. | Commercial/informational. Primary: Local SEO services. Support: multi-location SEO, international SEO, technical SEO, localized content. | Links: Google Business Profile, SEO & Content Marketing, Website Development. Consultation form and WhatsApp. | The live title says “SEO & International Search,” not “Local SEO.” Phase F found historical `/local-seo` impressions but it currently returns 404; review the restored URL and canonical service page’s query evidence before any title change. No city pages are recommended. |
| `/services/google-ads` | **Google Ads & Paid Advertising \| NearGrow Ads** — “Measurable, transparent search and performance advertising campaigns designed to generate qualified business leads without budget waste.” | “Turn High-Intent Search Queries Into Qualified Inquiries.” Audience, campaign/account setup, conversion tracking, landing-page recommendations, query refinement, FAQs. | Commercial. Primary: Google Ads management services. Support: PPC agency, performance marketing, Google advertising, lead generation. | Links: Google Business Profile, SEO & Content Marketing, Website Development. Consultation form and WhatsApp. Published case-study panel is present. | The title and description are relevant. Verify the case-study metrics and performance claims before reusing them in new content. |
| `/services/social-media-marketing` | **Social Media Marketing \| NearGrow Ads** — “Cohesive content strategy, authentic brand storytelling, short-form reels, and community engagement on Instagram, LinkedIn, and Facebook.” | “Build an Authentic Brand People Recognize and Remember.” Audience, content strategy, carousels, reels, profile optimization, FAQs. | Commercial. Primary: Social media marketing agency/services. Support: social media management, Instagram marketing, social media content creation. | Links: Website Development, Google Ads, Marketing Consultation. Consultation form and WhatsApp. | Social content creation is supported by the listed deliverables. A separate branding-agency target is not assigned because no standalone branding service is published. |
| `/services/website-development` | **Website Development \| NearGrow Ads** — “Fast, mobile-responsive, conversion-focused websites engineered with modern React, Next.js, clean typography, and technical SEO foundations.” | “A Fast, Trustworthy Website Engineered to Convert Visitors.” Audience, responsive development, UX, technical SEO, forms and integrations, FAQs. | Commercial. Primary: Website development company in India. Support: website designing services, business website development, custom website development. | Links: Local SEO, Google Ads, AI Automation. Consultation form and WhatsApp. Published case-study panel is present. | E-commerce website development is not clearly described in the published deliverables; do not target that group until the offer is confirmed. Verify case-study and performance claims. |
| `/services/seo-content-marketing` | **SEO & Content Marketing \| NearGrow Ads** — “In-depth search research, on-page optimization, and authoritative educational content that earns sustainable organic search rankings.” | “Earn Consistent Organic Traffic Through Authoritative Content.” Audience, search-intent research, content briefs, internal linking, technical SEO, FAQs. | Commercial/informational. Primary: SEO and content marketing services. Support: SEO content strategy, educational content, topical authority. | Links: Local SEO, Google Ads, AI Automation. Consultation form and WhatsApp. | “Earns sustainable organic search rankings” is existing published copy, not a measured result. No ranking promise is added. |
| `/services/ai-automation` | **AI Automation & Business Systems \| NearGrow Ads** — “Practical, reliable automation workflows for lead capture, CRM routing, instant inquiry notifications, and repetitive administrative tasks.” | “Eliminate Repetitive Work and Respond to Inquiries Instantly.” Audience, lead capture/routing, workflow safeguards, documentation, FAQs. | Commercial. Primary: AI automation services for businesses. Support: lead workflow automation, CRM routing, inquiry notifications. | Links: Website Development, Google Ads, Marketing Consultation. Consultation form and WhatsApp. | Existing copy contains quantified response-time and time-saved statements; owner substantiation is needed before those figures are emphasized in new material. |
| `/services/marketing-consultation` | **Marketing Consultation & Growth Strategy \| NearGrow Ads** — “Honest, experienced strategic advisory to audit your current digital footprint, diagnose acquisition bottlenecks, and prioritize high-ROI initiatives.” | “Gain Clarity on Where to Invest Your Marketing Capital.” Audience, digital audit, channel suitability, roadmap, consultation FAQs. | Commercial investigation. Primary: marketing consultation and growth strategy. Support: digital marketing consultation, channel planning, marketing audit. | Links: Google Business Profile, Local SEO, Google Ads. Consultation form and WhatsApp. | “High-ROI” appears in existing metadata; it is not an evidenced performance guarantee. Do not add quantified return claims. |

### Shared structured data and CMS notes

- Production currently has global Organization and WebSite JSON-LD. Page-level Service, BreadcrumbList, and FAQPage data were absent from the audited service HTML.
- This release adds page-level schema using the published service title and description, the canonical route, the shared `#organization` identifier, India as the service area, and the FAQ content already rendered by the page. It does not add LocalBusiness locations, ratings, certifications, or review claims.
- The FAQ answers are existing service-page content, not generated claims. FAQPage markup is included only when complete question/answer pairs exist.
- Public service titles, summaries, CTAs, and deliverables are published CMS fields and are loaded per request. Longer audience, approach, expectations, and FAQ copy currently comes from `src/data/servicesData.ts`; it is not all editable through the service CMS. No database/schema changes or CMS writes were made.
- Published content is filtered before SSR; the server does not include draft service records. A service route without a current published record now resolves as not found rather than inheriting indexable metadata from a static fallback.
- Existing quantified case-study and service-outcome claims require owner verification. No new figures, guarantees, pricing, credentials, or locations were introduced.

## Keyword-to-page map

Each group has one canonical target. Assignments are based on the published service inventory and the candidate terms in the request only.

| Candidate keyword group | Canonical target | Scope |
|---|---|---|
| Digital marketing agency/company in India; online marketing agency; business marketing services; digital marketing services for small businesses | `/services` | Broad service portfolio. Keep the homepage focused on the NearGrow Ads brand and avoid creating a second generic agency landing page. |
| Website development company in India; website designing services; business website development; custom website development | `/services/website-development` | E-commerce website development remains unassigned pending confirmation of the offer. |
| Google Ads management; PPC agency in India; performance marketing agency; Google advertising agency; lead generation services | `/services/google-ads` | Lead-generation language is limited to the published paid-campaign and inquiry-measurement scope. |
| Social media marketing agency; social media management; Instagram marketing; social media content creation | `/services/social-media-marketing` | Branding is not mapped to a separate page; only the published social content/storytelling scope is supported. |
| Local SEO services; multi-location SEO; technical/local search architecture | `/services/local-seo` | Prefer one page for the service; do not create city doorway pages. |
| Google Business Profile optimization/management; Google Maps visibility; Google My Business management | `/services/google-business-profile` | “Google My Business” is the legacy term for the same profile service, not a separate URL. |
| SEO content marketing; search-intent content briefs; topical authority | `/services/seo-content-marketing` | Distinct from social media content creation. |
| AI automation; lead capture and CRM workflow automation | `/services/ai-automation` | Use only for workflows actually offered and scoped to the customer. |
| Marketing consultation; growth strategy; marketing audit | `/services/marketing-consultation` | Advisory intent, not a claim of guaranteed growth. |

### Phase F observed-query overlay

The six-month Search Console report associates the informational queries below with the old advertising-history root URL, which now redirects. The canonical destination remains the relevant page assignment; wait for its own query/page rows before changing its body or URL.

| Observed query | Six-month impressions / clicks / average position | Canonical page assignment | Intent / action |
|---|---:|---|---|
| who invented ads | 565 / 0 / 7.4 | `/blog/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen` | Informational; review snippet and citations after redirect recrawl. |
| who invented commercials | 340 / 0 / 9.3 | Same advertising-history article | Informational; keep distinct from commercial-service targeting. |
| who made ads | 292 / 0 / 7.3 | Same advertising-history article | Informational; existing page is the only supported mapping. |
| who invented advertisements | 264 / 0 / 6.8 | Same advertising-history article | Informational; monitor the canonical URL after the redirect. |
| who invented advertising | 243 / 0 / 7.9 | Same advertising-history article | Informational; review title/description, not keyword stuffing. |
| who created ads | 165 / 0 / 6.5 | Same advertising-history article | Informational; no new page indicated. |
| who invented ads and why | 151 / 0 / 6.1 | Same advertising-history article | Informational; answer only with sourced, accurate history. |

Observed commercial wording is currently low-volume in this property report: `gmb marketing agency` (2 impressions, position 27), `gmb optimization service near me` (2, position 41.5), and `best google ads services in kerala` (1, position 3). These are impressions, not estimated market volume, and the retained report does not include URL-level query mapping for these rows. Keep the existing canonical service targets above; do not infer a new city page or claim demand from these small counts.

The service pages state that NearGrow Ads is India-based and supports growth across markets. No new physical locations or separate pages for Delhi, Faridabad, Gurugram, Noida, Ghaziabad, or other cities are asserted. City-level pages should wait for verified coverage and genuinely unique, useful information.

## Historical URL recovery

| Historical path | Verified replacement | Evidence and action |
|---|---|---|
| `/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen` | `/blog/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen` | Existing direct permanent redirect to the canonical blog URL is retained. The Phase A2 production verification confirmed both host variants redirect directly and the destination is in the sitemap while the old path is excluded. No traffic or backlink value is attributed without source data. |

At the time of Phase B, no other historical path was mapped because exports, the old sitemap, and Hostinger backup were unavailable. Phase F subsequently found multiple historical landing-page candidates; see [the recovery evidence and owner-review classification in the current SEO report](./seo.md). Do not redirect unrelated URLs to the homepage or reconstruct missing content from guesswork.

The current published blog payload associated the historical advertising article with Google Business Profile management, which is not contextually relevant. The article template now suppresses that one unrelated service association; the published post body and database record were not changed. The other five current published articles have relevant associations: two to Google Business Profile, one to Google Ads, one to Website Development, and one to AI Automation.

## Internal links and enquiry paths

- Service pages render three complementary service links, plus the shared service navigation and case-study links where applicable.
- Service breadcrumbs and internal calls to action now have real `href` destinations, with the existing client-side navigation retained when JavaScript is active. The primary service CTA falls back to the embedded consultation form; WhatsApp remains a direct link.
- Published blog records use `relatedServiceSlug`; related-service cards and the primary CTA now have crawlable anchors. The unrelated history-article association is omitted.
- Sitemap coverage and the historical redirect are unchanged. No new landing-page URLs are created by this release.
- Form submission, consent preferences, first-party blog analytics, article IDs, and publication history are untouched.

## Proposed 20 blog topics

All topics below are proposed, not published. Priority reflects commercial proximity to existing services—not measured search demand, impressions, or expected traffic. Each has a service-page link, related editorial context, and a non-urgent enquiry CTA.

| Priority | SEO title / target query | Intent | Suggested URL | Service and internal links | CTA | Evidence |
|---|---|---|---|---|---|---|
| P1 | How to Evaluate a Digital Marketing Agency in India: Scope, Reporting, and Fit / digital marketing agency in India | Commercial investigation | `/blog/evaluate-digital-marketing-agency-india` | Services overview; Marketing Consultation | Request a consultation | Published consultation/audit service; user-supplied agency keyword group |
| P1 | What Google Ads Management Should Cover Before Campaign Launch / Google Ads management services | Commercial investigation | `/blog/google-ads-management-pre-launch-checklist` | Google Ads; Website Development | Request a campaign review | Published account setup, tracking, and landing-page deliverables |
| P1 | A Business Website Development Brief: What to Decide Before Getting a Quote / business website development | Commercial investigation | `/blog/business-website-development-brief` | Website Development; Contact | Request a scoped discussion | Published website-development service and consultation form |
| P1 | Local SEO for Multi-Location Businesses: Site Structure, Profiles, and Content / local SEO services | Commercial/informational | `/blog/local-seo-multi-location-strategy` | Local SEO; Google Business Profile | Discuss a service-area plan | Published multi-location SEO and profile services |
| P1 | Website Launch QA: Mobile, Forms, Accessibility, and Technical SEO / website technical SEO checklist | Commercial/informational | `/blog/website-launch-qa-checklist` | Website Development; Local SEO | Request a website review | Published responsive development, lead forms, and technical SEO deliverables |
| P1 | Google Ads Account Review: Search Terms, Tracking, and Landing Pages / Google Ads account audit | Commercial investigation | `/blog/google-ads-account-review-guide` | Google Ads; Website Development | Request a campaign review | Published Google Ads service; current site has a Google Ads case-study panel (verify metrics before reuse) |
| P1 | Choosing a Website Development Approach for Your Business / website development company India | Commercial investigation | `/blog/choose-business-website-development-approach` | Website Development; Contact | Discuss project requirements | Published custom web architecture and UX scope |
| P2 | A Practical Marketing Audit Checklist Before Setting a 90-Day Plan / marketing audit checklist | Commercial/informational | `/blog/marketing-audit-checklist-90-day-plan` | Marketing Consultation; relevant service pages | Request a consultation | Published audit, channel assessment, and roadmap deliverables |
| P2 | Website Conversion Review: Finding Friction in Service Enquiry Journeys / website conversion review | Commercial investigation | `/blog/service-website-enquiry-journey-review` | Website Development; Google Ads | Request a website review | Published conversion-focused development; adjacent to existing mobile-conversion article |
| P2 | Google Business Profile or Local SEO: Which Work Belongs Where? / Google Business Profile vs local SEO | Comparison | `/blog/google-profile-vs-local-seo` | Google Business Profile; Local SEO | Request a local visibility review | Two published services; existing GBP content provides editorial context |
| P2 | Managing Google Business Profile Reviews with Accurate, Professional Responses / Google Business Profile review management | Informational/commercial | `/blog/google-business-profile-review-responses` | Google Business Profile | Request a profile review | Published review-response playbook; avoid review or ranking promises |
| P2 | Turn Customer Questions into an SEO Content Brief / SEO content brief | Informational/commercial | `/blog/customer-questions-seo-content-brief` | SEO & Content Marketing; Local SEO | Discuss a content plan | Published search-intent research and editorial brief deliverables |
| P2 | Internal Linking for Service Businesses: Connect Articles to the Right Service / SEO internal linking | Informational/commercial | `/blog/internal-linking-service-business` | SEO & Content Marketing; relevant services | Request a site-content review | Published internal-linking scope; Phase B link audit |
| P2 | When to Refresh an Existing Article Without Changing Its URL / refresh old blog content | Informational/commercial | `/blog/refresh-existing-blog-content` | SEO & Content Marketing; Website Development | Discuss a content review | Published content-refresh approach; preserve existing article IDs and history |
| P3 | A Social Media Content Calendar: Planning, Reviews, and Publishing / social media content calendar | Informational/commercial | `/blog/social-media-content-calendar-workflow` | Social Media Marketing | Request a content-scope discussion | Published calendar and approval deliverables |
| P3 | Planning Short-Form Reels from Real Customer Questions / Instagram Reels content planning | Informational/commercial | `/blog/plan-reels-from-customer-questions` | Social Media Marketing; Website Development | Discuss content production | Published reel direction/editing service |
| P3 | Choosing Instagram, LinkedIn, or Facebook for a Business Audience / social media channel selection | Informational | `/blog/choose-social-media-channels-business` | Social Media Marketing; Marketing Consultation | Request a channel discussion | Published platform-specific social service |
| P3 | Map the Journey from Enquiry Form to CRM / lead capture automation | Commercial investigation | `/blog/enquiry-form-to-crm-automation` | AI Automation; Website Development | Discuss an automation workflow | Published lead capture, CRM routing, and notification deliverables |
| P3 | Reliable Business Automation: Retries, Alerts, and Data Ownership / business workflow automation | Informational/commercial | `/blog/reliable-business-automation-workflows` | AI Automation | Request an automation assessment | Published workflow safeguards and documentation scope |
| P3 | Prepare for a Marketing Strategy Consultation: Goals, Channels, and Evidence / marketing strategy consultation | Commercial investigation | `/blog/prepare-marketing-strategy-consultation` | Marketing Consultation; relevant service pages | Request a consultation | Published advisory offer and its stated intake requirements |

Before commissioning, compare these ideas with the missing Search Console query and landing-page exports, customer enquiries, and the complete published blog inventory. Avoid duplicating the existing articles on Google Business Profile optimization, Local SEO vs Google Ads, mobile website conversions, practical AI automation, and advertising history. Do not automatically publish any proposed article.

## Separate outstanding technical items

- Secondary `neargrowads-localdrop-dev` Vercel project: previously observed HTTP 503; no project settings were changed.
- Indirect `ws` dependency advisory: unchanged; no unrelated dependency upgrade was made.
- `visual-vendor` bundle remains above the prior 500 kB build-warning threshold; no new before/after bundle claim is made here.
- Core Web Vitals remain unmeasured; no Lighthouse, CrUX, or field-performance score is claimed.

## Next evidence required

1. Attach the four GA4/Search Console CSV exports with their reporting date ranges.
2. Provide an old sitemap/Hostinger archive or other owner-authorized historical URL list.
3. Confirm whether e-commerce development is currently offered.
4. Validate existing quantified service and case-study statements before reusing them.
5. Review the title wording for Local SEO and any service copy changes in the CMS before publication.
