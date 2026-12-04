export interface ServiceItem {
  id: string;
  slug: string;
  title: string;
  seoTitle?: string;
  seoDescription?: string;
  shortDescription: string;
  badge: string;
  icon: string;
  heroKicker: string;
  heroHeadline: string;
  heroSubheadline: string;
  targetAudience: string[];
  problemStatement: string;
  ourApproach: string[];
  deliverables: { title: string; desc: string }[];
  toolsUsed: string[];
  realisticOutcomes: string;
  faqs: { question: string; answer: string }[];
  relatedServices: string[];
  primaryCtaLabel?: string;
  primaryCtaLink?: string;
  secondaryCtaLabel?: string;
  secondaryCtaLink?: string;
}

export const SERVICES: ServiceItem[] = [
  {
    id: 'gbp',
    slug: 'google-business-profile',
    title: 'Google Business Profile Management',
    seoTitle: 'Google Business Profile Management Services | NearGrow Ads',
    seoDescription:
      'Manage eligible Google Business Profiles with accurate details, suitable categories, review-response guidance, and clear reporting for the locations your business serves.',
    shortDescription:
      'Manage eligible Google Business Profiles with accurate information, appropriate categories, review-response guidance, and clear reporting for the locations your business serves.',
    badge: 'Local Presence',
    icon: 'MapPin',
    heroKicker: 'Google Search & Maps Visibility',
    heroHeadline: 'Google Business Profile Management for Eligible Locations',
    heroSubheadline:
      'Keep eligible profile details accurate and useful across Google Search and Maps. Work can include an ownership and eligibility check, profile audit, approved updates, category review, review-response guidance, and clear reporting for the locations you are authorized to manage.',
    targetAudience: [
      'Consumer brands and retailers with one or more eligible business locations',
      'Healthcare, hospitality, and professional service organizations',
      'Multi-location companies coordinating profile accuracy across the markets they serve',
      'Service-area businesses serving customers at their locations',
    ],
    problemStatement:
      'Incorrect hours, inconsistent details, incomplete services, or unanswered customer feedback can make a business harder to understand. The risk increases across locations when no one owns profile accuracy or review operations.',
    ourApproach: [
      'Confirm business eligibility, ownership, locations, and service areas before making changes',
      'Review profile details, categories, hours, and customer-facing information for accuracy',
      'Prepare genuine, owner-approved photos and updates when useful and available',
      'Provide guidance for requesting honest customer reviews and responding professionally',
      'Review available profile actions and search reporting without promising rankings',
    ],
    deliverables: [
      {
        title: 'Profile Review & Approved Updates',
        desc: 'Review of categories, hours, service areas, attributes, and descriptions tailored to each eligible location and market.',
      },
      {
        title: 'Accurate Customer-Facing Information',
        desc: 'Owner-approved details, genuine photos, and useful updates for the eligible locations the business serves.',
      },
      {
        title: 'Review Request & Response Guidance',
        desc: 'Practical guidance for requesting honest feedback from actual customers and responding to reviews professionally.',
      },
      {
        title: 'Available Performance Reporting',
        desc: 'A review of available profile actions and search data, interpreted in context and without ranking guarantees.',
      },
      {
        title: 'Eligibility & Authorization Review',
        desc: 'A check of profile ownership, location eligibility, service areas, and approved access before information is changed.',
      },
    ],
    toolsUsed: ['Google Business Profile Manager', 'Google Search Console', 'Canva Pro', 'Local Falcon / Grid Trackers'],
    realisticOutcomes:
      'Local results vary with factors such as relevance, distance, and prominence. We can improve the accuracy and usefulness of eligible profiles and report available data; rankings, calls, visits, and timing are not guaranteed.',
    faqs: [
      {
        question: 'Can you guarantee that my business will be in the top 3 on Google Maps?',
        answer:
          'No. Local results vary by search context, location, relevance, competition, and other factors. We focus on accurate profile information and report available outcomes without promising a ranking.',
      },
      {
        question: 'Do I need a physical address to have a Google Business Profile?',
        answer:
          'Eligibility depends on Google Business Profile guidelines and how your business serves customers. Some eligible service-area businesses can hide their address; confirm the current rules and your eligibility before creating or changing a profile.',
      },
      {
        question: 'How do you handle negative reviews?',
        answer:
          'We provide guidance for calm, accurate responses and appropriate resolution steps. We do not fabricate reviews, offer incentives for positive reviews, or promise removal of genuine feedback.',
      },
      {
        question: 'Can you manage every location?',
        answer:
          'We confirm the business’s eligible locations, service areas, authorization, and available scope before agreeing on work. We do not claim an office or local presence where none has been verified.',
      },
    ],
    relatedServices: ['local-seo', 'website-development', 'google-ads'],
  },
  {
    id: 'local-seo',
    slug: 'local-seo',
    title: 'Local SEO & Multi-Location SEO Services',
    seoTitle: 'Local SEO & Multi-Location SEO Services | NearGrow Ads',
    seoDescription:
      'Improve search visibility in the markets your business serves with technical SEO, useful local information, accurate listings, and a non-duplicative site structure.',
    shortDescription:
      'Improve search visibility in the markets your business genuinely serves with technical SEO, useful local information, accurate listings, and non-duplicative site structure.',
    badge: 'Search Visibility',
    icon: 'Compass',
    heroKicker: 'Local & Multi-Market SEO',
    heroHeadline: 'Local SEO for Businesses Serving Defined Markets',
    heroSubheadline:
      'For businesses serving specific cities, regions or countries, we review technical foundations, search evidence, local information and customer questions before recommending work. The goal is useful market coverage, not duplicated pages or unverified offices.',
    targetAudience: [
      'Businesses seeking visibility in the markets and service areas they actually serve',
      'Multi-location brands coordinating useful, accurate location information',
      'B2B and ecommerce companies improving technical foundations and search content',
      'Organizations needing clear service-page structure and internal links',
    ],
    problemStatement:
      'Search visibility can be harder to build when technical issues, unclear service information, inconsistent listings, and duplicate location pages do not answer the questions customers have in the markets a business serves.',
    ourApproach: [
      'Review actual Search Console queries, landing pages, and current technical issues',
      'Confirm which locations and markets the business genuinely serves',
      'Prioritize technical, content, and internal-link improvements for customer needs',
      'Recommend location pages only when they provide distinct, useful information',
      'Review accurate business listings where a genuine eligible location exists',
      'Measure changes using available search and analytics reporting',
    ],
    deliverables: [
      {
        title: 'Search Performance & Opportunity Review',
        desc: 'A review of available queries, landing pages, technical issues, and relevant customer needs in the markets served.',
      },
      {
        title: 'Useful Service & Location Structure',
        desc: 'A site structure for services and confirmed markets that avoids thin pages created only by changing place names.',
      },
      {
        title: 'Content & Listing Recommendations',
        desc: 'Customer-focused page updates and accurate listing recommendations for eligible business locations.',
      },
      {
        title: 'Technical SEO & Internal Linking',
        desc: 'Prioritized improvements to crawlability, page structure, internal links, and applicable structured data.',
      },
    ],
    toolsUsed: ['Google Search Console', 'Ahrefs / Semrush', 'Screaming Frog SEO Spider', 'Schema Validator'],
    realisticOutcomes:
      'Search performance depends on competition, site history, technical conditions, content usefulness, and search-engine processing. We report observed changes; rankings, traffic, and timelines are not guaranteed.',
    faqs: [
      {
        question: 'How does international SEO differ from local SEO?',
        answer:
          'International SEO helps search engines serve the right site or content to audiences in different countries or languages through appropriate architecture, technical signals, and market-relevant content. Local SEO focuses on discovery tied to a specific service area or physical location; both can be part of a multi-market strategy.',
      },
      {
        question: 'Do you create a separate page for every city?',
        answer:
          'Only when there is a real customer need and distinct, useful information for that location. We do not recommend pages that only replace one place name with another.',
      },
    ],
    relatedServices: ['google-business-profile', 'seo-content-marketing', 'website-development'],
  },
  {
    id: 'google-ads',
    slug: 'google-ads',
    title: 'Google Ads & Paid Advertising',
    seoTitle: 'Google Ads Management Services | NearGrow Ads',
    seoDescription:
      'Plan Google Ads campaigns with conversion measurement, search-term review, and landing-page recommendations. Budget and outcomes depend on the market and agreed scope.',
    shortDescription:
      'Plan and manage Google Ads campaigns with account structure, conversion tracking, search-term review, and landing-page recommendations. Budget and outcomes depend on the approved scope and market.',
    badge: 'Paid Acquisition',
    icon: 'TrendingUp',
    heroKicker: 'High-Intent Paid Acquisition',
    heroHeadline: 'Google Ads Campaign Management Built Around a Clear Goal',
    heroSubheadline:
      'Start with the customer action, the markets you can serve, the offer and the landing page. Campaign scope, account ownership, media budget and conversion definitions are agreed before launch.',
    targetAudience: [
      'B2B suppliers and manufacturers needing high-ticket inquiries',
      'Service and B2B businesses evaluating paid search for defined markets',
      'Businesses with a clear offer, suitable landing page, and follow-up process',
      'Brands testing demand in markets they can serve',
    ],
    problemStatement:
      'Unclear campaign goals, irrelevant search terms, weak landing pages, or missing conversion tracking can make paid-search performance difficult to interpret and improve.',
    ourApproach: [
      'Agree the primary conversion definition, approved media-spend cap, and account ownership',
      'Review customer intent, target locations, campaign structure, and landing pages',
      'Configure available conversion measurement with consent and deduplication in mind',
      'Review search terms and negative keywords as agreed in the service scope',
      'Report observed platform data alongside qualified lead feedback where available',
    ],
    deliverables: [
      {
        title: 'Account Architecture & Setup',
        desc: 'Clean campaign builds with tightly grouped keywords, responsive search ads, and relevant ad assets (callouts, sitelinks, structured snippets).',
      },
      {
        title: 'Conversion Tracking Setup',
        desc: 'Agreed conversion events and checks for successful form submissions or calls, with attention to consent and duplicate events.',
      },
      {
        title: 'Landing Page Conversion Recommendations',
        desc: 'Recommendations to align the page with the ad, clarify the offer, and make the next step usable on mobile.',
      },
      {
        title: 'Negative Keyword & Query Sculpting',
        desc: 'Review of search terms and agreed exclusions to reduce clearly irrelevant traffic.',
      },
      {
        title: 'Qualified Enquiry Review',
        desc: 'A process for separating platform conversions, form submissions and qualified customer outcomes without merging unrelated data sources.',
      },
    ],
    toolsUsed: ['Google Ads', 'Google Tag Manager', 'Google Analytics 4', 'Looker Studio'],
    realisticOutcomes:
      'Campaign delivery and business outcomes depend on approval, auction conditions, budget, offer, page experience, and follow-up. We agree on measurement and review observed data; lead volume, cost, and return are not guaranteed.',
    faqs: [
      {
        question: 'Do you take a percentage of my ad spend or a flat fee?',
        answer:
          'Media spend and management fees are separate items. The business pays the platform directly; management fees and deliverables are defined in the written scope before work begins.',
      },
      {
        question: 'What is a reasonable starting ad budget?',
        answer:
          'There is no universal starting budget. The test amount depends on the markets, auction conditions, business margins, and conversion goal. Agree a maximum spend before launch and review the platform’s current budget controls.',
      },
      {
        question: 'Can you guarantee a number of leads or a return?',
        answer:
          'No. Results depend on the offer, market, competition, budget, page, and follow-up. We agree what will be measured and report observed results without guaranteeing a number.',
      },
    ],
    relatedServices: ['website-development', 'local-seo', 'ai-automation'],
  },
  {
    id: 'social-media',
    slug: 'social-media-marketing',
    title: 'Social Media Marketing',
    seoTitle: 'Social Media Marketing Services | NearGrow Ads',
    seoDescription:
      'Plan social content across Facebook, Instagram, and LinkedIn with creative direction, short-form video support, and reporting for the audiences you serve.',
    shortDescription:
      'Plan social content for Facebook, Instagram, and LinkedIn with an editorial calendar, creative direction, short-form video support, and reviewable reporting.',
    badge: 'Brand & Reach',
    icon: 'Share2',
    heroKicker: 'Social Strategy & Creative Direction',
    heroHeadline: 'A Consistent Social Content Plan for Your Audience',
    heroSubheadline:
      'Choose the platform from the audience and business objective, then organize useful content around customer questions, available expertise and a realistic publishing capacity. Reach and engagement are not guaranteed.',
    targetAudience: [
      'Boutique retail brands and consumer goods',
      'Hospitality, lifestyle, and experiential services',
      'B2B founders and consultants building personal and company presence on LinkedIn',
      'Local institutions looking to build community trust',
    ],
    problemStatement:
      'Irregular publishing, unclear audience choices, and content that does not answer customer questions can make a business inconsistent across social platforms. Organic and paid activity also need separate objectives and reporting.',
    ourApproach: [
      'Definition of 3–4 core content pillars matching customer questions and interests',
      'Monthly editorial calendar with clear publication cadence and copy drafts',
      'Concept scripts for vertical reels and behind-the-scenes business stories',
      'Custom visual templates aligned strictly with your brand palette and typography',
      'Agree on an approval owner, publishing cadence, and relevant engagement measures',
      'Review available reach, saves, profile visits, and message inquiries in context',
    ],
    deliverables: [
      {
        title: 'Monthly Content Strategy & Calendar',
        desc: 'Planned themes, caption drafts, graphic briefs, and publication schedules approved in advance.',
      },
      {
        title: 'High-Resolution Brand Graphics & Carousels',
        desc: 'On-brand informative graphics and carousels prepared for the agreed platforms and audience.',
      },
      {
        title: 'Reel Direction & Video Editing',
        desc: 'Pacing, subtitles, sound selection, and formatting for short-form mobile video content.',
      },
      {
        title: 'Bio & Profile Optimization',
        desc: 'Clear bio copy, link-in-bio hub setup, and custom highlight covers highlighting core offerings.',
      },
    ],
    toolsUsed: ['Canva Pro / Adobe Suite', 'CapCut / Premiere Pro', 'Meta Business Suite', 'Metricool'],
    realisticOutcomes:
      'Audience response depends on the offer, creative, platform, and consistency. We plan and review the agreed content and available metrics; reach, follower growth, and enquiries are not guaranteed.',
    faqs: [
      {
        question: 'Do you shoot the videos for us at our office?',
        answer:
          'We can guide your team remotely through smartphone capture or coordinate an on-site session where available. Our editors then shape the footage into platform-ready content.',
      },
      {
        question: 'Do you buy followers or engagement?',
        answer:
          'No. We do not propose purchased followers or engagement. The agreed work focuses on genuine content and platform-compliant activity; audience growth is not guaranteed.',
      },
      {
        question: 'Do you guarantee follower growth or enquiries?',
        answer:
          'No. We plan and produce the agreed content and review available platform metrics; audience response and business enquiries are not guaranteed.',
      },
    ],
    relatedServices: ['website-development', 'google-ads', 'marketing-consultation'],
  },
  {
    id: 'web-dev',
    slug: 'website-development',
    title: 'Website Development',
    seoTitle: 'Business Website Development Services | NearGrow Ads',
    seoDescription:
      'Plan responsive business websites with clear service information, technical SEO foundations, enquiry forms, and agreed integrations for your customers.',
    shortDescription:
      'Plan and build responsive business websites with clear service information, technical SEO foundations, enquiry forms, and agreed integrations.',
    badge: 'Digital Foundation',
    icon: 'Laptop',
    heroKicker: 'Performance Web Engineering',
    heroHeadline: 'Website Development Built Around Your Customers’ Next Step',
    heroSubheadline:
      'Before implementation, we define the primary customer action, page scope, content ownership, integrations and acceptance checks. We then build and test the agreed experience across mobile and desktop conditions.',
    targetAudience: [
      'Established businesses needing to upgrade outdated legacy websites',
      'High-growth startups requiring clean, modern product or service landing pages',
      'Local service providers losing mobile leads due to slow load times',
      'Companies needing integrated inquiry capture and CRM routing',
    ],
    problemStatement:
      'Unclear service information, difficult mobile navigation, slow pages, or unreliable enquiry paths can make it harder for customers to understand an offer and contact the business.',
    ourApproach: [
      'Architecture discovery focusing on customer decision journey and primary CTA pathways',
      'Build and test responsive layouts across representative mobile and desktop viewports',
      'Review Core Web Vitals and page performance in documented test conditions',
      'Use semantic page structure and applicable structured data where appropriate',
      'Implement agreed enquiry forms, validation, spam controls, and lead routing',
      'Document code, asset, domain, and hosting ownership in the project scope',
    ],
    deliverables: [
      {
        title: 'Custom Modern Web Architecture',
        desc: 'A maintainable implementation selected for the project requirements and documented in the agreed scope.',
      },
      {
        title: 'Conversion-Focused UX & Copywriting',
        desc: 'Clear headline hierarchy, trust proof sections, and frictionless consultation forms.',
      },
      {
        title: 'Technical SEO & Performance Audit',
        desc: 'Agreed technical foundations such as page metadata, crawl directives, social cards, or sitemap setup as applicable.',
      },
      {
        title: 'Lead Notification & WhatsApp Integrations',
        desc: 'Instant email delivery of new inquiries and direct one-click WhatsApp chat connection.',
      },
      {
        title: 'Launch & Handover Checklist',
        desc: 'URL, metadata, form, redirect, analytics, account access and support checks agreed before the public launch.',
      },
    ],
    toolsUsed: ['React', 'Next.js', 'Tailwind CSS', 'TypeScript', 'Vercel', 'Supabase'],
    realisticOutcomes:
      'Implementation time and page performance depend on scope, content, integrations, hosting, devices, and network conditions. We test agreed routes and report measured results; conversion or speed outcomes are not guaranteed.',
    faqs: [
      {
        question: 'How much does website development cost?',
        answer:
          'Website development is scoped to your requirements rather than one fixed published price. We provide a written proposal with fees, milestones, and deliverables before work begins.',
      },
      {
        question: 'Will I own the code and domain?',
        answer:
          'Code, domain, hosting, and asset ownership and access are documented in the written project scope before implementation.',
      },
      {
        question: 'Is website maintenance included?',
        answer:
          'Post-launch support and ongoing maintenance are defined in the project scope. Ask for the included period, responsibilities, and any recurring fees before work begins.',
      },
      {
        question: 'Do you guarantee a particular speed score?',
        answer:
          'No. We can agree on test pages and conditions, optimize the implementation, and share measured results. Scores vary across tools and real-user conditions.',
      },
    ],
    relatedServices: ['local-seo', 'google-ads', 'ai-automation'],
  },
  {
    id: 'seo-content',
    slug: 'seo-content-marketing',
    title: 'SEO & Content Marketing',
    seoTitle: 'SEO & Content Marketing Services | NearGrow Ads',
    seoDescription:
      'Research search intent in the markets you serve, improve page structure, prepare useful content briefs, and strengthen internal links without promising rankings.',
    shortDescription:
      'Research search intent, improve page structure, prepare useful content briefs, and strengthen internal links. Track search visibility without promising specific rankings.',
    badge: 'Organic Authority',
    icon: 'FileText',
    heroKicker: 'Sustainable Organic Growth',
    heroHeadline: 'Useful SEO Content Aligned With Real Search Intent',
    heroSubheadline:
      'We connect each page to a clear audience question, verify claims, publish through an agreed editorial review and connect useful information to the right service page. Search evidence guides review; rankings and traffic are not guaranteed.',
    targetAudience: [
      'B2B firms and specialized service providers educating prospective buyers',
      'E-commerce brands seeking organic category search visibility',
      'Consultancies looking to demonstrate deep subject matter expertise',
      'Businesses looking to reduce long-term reliance on paid advertising',
    ],
    problemStatement:
      'Content can miss its audience when it does not address a real question, verify its claims, connect to relevant service information, or provide a useful next step.',
    ourApproach: [
      'Topical cluster research identifying customer questions throughout their buying process',
      'Comprehensive content briefs with clear search intent, headers, and semantic entities',
      'Editorial review for useful explanations, accurate sources, and supported examples',
      'Relevant internal links connecting helpful information with appropriate service pages',
      'Technical SEO audits fixing crawl errors, broken redirects, and indexing barriers',
      'Regular content refresh cycles updating outdated statistics and expanding key guides',
    ],
    deliverables: [
      {
        title: 'Topical Authority Keyword Map',
        desc: 'A page and topic map based on available search evidence, customer questions, and agreed business priorities.',
      },
      {
        title: 'Long-Form Educational Articles',
        desc: 'Useful, edited guides with clear takeaways and sources appropriate to the subject and scope.',
      },
      {
        title: 'On-Page SEO Optimization',
        desc: 'Refining meta titles, header hierarchy, descriptive alt tags, and internal link anchors across your site.',
      },
      {
        title: 'Search Performance Reporting',
        desc: 'Monthly insights on keyword impressions, click trends, average ranking positions, and organic lead contributions.',
      },
      {
        title: 'Editorial Governance',
        desc: 'A clear process for approval, sources, review dates, factual updates and adding links only when they remain useful to the reader.',
      },
    ],
    toolsUsed: ['Google Search Console', 'Ahrefs', 'Surfer / Frase', 'Screaming Frog'],
    realisticOutcomes:
      'Search results depend on competition, site history, technical conditions, content usefulness, and search-engine processing. We review observed visibility and outcomes without promising rankings, traffic, or a fixed timeline.',
    faqs: [
      {
        question: 'Do you use automated AI to churn out hundreds of articles?',
        answer:
          'Content is planned for a real audience and reviewed for usefulness and factual accuracy. Tools may support research or drafting where appropriate, but publication decisions and claim verification remain part of the agreed editorial process.',
      },
      {
        question: 'Can you guarantee first page rankings?',
        answer:
          'No. Search engines control their results and competitors, content, and technical conditions change. We work on the agreed site improvements and report observed search performance without promising a ranking.',
      },
      {
        question: 'How soon will rankings improve?',
        answer:
          'There is no reliable fixed timeline. Search changes depend on competition, site history, technical condition, content usefulness, and how search engines process updates.',
      },
    ],
    relatedServices: ['website-development', 'local-seo', 'google-business-profile'],
  },
  {
    id: 'ai-automation',
    slug: 'ai-automation',
    title: 'AI Automation & Business Systems',
    seoTitle: 'AI Automation Services for Businesses | NearGrow Ads',
    seoDescription:
      'Plan practical workflow automation for businesses, covering enquiry routing, repetitive administration, safeguards, ownership, and handover.',
    shortDescription:
      'Plan practical business workflows for enquiry capture, routing, notifications, and repetitive administration, with agreed safeguards, ownership, and handover.',
    badge: 'Operations & Tech',
    icon: 'Cpu',
    heroKicker: 'Practical Business Automation',
    heroHeadline: 'Practical Automation for Repetitive Business Work',
    heroSubheadline:
      'We identify a bounded workflow, its inputs, exceptions and owners before choosing tools. Suitable examples include enquiry routing, quote triage and approved document handoffs, with human review and handover built into the scope.',
    targetAudience: [
      'Small businesses with repeatable enquiry or administration workflows',
      'Teams coordinating form enquiries across inboxes, tools, or staff',
      'Organizations that need clearer process ownership and failure handling',
      'Businesses evaluating automation alongside existing systems',
    ],
    problemStatement:
      'Repeated manual steps, unclear ownership, or disconnected systems can make it harder to route enquiries and keep routine processes consistent.',
    ourApproach: [
      'Map the current workflow, inputs, exceptions, and existing system access',
      'Agree the owner, human review points, failure alerts, and rollback path',
      'Build a bounded automation with appropriate error handling and logging',
      'Test expected and failure cases with approved sample data',
      'Document operation, access responsibilities, and handover steps',
    ],
    deliverables: [
      {
        title: 'Agreed Enquiry Routing Workflow',
        desc: 'Route approved enquiry fields to the agreed team or system with appropriate access controls.',
      },
      {
        title: 'Automated CRM & Spreadsheet Sync',
        desc: 'An agreed integration that transfers approved information between supported systems.',
      },
      {
        title: 'Error Handling & Human Review',
        desc: 'Documented exception handling, failure notification, and review steps for the selected workflow.',
      },
      {
        title: 'Workflow Documentation & Self-Hosting Guide',
        desc: 'A handover covering workflow operation, ownership, access, and agreed maintenance responsibilities.',
      },
      {
        title: 'Approved Exception Handling',
        desc: 'Alerts, retry boundaries and escalation points for failed, ambiguous or unexpected workflow data.',
      },
    ],
    toolsUsed: ['n8n Cloud / Self-hosted', 'Webhooks', 'REST APIs', 'Supabase / PostgreSQL', 'Google Sheets'],
    realisticOutcomes:
      'The effect depends on workflow design, data quality, system availability, and team adoption. We test the agreed process and report measured results; response-time and hours-saved outcomes are not guaranteed.',
    faqs: [
      {
        question: 'Do I need expensive monthly software subscriptions?',
        answer:
          'It depends on the selected tools, usage, and hosting. We identify expected third-party costs and account ownership in the scope before implementation; do not assume a free tier will meet every requirement.',
      },
      {
        question: 'What happens if an automation fails or a webhook goes down?',
        answer:
          'Failure handling depends on the connected systems and agreed design. We document the alert, retry or recovery steps, record ownership, and any human review needed; no workflow can be promised to have zero failures.',
      },
      {
        question: 'Will automation replace a person or run without oversight?',
        answer:
          'Not by default. We scope a specific workflow and its safeguards with the business. Human review, escalation, and ownership are agreed before an automation is used.',
      },
    ],
    relatedServices: ['website-development', 'google-ads', 'marketing-consultation'],
  },
  {
    id: 'consultation',
    slug: 'marketing-consultation',
    title: 'Marketing Consultation & Growth Strategy',
    seoTitle: 'Digital Marketing Consultation | NearGrow Ads',
    seoDescription:
      'Review your website, channels, measurement, and constraints in a marketing consultation, with practical next steps shaped around your goals and markets.',
    shortDescription:
      'Review your website, channels, measurement, and current constraints with a marketing consultation that prioritizes practical next steps without promising a return.',
    badge: 'Strategic Advisory',
    icon: 'Compass',
    heroKicker: 'Diagnostic Advisory',
    heroHeadline: 'A Clearer Plan for Your Marketing Decisions',
    heroSubheadline:
      'Bring your business goal, current channels and known constraints. We review the evidence, identify missing information and document practical options before you commit to implementation.',
    targetAudience: [
      'Founders uncertain whether to prioritize Google Ads, SEO, or social media',
      'Businesses dissatisfied with previous agency experiences and lack of transparency',
      'Established companies planning a brand refresh or market expansion',
      'Teams seeking an independent audit of their digital agency performance',
    ],
    problemStatement:
      'When channel performance, customer needs, and business constraints are unclear, it can be difficult to decide which marketing work to prioritize or what evidence is still missing.',
    ourApproach: [
      'Comprehensive digital audit analyzing website usability, local presence, and paid campaigns',
      'Review available acquisition, margin, and enquiry information supplied by the business',
      'Competitive benchmarking within your specific geographic and service niche',
      'Prioritized 90-day growth roadmap highlighting quick wins vs compound strategic investments',
      'Vendor and tool recommendation avoiding unnecessary recurring monthly software costs',
      'Direct, jargon-free consultation session with actionable takeaway documentation',
    ],
    deliverables: [
      {
        title: 'Digital Footprint Diagnostic Report',
        desc: 'Written evaluation of your current Google ranking viability, website conversion barriers, and local competitor positioning.',
      },
      {
        title: '90-Day Tactical Growth Roadmap',
        desc: 'A prioritized action list that separates confirmed evidence, assumptions, dependencies, and owner decisions.',
      },
      {
        title: 'Channel Suitability Assessment',
        desc: 'Options for channels to evaluate, defer, or investigate further based on available evidence and the agreed business goal.',
      },
      {
        title: '60-Minute Strategic Review Session',
        desc: 'A remote or in-person working session, subject to availability, to review findings and answer leadership questions.',
      },
    ],
    toolsUsed: ['Analytics Audits', 'Search Console Diagnostic', 'Competitor Landscape Review', 'Unit Economics Models'],
    realisticOutcomes:
      'A consultation provides an evidence-based review and options to consider. Execution and results depend on the business, market, and chosen actions; growth or return is not guaranteed.',
    faqs: [
      {
        question: 'Are we obligated to hire NearGrow Ads for implementation after the consultation?',
        answer:
          'Absolutely not. Our consultation delivers self-contained, actionable value. You are completely free to implement our recommendations in-house, with your existing partners, or with NearGrow Ads if you prefer.',
      },
      {
        question: 'What information do you need before our consultation?',
        answer:
          'We typically ask for your website URL, primary service focus, target geographic market, and a brief overview of past marketing efforts and current bottlenecks.',
      },
      {
        question: 'Does a consultation guarantee growth or return?',
        answer:
          'No. It provides an evidence-based review and options to consider; execution and results depend on the business, market, and chosen actions.',
      },
    ],
    relatedServices: ['google-business-profile', 'local-seo', 'google-ads'],
  },
];
