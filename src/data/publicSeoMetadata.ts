import { getToolSeoBySlug, TOOL_SEO_PAGES } from './toolSeo';

export interface PublicSeoMetadata {
  title: string;
  description: string;
}

const toolCount = TOOL_SEO_PAGES.length;

export const PRESERVED_PUBLIC_SEO_METADATA: Readonly<Record<string, PublicSeoMetadata>> = {
  "/blog/how-to-run-google-meta-ads-guide": {
    "title": "Google Ads vs Meta Ads for Small Businesses",
    "description": "Should you reach people searching on Google or browsing Instagram and Facebook? Compare goals, budgets and ways to measure real enquiries."
  },
  "/blog/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen": {
    "title": "Who Invented Advertising? A Brief History of Ads",
    "description": "Follow advertising from an ancient Egyptian notice to the first web banner and see how businesses have caught people’s attention over time."
  }
};

export const PUBLIC_SEO_METADATA: Readonly<Record<string, PublicSeoMetadata>> = {
  "/": {
    "title": "Digital Marketing, Web & AI Agency | NearGrow Ads",
    "description": "NearGrow Ads helps businesses in India and worldwide reach customers through SEO and paid ads, build websites and apps, and automate daily work."
  },
  "/services": {
    "title": "Digital Marketing, Software & IT Services | NearGrow Ads",
    "description": "Find help with local and international SEO, paid campaigns, app development, AI workflows, cybersecurity or on-the-ground advertising."
  },
  "/catalogue": {
    "title": "Marketing, Web & IT Service Packages | NearGrow Ads",
    "description": "Compare NearGrow Ads packages by scope, deliverables and billing terms. See what your team needs to provide before choosing a service."
  },
  "/work": {
    "title": "Digital Marketing & Web Case Studies | NearGrow Ads",
    "description": "See how retail, healthcare and B2B teams approached search visibility, paid ads and website improvements. Read the work and results behind each project."
  },
  "/about": {
    "title": "About NearGrow Ads | Digital Agency in New Delhi",
    "description": "Meet the New Delhi team behind NearGrow Ads and learn how we plan search campaigns, develop websites and support businesses across markets."
  },
  "/blog": {
    "title": "SEO, Advertising & Small Business Guides | NearGrow Ads",
    "description": "Learn how to improve your Google Business Profile, plan ad campaigns, fix mobile conversion problems and choose tasks to automate."
  },
  "/contact": {
    "title": "Contact NearGrow Ads | Discuss Your Project",
    "description": "Tell our New Delhi team where you want to reach customers and what you need help with, from local SEO and ads to software development."
  },
  "/get-started": {
    "title": "Free Digital Marketing Consultation | NearGrow Ads",
    "description": "Tell us about your business, customers and sales goals. Request a free consultation to discuss which marketing channels fit your needs."
  },
  "/partners/localdrop": {
    "title": "Wildcard Service for Delivery Partners | NearGrow Ads",
    "description": "Learn how promotional cards travel on local delivery routes. Register your interest as a delivery partner or a business planning a nearby campaign."
  },
  "/houseofstrangers": {
    "title": "House of Strangers | New Year’s Eve Party in Janakpuri",
    "description": "Join The Last House Party in Janakpuri, New Delhi, on 31 December 2026. Compare passes for ages 18–35 with live music, games, food and soft drinks."
  },
  "/tools": {
    "title": `${toolCount} Free Business & Media Tools | NearGrow Ads`,
    "description": `Edit photos and videos, make invoices and QR codes, plan ad spend or calculate GST and profit. Choose from ${toolCount} free tools for your business.`
  },
  "/tools/photo-editor": {
    "title": "Free Online Photo Editor | NearGrow Ads",
    "description": "Import a photo, adjust its look with filters and frames, then add text or stickers. Download the finished image for a post, product or promotion."
  },
  "/tools/video-editor": {
    "title": "Free Online Video Editor | NearGrow Ads",
    "description": "Trim and arrange clips, add transitions and music, then export your video. Start with footage from your phone or computer."
  },
  "/tools/business-card": {
    "title": "Free Business Card Maker with QR Code | NearGrow Ads",
    "description": "Choose a template, add your logo and contact QR code, and design both sides of a business card. Personalise it with text and stickers."
  },
  "/tools/offer-poster": {
    "title": "Free Offer Poster Maker Online | NearGrow Ads",
    "description": "Turn a product photo into a sale poster. Add an offer, customise the layout and place a QR code so customers can take the next step."
  },
  "/tools/invoice-quote": {
    "title": "Free Invoice & Quote Maker with PDF | NearGrow Ads",
    "description": "Create a quote for a new job or an invoice for completed work. Enter customer details and line items, then save the document as a PDF."
  },
  "/tools/gst-calculator": {
    "title": "GST Calculator India | Add or Remove GST | NearGrow Ads",
    "description": "Enter an amount and select a GST rate to see the taxable value, tax split and total. Work backwards from a GST-inclusive price or add tax to a quote."
  },
  "/tools/whatsapp-qr": {
    "title": "Free WhatsApp QR Code Generator | NearGrow Ads",
    "description": "Create a QR code that opens a WhatsApp chat with your business. Enter your number and add a message customers can use to start the conversation."
  },
  "/tools/review-qr-maker": {
    "title": "Google Review QR Code Generator | NearGrow Ads",
    "description": "Paste your Google Business Profile review link to create a scannable QR code. Download and test it before printing it on receipts or signs."
  },
  "/tools/image-resizer": {
    "title": "Free Image Resizer & Compressor | NearGrow Ads",
    "description": "Resize, crop and compress several photos together. Prepare images for social posts or product listings and download the resized files."
  },
  "/tools/video-to-gif": {
    "title": "Free Video to GIF Converter | NearGrow Ads",
    "description": "Choose a scene from your video, crop the frame and adjust speed and quality. Export a looping GIF for a message, demo or social post."
  },
  "/tools/profit-calculator": {
    "title": "Profit Calculator After Discounts | NearGrow Ads",
    "description": "Enter your cost, selling price and discount to estimate profit or loss per sale. See how much you keep after a promotion."
  },
  "/tools/discount-margin": {
    "title": "Discount & Profit Margin Calculator | NearGrow Ads",
    "description": "Compare your regular price and sale price side by side. See how a discount changes your margin before you publish an offer."
  },
  "/tools/ad-budget-planner": {
    "title": "Free Ad Budget Planner & Lead Forecast | NearGrow Ads",
    "description": "Estimate how many leads your budget could cover or how much to spend for a target lead count. Adjust cost assumptions to compare plans."
  },
  "/tools/campaign-metrics": {
    "title": "CTR, CPL & ROAS Calculator | NearGrow Ads",
    "description": "Use campaign spend, clicks, impressions, leads and revenue to calculate click-through rate, cost per lead, conversion rate and return on ad spend."
  },
  "/tools/reminders": {
    "title": "Customer Follow-Up & Reminder Planner | NearGrow Ads",
    "description": "Set due dates for client calls, plan recurring business tasks and check upcoming reminders so your next follow-up stays on schedule."
  },
  "/tools/margin-markup": {
    "title": "Margin & Markup Calculator | NearGrow Ads",
    "description": "Find a selling price from your cost and target margin, compare markup with margin, or work out the wholesale cost that fits your price."
  },
  "/tools/sales-incentives": {
    "title": "Sales Commission & Incentive Calculator | NearGrow Ads",
    "description": "Enter sales figures and commission slabs to estimate team payouts. Compare how different bonus amounts affect the final incentive."
  },
  "/tools/daily-sales-report": {
    "title": "Daily Sales Report & Cash Reconciliation | NearGrow Ads",
    "description": "Record cash, UPI and card sales, account for expenses and reconcile the day’s receipts. Export a daily sales report for your records."
  },
  "/tools/tds-calculator": {
    "title": "TDS & Late Interest Calculator India | NearGrow Ads",
    "description": "Estimate tax deducted at source, monthly salary TDS or late interest using your figures. Review the inputs before using the estimate."
  },
  "/tools/marketplace-profit": {
    "title": "Marketplace Profit Calculator | Meesho, Flipkart & Amazon | NearGrow Ads",
    "description": "Compare estimated Meesho, Flipkart and Amazon payouts using selling price, costs, shipping, GST and return assumptions in the NearGrow Ads Marketplace Profit tool."
  },
  "/services/google-business-profile": {
    "title": "Google Business Profile Management | NearGrow Ads",
    "description": "Keep your business details, opening hours and categories accurate on Google Maps and Search. Get help with review replies and location reporting."
  },
  "/services/local-seo": {
    "title": "Local SEO & Multi-Location SEO Services | NearGrow Ads",
    "description": "Help customers find the right branch or service area. We review local listings, location pages and technical SEO across the markets you serve."
  },
  "/services/google-ads": {
    "title": "Google Ads Management Services | NearGrow Ads",
    "description": "See which searches bring enquiries. We plan Google Ads campaigns, review search terms and landing pages, and track conversions against your budget."
  },
  "/services/social-media-marketing": {
    "title": "Social Media Marketing Services | NearGrow Ads",
    "description": "Plan posts and short videos for Instagram, Facebook and LinkedIn. Get a content calendar, creative direction and reporting on audience response."
  },
  "/services/seo-content-marketing": {
    "title": "SEO & Content Marketing Services | NearGrow Ads",
    "description": "Find the questions your customers search for. Turn them into article briefs, clearer service pages and internal links that help readers find answers."
  },
  "/services/meta-ads-performance-marketing": {
    "title": "Facebook & Instagram Ads Management | NearGrow Ads",
    "description": "Reach potential customers with Meta Ads. Test audiences and creative, track conversions and review how your budget is spent across campaigns."
  },
  "/services/brand-identity-creative-design": {
    "title": "Brand Identity & Graphic Design Services | NearGrow Ads",
    "description": "Give your business a consistent look across ads and digital channels with logo design, typography, colour choices and brand guidelines."
  },
  "/services/website-development": {
    "title": "Website Design & Development Services | NearGrow Ads",
    "description": "Build a mobile-friendly business website with clear service pages, enquiry forms and technical SEO planned around how customers find and contact you."
  },
  "/services/custom-software-development": {
    "title": "Custom Software Development Services | NearGrow Ads",
    "description": "Replace manual steps with software built around your team. Define requirements, plan integrations and develop a system that fits your workflow."
  },
  "/services/mobile-app-development": {
    "title": "Mobile App Development Services | NearGrow Ads",
    "description": "Plan and build a mobile app around your users’ most important tasks. Explore screen design, backend integration, testing and release support."
  },
  "/services/ecommerce-development": {
    "title": "Ecommerce Website Development | NearGrow Ads",
    "description": "Build an online store with a clear product catalogue, mobile shopping experience and checkout. Plan payments and shipping around your platform."
  },
  "/services/ai-chatbot-development": {
    "title": "AI Chatbot Development Services | NearGrow Ads",
    "description": "Give customers answers from approved business information. Set up a chatbot to handle common questions, capture enquiries and hand off to staff."
  },
  "/services/ai-automation": {
    "title": "AI Automation for Business Workflows | NearGrow Ads",
    "description": "Connect the tools your staff already use. Identify repeat tasks, automate routine steps and decide when a person should review the result."
  },
  "/services/annual-maintenance-contracts": {
    "title": "Annual Maintenance Contracts for IT | NearGrow Ads",
    "description": "Plan ongoing maintenance for your website or software. Agree on routine checks, update schedules, support coverage and how issues are escalated."
  },
  "/services/marketing-consultation": {
    "title": "Digital Marketing Strategy Consulting | NearGrow Ads",
    "description": "Decide where to spend your marketing budget. Review your website, channel performance and tracking with a consultant, then prioritise the next steps."
  },
  "/services/ecommerce-marketing": {
    "title": "Ecommerce Marketing Services | NearGrow Ads",
    "description": "Identify gaps between product discovery and checkout. Review store pages, product feeds and paid campaigns to plan your next marketing activities."
  },
  "/services/email-crm-marketing": {
    "title": "Email Marketing & CRM Services | NearGrow Ads",
    "description": "Send relevant follow-ups to different customer groups. We help organise CRM data, plan email campaigns and track engagement over time."
  },
  "/services/online-reputation-management": {
    "title": "Online Reputation Management Services | NearGrow Ads",
    "description": "Track customer reviews across agreed profiles, plan consistent replies and give your team a process for handling complaints that need attention."
  },
  "/services/video-production-commercial-advertising": {
    "title": "Commercial Video Production & Ad Editing | NearGrow Ads",
    "description": "Turn a campaign idea into a video ad. Plan the concept, footage, editing and delivery formats for the channels where your audience watches."
  },
  "/services/crm-business-management-systems": {
    "title": "CRM Development & Business Systems | NearGrow Ads",
    "description": "Give sales and support teams a shared view of customer records. Set up lead stages, follow-up workflows and reports around your business."
  },
  "/services/erp-development": {
    "title": "ERP Software Development Services | NearGrow Ads",
    "description": "Connect business operations in an ERP system. Map departments, data and integration needs before choosing which modules to roll out first."
  },
  "/services/api-development-integration": {
    "title": "API Development & Integration Services | NearGrow Ads",
    "description": "Connect your website, apps and business software. Define how data moves between systems, handle errors and test the integration before release."
  },
  "/services/ui-ux-design": {
    "title": "UI/UX Design for Websites & Apps | NearGrow Ads",
    "description": "Make key tasks easier to complete on mobile and desktop. Map user journeys, review wireframes and refine screen designs before development."
  },
  "/services/enterprise-application-development": {
    "title": "Enterprise Application Development | NearGrow Ads",
    "description": "Build applications for teams with different roles and approval processes. Plan access, data flows and connections to existing enterprise systems."
  },
  "/services/saas-development": {
    "title": "SaaS Product Development Services | NearGrow Ads",
    "description": "Take a subscription software idea from feature planning to development. Define how customers, accounts and permissions work across your product."
  },
  "/services/software-testing-quality-assurance": {
    "title": "Software Testing & QA Services | NearGrow Ads",
    "description": "Check critical user journeys before a release. Get a test plan, reproducible bug reports and a review of fixes for your application."
  },
  "/services/application-modernization": {
    "title": "Application Modernisation Services | NearGrow Ads",
    "description": "Decide which parts of a legacy application to update first. Review code dependencies, architecture and compatibility with your current systems."
  },
  "/services/website-security-assessment": {
    "title": "Website Security Assessment | NearGrow Ads",
    "description": "Review your website’s HTTPS settings, security headers and access controls. Get a prioritised list of findings and practical steps for your web team."
  },
  "/services/application-security": {
    "title": "Application Security Review Services | NearGrow Ads",
    "description": "Review sign-in, permissions and sensitive data handling in your application. Identify which controls need attention and plan fixes with developers."
  },
  "/services/api-security": {
    "title": "API Security Review Services | NearGrow Ads",
    "description": "Check how your API verifies users, limits access and handles incoming data. Get practical recommendations for the endpoints in scope."
  },
  "/services/vulnerability-assessment": {
    "title": "Vulnerability Assessment Services | NearGrow Ads",
    "description": "Arrange an authorised review of selected systems. Understand the issues found, their potential impact and which fixes to prioritise."
  },
  "/services/security-monitoring": {
    "title": "Security Monitoring Services | NearGrow Ads",
    "description": "Organise security alerts from agreed systems, identify events that need attention and define how your team receives updates and escalation notices."
  },
  "/services/data-protection-solutions": {
    "title": "Business Data Protection Services | NearGrow Ads",
    "description": "Map where customer and business information is stored, who can access it and how long it is kept. Plan safeguards for the data your team handles."
  },
  "/services/cybersecurity-consulting": {
    "title": "Cybersecurity Consulting Services | NearGrow Ads",
    "description": "Discuss your business risks and existing controls with a cybersecurity consultant. Prioritise practical improvements for your staff and systems."
  },
  "/services/identity-access-management": {
    "title": "Identity & Access Management Services | NearGrow Ads",
    "description": "Review who can access each business system. Map roles to permissions and plan how to grant, change and remove access when responsibilities shift."
  },
  "/services/website-maintenance": {
    "title": "Website Maintenance & Support | NearGrow Ads",
    "description": "Keep your website up to date with planned maintenance, routine availability checks and support for errors that affect visitors and enquiries."
  },
  "/services/application-support": {
    "title": "Application Support & Bug Fixes | NearGrow Ads",
    "description": "Get help with issues in an existing application. We review reported problems, agree on fixes and explain the changes made to your software."
  },
  "/services/technical-support-services": {
    "title": "Technical Support for Businesses | NearGrow Ads",
    "description": "Get help diagnosing software and setup problems. Share what went wrong and agree on the next steps with a technical specialist."
  },
  "/services/database-support": {
    "title": "Database Support & Maintenance | NearGrow Ads",
    "description": "Review database performance, capacity and backup settings. Identify slow queries and plan maintenance around the systems your business relies on."
  },
  "/services/managed-technology-services": {
    "title": "Managed IT Services for Businesses | NearGrow Ads",
    "description": "Coordinate routine technology maintenance, support requests and issue escalation across your business systems with an agreed monthly service plan."
  },
  "/services/it-infrastructure-monitoring": {
    "title": "IT Infrastructure Monitoring Services | NearGrow Ads",
    "description": "Track the health of your IT infrastructure. Choose the metrics and alerts that matter, set escalation steps and review recurring issues."
  },
  "/services/dedicated-development-teams": {
    "title": "Dedicated Software Development Teams | NearGrow Ads",
    "description": "Add development capacity to your existing team. Define the skills, roles and delivery schedule needed for your product or project."
  },
  "/services/digital-transformation-consulting": {
    "title": "Digital Transformation Consulting | NearGrow Ads",
    "description": "Identify where digital tools could simplify operations. Review current processes and prioritise changes by business value and implementation effort."
  },
  "/services/it-strategy-consulting": {
    "title": "IT Strategy Consulting Services | NearGrow Ads",
    "description": "Decide which technology investments to make next. Review your current systems, identify gaps and build an IT plan around business priorities."
  },
  "/services/business-process-consulting": {
    "title": "Business Process Consulting | NearGrow Ads",
    "description": "Find where approvals stall or work gets repeated. Map the current process, clarify responsibilities and identify steps to simplify or automate."
  },
  "/services/startup-technology-consulting": {
    "title": "Startup Technology Consulting | NearGrow Ads",
    "description": "Choose what to build for your first product release. Compare technology options, set MVP priorities and plan development around your budget."
  },
  "/services/business-intelligence-analytics": {
    "title": "Business Intelligence & Analytics | NearGrow Ads",
    "description": "Turn business data into dashboards your team can use. Define performance metrics, review data sources and organise reporting around key decisions."
  },
  "/services/technology-modernization": {
    "title": "Technology Modernisation Consulting | NearGrow Ads",
    "description": "Compare options for updating ageing technology across your business. Map system dependencies and plan a phased transition that fits operations."
  },
  "/services/market-research-intelligence": {
    "title": "Market Research & Competitor Analysis | NearGrow Ads",
    "description": "Explore customer needs, competitors and market opportunities. Use research findings to guide positioning, offers and channel selection."
  },
  "/services/customer-experience-consulting": {
    "title": "Customer Experience Consulting | NearGrow Ads",
    "description": "Trace the journey from first enquiry to ongoing support. Identify points of friction and decide which customer interactions to improve first."
  },
  "/services/enterprise-technology-consulting": {
    "title": "Enterprise Technology Consulting | NearGrow Ads",
    "description": "Bring business and IT teams together to compare systems, clarify integration constraints and evaluate technology choices across departments."
  },
  "/services/wildcard-advertising": {
    "title": "Wildcard Advertising for Local Businesses | NearGrow Ads",
    "description": "Reach nearby customers with promotional cards shared through participating delivery partners. Explore campaign planning, coverage and reporting."
  },
  "/services/hyperlocal-advertising": {
    "title": "Hyperlocal Advertising Services | NearGrow Ads",
    "description": "Plan ads around specific neighbourhoods and customer groups. Choose locations, placements and offers that fit the area your business serves."
  },
  "/services/brand-activation": {
    "title": "Brand Activation Services | NearGrow Ads",
    "description": "Plan an in-person campaign that lets people experience your brand. Define the audience, location, staffing and materials needed for the event."
  },
  "/services/offline-campaign-management": {
    "title": "Offline Campaign Management | NearGrow Ads",
    "description": "Coordinate local campaigns from planning through completion. Organise schedules, materials, field teams and progress reports in one plan."
  },
  "/services/delivery-partner-network": {
    "title": "Delivery Partner Advertising Network | NearGrow Ads",
    "description": "Check whether participating delivery partners cover your target area. Plan how promotional materials will reach partners and how to record handovers."
  },
  "/services/local-business-promotion": {
    "title": "Local Business Promotion Services | NearGrow Ads",
    "description": "Promote your shop or service to people nearby. Choose a local audience, develop a relevant offer and decide which channels fit your budget."
  },
  "/services/advertising-distribution": {
    "title": "Flyer & Promotional Card Distribution | NearGrow Ads",
    "description": "Plan where flyers and promotional cards will go. Agree on quantities, routes and handover records before distribution begins."
  },
  "/services/campaign-reporting": {
    "title": "Advertising Campaign Reporting | NearGrow Ads",
    "description": "Understand what happened during your campaign. Review recorded activity, available response data and gaps in measurement before planning the next one."
  },
  "/blog/instagram-marketing-tips-small-business-2027": {
    "title": "5 Instagram Marketing Tips for Small Businesses in 2027",
    "description": "Make it easier for Instagram visitors to become customers. Try these five changes to your profile, Reels and conversations with followers."
  },
  "/blog/google-business-profile-optimization-for-local-growth": {
    "title": "How to Optimise a Google Business Profile for Local Search",
    "description": "Run a local shop, clinic or restaurant? Check your opening hours, categories, photos and reviews so customers can find you and plan a visit."
  },
  "/blog/google-business-profile-optimization-guide": {
    "title": "Google Business Profile Guide for Multiple Locations",
    "description": "Keep branch details consistent on Google. Learn how to manage categories, local photos, review replies and reporting across several locations."
  },
  "/blog/local-seo-vs-google-ads-guide": {
    "title": "Local SEO vs Google Ads for Small Businesses",
    "description": "Compare costs, timing and customer intent to decide whether to start with local search optimisation, paid search or a mix of both."
  },
  "/blog/mobile-website-conversion-mistakes": {
    "title": "5 Mobile Website Mistakes That Cost You Enquiries",
    "description": "Find out where phone visitors give up before getting in touch. Check five common mobile website problems and learn how to make enquiries easier."
  },
  "/blog/practical-ai-automation-for-small-business": {
    "title": "AI Automation for Small Businesses | Practical Examples",
    "description": "See which repetitive tasks a small team can automate, where a human should review the work and how to start with one manageable workflow."
  },
  "/catalogue/google-maps-optimization-sprint": {
    "title": "Google Maps Optimisation Sprint | NearGrow Ads",
    "description": "Get a focused review of your existing Google Business Profile, followed by approved updates to business details, categories and services."
  },
  "/catalogue/advertising-distribution-package": {
    "title": "Local Ad Distribution Planning Package | NearGrow Ads",
    "description": "Plan distribution for one campaign area. Review print quantities, route choices, handover steps and the records needed to track materials."
  },
  "/catalogue/ai-automation-business-systems-package": {
    "title": "AI Workflow Automation Package | NearGrow Ads",
    "description": "Set up one workflow between your business tools. Includes process mapping, an agreed integration, error handling and handover documentation."
  },
  "/catalogue/ai-chatbot-development-package": {
    "title": "Website AI Chatbot Setup Package | NearGrow Ads",
    "description": "Build a chatbot around your approved content. Plan the conversation, connect knowledge sources and test lead capture or handoff to your team."
  },
  "/catalogue/annual-maintenance-contracts-amc-package": {
    "title": "Annual IT Maintenance Plan | NearGrow Ads",
    "description": "Review monthly coverage under an annual maintenance agreement, including routine updates, health checks and up to three support hours per month."
  },
  "/catalogue/api-development-integration-package": {
    "title": "API Integration Package | NearGrow Ads",
    "description": "Connect two supported systems through one agreed integration. Review the API contract, error handling, testing and documentation included."
  },
  "/catalogue/api-security-package": {
    "title": "API Security Review Package | NearGrow Ads",
    "description": "Review up to five agreed API endpoints for authentication, permissions, input handling and rate limits. See what the assessment covers."
  },
  "/catalogue/application-modernization-package": {
    "title": "Application Modernisation Roadmap | NearGrow Ads",
    "description": "Get a roadmap for one existing application. Review dependencies and architecture, identify risks and decide which upgrades to schedule first."
  },
  "/catalogue/application-security-package": {
    "title": "Application Security Review Package | NearGrow Ads",
    "description": "Check authentication and access controls in agreed areas of your app. Review the scope of code and configuration checks before you book."
  },
  "/catalogue/application-support-package": {
    "title": "Monthly Application Support Plan | NearGrow Ads",
    "description": "Get up to six hours of support for one existing application. The monthly plan covers issue triage, agreed minor fixes and a summary of work."
  },
  "/catalogue/brand-activation-package": {
    "title": "Local Brand Activation Planning Package | NearGrow Ads",
    "description": "Prepare one local activation brief covering the concept, target audience, venue needs, staffing and materials for your event."
  },
  "/catalogue/brand-identity-creative-design-package": {
    "title": "Logo & Brand Identity Design Package | NearGrow Ads",
    "description": "Create a visual identity for one brand. Review what is included in the logo concepts, colour palette, typography, guidelines and final files."
  },
  "/catalogue/business-intelligence-analytics-package": {
    "title": "Business Dashboard Setup Package | NearGrow Ads",
    "description": "Build one dashboard from up to two supported data sources. Define the metrics, review your data and learn how to use the finished dashboard."
  },
  "/catalogue/business-process-consulting-package": {
    "title": "Business Process Review Package | NearGrow Ads",
    "description": "Focus on one business process in a workshop. Get a map of the current workflow, an analysis of delays and a practical improvement plan."
  },
  "/catalogue/campaign-reporting-package": {
    "title": "Campaign Performance Report Package | NearGrow Ads",
    "description": "Get a report for one campaign based on recorded activity. Review the available metrics, gaps in data and recommendations for future campaigns."
  },
  "/gmb-audit": {
    "title": "Google Business Profile Audit | NearGrow Ads",
    "description": "Review your Google Maps listing for missing details, category issues and local search opportunities. Get a prioritised action plan for your team."
  },
  "/catalogue/crm-business-management-systems-package": {
    "title": "CRM Workflow Setup Package | NearGrow Ads",
    "description": "Configure one sales workflow in your CRM. Define lead stages, customise fields and set up basic reports with a handover for your staff."
  },
  "/catalogue/custom-software-development-package": {
    "title": "Custom Software Prototype Package | NearGrow Ads",
    "description": "Explore one business workflow through a requirements workshop, solution outline and limited prototype before commissioning full development."
  },
  "/catalogue/customer-experience-consulting-package": {
    "title": "Customer Journey Audit Package | NearGrow Ads",
    "description": "Map one customer journey, review each point of contact and get a prioritised list of improvements for the places customers get stuck."
  },
  "/catalogue/cybersecurity-consulting-package": {
    "title": "Cybersecurity Consultation Package | NearGrow Ads",
    "description": "Book a 90-minute discussion of your business security priorities. Receive a written summary of risks and recommended actions in priority order."
  },
  "/catalogue/data-protection-solutions-package": {
    "title": "Data Protection Review Package | NearGrow Ads",
    "description": "Review how business information moves through your systems. Get recommendations on access, retention and encryption settings."
  },
  "/catalogue/database-support-package": {
    "title": "Database Health Check Package | NearGrow Ads",
    "description": "Check capacity, query performance and backup configuration for one supported database. See what the routine review includes."
  },
  "/catalogue/dedicated-development-teams-package": {
    "title": "Development Team Staffing Plan | NearGrow Ads",
    "description": "Define project roles, skills and capacity in a workshop. Get a staffing plan and engagement proposal before hiring a development team."
  },
  "/catalogue/delivery-partner-network-package": {
    "title": "Delivery Partner Coverage Plan | NearGrow Ads",
    "description": "Check partner availability for a proposed distribution area. Review coverage, campaign requirements and material handovers before launch."
  },
  "/catalogue/digital-transformation-consulting-package": {
    "title": "Digital Transformation Roadmap Package | NearGrow Ads",
    "description": "Review current processes in a discovery workshop. Receive a roadmap that puts the most useful technology changes in order."
  },
  "/catalogue/e-commerce-development-package": {
    "title": "Ecommerce Store Setup Package | NearGrow Ads",
    "description": "Set up a storefront with up to 20 products you supply. Review catalogue setup, supported payment options and shipping configuration."
  },
  "/catalogue/e-commerce-marketing-package": {
    "title": "Ecommerce Marketing Package | NearGrow Ads",
    "description": "Review product discovery for one online store. Get product feed recommendations and a campaign plan built around the opportunities identified."
  },
  "/catalogue/email-crm-marketing-package": {
    "title": "Email & CRM Campaign Package | NearGrow Ads",
    "description": "Plan up to four email campaigns a month. Includes audience segments, copy, layout, campaign setup and a review of engagement."
  },
  "/catalogue/enterprise-application-development-package": {
    "title": "Enterprise App Architecture Package | NearGrow Ads",
    "description": "Define requirements for one enterprise application. Review stakeholders, technical architecture, security and integrations before development."
  },
  "/catalogue/enterprise-technology-consulting-package": {
    "title": "Enterprise Technology Review Package | NearGrow Ads",
    "description": "Assess one proposed technology initiative with stakeholders. Document business needs, constraints and options before selecting a solution."
  },
  "/catalogue/erp-development-package": {
    "title": "ERP Requirements & Planning Package | NearGrow Ads",
    "description": "Prepare an ERP blueprint through process workshops, module mapping and a review of data and integration needs before implementation."
  },
  "/catalogue/google-ads-paid-advertising-package": {
    "title": "Google Ads Management Package | NearGrow Ads",
    "description": "Review the scope for one Google Ads account, including campaign structure, conversion tracking, search terms and negative keywords."
  },
  "/catalogue/google-business-profile-management-package": {
    "title": "Google Business Profile Management Plan | NearGrow Ads",
    "description": "Keep an authorised listing current with category reviews, approved updates and help responding to customer reviews. Check the ongoing service scope."
  },
  "/catalogue/hyperlocal-advertising-package": {
    "title": "Hyperlocal Ad Planning Package | NearGrow Ads",
    "description": "Plan advertising for one neighbourhood. Get audience and placement recommendations, a creative brief and a way to measure response."
  },
  "/catalogue/identity-access-management-package": {
    "title": "User Roles & Access Setup Package | NearGrow Ads",
    "description": "Review permissions for one supported system. Get a role inventory, an access matrix, agreed permission changes and handover notes."
  },
  "/catalogue/it-infrastructure-monitoring-package": {
    "title": "IT Infrastructure Monitoring Plan | NearGrow Ads",
    "description": "Review health metrics and alerts for one supported system. Check the schedule for routine reviews, reporting and escalation guidance."
  },
  "/catalogue/it-strategy-consulting-package": {
    "title": "IT Strategy Review Package | NearGrow Ads",
    "description": "Take stock of the technology your business uses. Identify capability gaps and receive a strategy summary with investment priorities."
  },
  "/catalogue/local-business-promotion-package": {
    "title": "Local Business Promotion Plan | NearGrow Ads",
    "description": "Get a promotion brief for one business. Review your audience, shape a local offer and choose suitable channels to reach nearby customers."
  },
  "/catalogue/local-seo-multi-location-seo-services-package": {
    "title": "Local SEO Package for One Location | NearGrow Ads",
    "description": "Review search opportunities for one website and one location. Get recommendations for local pages, listings and technical SEO improvements."
  },
  "/catalogue/managed-technology-services-package": {
    "title": "Managed IT Support Plan | NearGrow Ads",
    "description": "Coordinate routine maintenance across agreed systems. Check the service inventory, monthly support allowance and tasks covered by the plan."
  },
  "/catalogue/market-research-intelligence-package": {
    "title": "Market Research & Competitor Report | NearGrow Ads",
    "description": "Research one market using public sources and compare up to five competitors. Get a summary of findings to guide your business decisions."
  },
  "/catalogue/marketing-consultation-growth-strategy-package": {
    "title": "60-Minute Marketing Consultation | NearGrow Ads",
    "description": "Review your current marketing channels in a one-hour session. Discuss what fits your business and leave with a prioritised list of next steps."
  },
  "/catalogue/meta-ads-performance-marketing-package": {
    "title": "Meta Ads Management Package | NearGrow Ads",
    "description": "Plan campaigns for one Meta ad account. Review the setup, audience and creative testing plan, and conversion tracking included in the service."
  },
  "/catalogue/mobile-app-development-package": {
    "title": "Mobile App Prototype Package | NearGrow Ads",
    "description": "Map core features and user journeys for one mobile app. Get a prototype of up to five key screens and a roadmap for development."
  },
  "/catalogue/offline-campaign-management-package": {
    "title": "Offline Campaign Coordination Package | NearGrow Ads",
    "description": "Coordinate one local campaign with an agreed schedule, supplier follow-up, activity tracking and a summary of completed work."
  },
  "/catalogue/online-reputation-management-package": {
    "title": "Online Review Management Package | NearGrow Ads",
    "description": "Track feedback on agreed profiles. Give your team response templates and guidance on when a customer complaint needs further attention."
  },
  "/catalogue/saas-development-package": {
    "title": "SaaS MVP Planning & Prototype | NearGrow Ads",
    "description": "Choose the core features for a SaaS product, outline tenant access and review a limited prototype before planning the full build."
  },
  "/catalogue/security-monitoring-package": {
    "title": "Security Alert Monitoring Plan | NearGrow Ads",
    "description": "Review alert sources and arrange periodic checks during agreed coverage hours. See how issues are prioritised, escalated and reported."
  },
  "/catalogue/seo-content-marketing-package": {
    "title": "SEO Content Writing Package | NearGrow Ads",
    "description": "Plan topics for one website with a keyword map, two original articles and on-page recommendations. Review the scope and reporting schedule."
  },
  "/catalogue/social-media-marketing-package": {
    "title": "Social Media Content Package | NearGrow Ads",
    "description": "Plan content for up to two channels. Review the monthly calendar, eight static designs and four short video edits from footage you provide."
  },
  "/catalogue/software-testing-quality-assurance-package": {
    "title": "Functional Software Testing Package | NearGrow Ads",
    "description": "Check up to ten application flows. Get a test plan, manual checks and a defect report, followed by a retest of agreed fixes."
  },
  "/catalogue/startup-technology-consulting-package": {
    "title": "Startup MVP Planning Consultation | NearGrow Ads",
    "description": "Use a 90-minute session to prioritise features, compare technology options and decide what to develop first for your startup."
  },
  "/catalogue/technical-support-services-package": {
    "title": "Remote Technical Support Session | NearGrow Ads",
    "description": "Get up to 90 minutes of remote troubleshooting for an agreed issue. Review the diagnosis, corrective steps and notes from your session."
  },
  "/catalogue/technology-modernization-package": {
    "title": "Technology Upgrade Roadmap Package | NearGrow Ads",
    "description": "Review the systems in scope, map dependencies and risks, and compare upgrade options before setting priorities for a phased rollout."
  },
  "/catalogue/ui-ux-design-package": {
    "title": "UI/UX Design Package for Up to 5 Screens | NearGrow Ads",
    "description": "Plan a user flow and review wireframes before receiving detailed interface designs for up to five screens and a handover for development."
  },
  "/catalogue/video-production-commercial-advertising-package": {
    "title": "Video Ad Editing Package | NearGrow Ads",
    "description": "Turn supplied footage into one commercial of up to 60 seconds. Review creative direction, editing, motion graphics and asset requirements."
  },
  "/catalogue/vulnerability-assessment-package": {
    "title": "Vulnerability Assessment Package | NearGrow Ads",
    "description": "Arrange an authorised assessment of one application. Agree on scope, review prioritised findings and get guidance on addressing the issues."
  },
  "/catalogue/website-development-package": {
    "title": "Business Website Package for Up to 5 Pages | NearGrow Ads",
    "description": "Build a responsive website with up to five standard pages, an enquiry form and basic technical SEO. Review the launch scope and required content."
  },
  "/catalogue/website-maintenance-package": {
    "title": "Monthly Website Maintenance Plan | NearGrow Ads",
    "description": "Maintain one business website with approved updates, uptime and error checks, and up to two hours of support under the monthly plan."
  },
  "/catalogue/website-security-assessment-package": {
    "title": "Website Security Check Package | NearGrow Ads",
    "description": "Arrange a non-destructive review of HTTPS, security headers and access settings. Get a summary of risks and recommended fixes for your website."
  },
  "/catalogue/wildcard-advertising-package": {
    "title": "Wildcard Campaign Planning Package | NearGrow Ads",
    "description": "Plan one Wildcard campaign with a brief, target audience, proposed placements and print requirements. Check operating coverage before booking."
  },
  "/privacy-policy": {
    "title": "Privacy Policy | NearGrow Ads",
    "description": "Read what NearGrow Ads collects through enquiry forms, how optional analytics work and how to change your cookie preferences."
  },
  "/terms-and-conditions": {
    "title": "Terms and Conditions | NearGrow Ads",
    "description": "Read the terms covering NearGrow Ads proposals, service delivery, advertising budgets and the responsibilities of clients and the agency."
  }
};

export function normalizePublicSeoPath(pathname: string): string {
  const path = pathname.split(/[?#]/, 1)[0] || '/';
  return path === '/' ? '/' : path.replace(/\/+$/, '') || '/';
}

export function getPublicSeoMetadata(pathname: string): PublicSeoMetadata | undefined {
  const normalizedPath = normalizePublicSeoPath(pathname);
  if (normalizedPath.startsWith('/tools/')) {
    const tool = getToolSeoBySlug(normalizedPath.slice('/tools/'.length));
    if (tool) return { title: tool.title, description: tool.description };
  }
  return PUBLIC_SEO_METADATA[normalizedPath] ?? PRESERVED_PUBLIC_SEO_METADATA[normalizedPath];
}

export function getPreservedPublicSeoMetadata(pathname: string): PublicSeoMetadata | undefined {
  return PRESERVED_PUBLIC_SEO_METADATA[normalizePublicSeoPath(pathname)];
}

export interface PathAwarePublicSeoMetadata extends PublicSeoMetadata {
  pathname: string;
}

export function resolvePublicSeoMetadataForPath(
  pathname: string,
  serverMetadata?: PathAwarePublicSeoMetadata,
): PathAwarePublicSeoMetadata | undefined {
  const normalizedPath = normalizePublicSeoPath(pathname);
  if (serverMetadata?.pathname === normalizedPath) return serverMetadata;
  const metadata = getPublicSeoMetadata(normalizedPath);
  return metadata ? { ...metadata, pathname: normalizedPath } : undefined;
}
