CREATE TABLE IF NOT EXISTS public.website_service_categories (
  slug text PRIMARY KEY,
  title text NOT NULL,
  icon text NOT NULL,
  display_order integer NOT NULL CHECK (display_order >= 0 AND display_order < 7),
  show_in_mega_menu boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT website_service_categories_display_order_unique
    UNIQUE (display_order) DEFERRABLE INITIALLY DEFERRED
);

ALTER TABLE public.website_service_categories ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.website_service_categories FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.website_service_categories TO service_role;

INSERT INTO public.website_service_categories (slug, title, icon, display_order)
VALUES
  ('digital-marketing-advertising', 'Digital Marketing & Advertising', 'Megaphone', 0),
  ('software-engineering-development', 'Software Engineering & Development', 'Code2', 1),
  ('ai-business-automation', 'AI & Business Automation', 'Bot', 2),
  ('cybersecurity-data-protection', 'Cybersecurity & Data Protection', 'ShieldCheck', 3),
  ('managed-it-services-support', 'Managed IT Services & Support', 'Server', 4),
  ('business-consulting-digital-transformation', 'Business Consulting & Digital Transformation', 'BriefcaseBusiness', 5),
  ('wildcard-advertising-network', 'Wildcard Service & Advertising Network', 'Layers3', 6)
ON CONFLICT (slug) DO NOTHING;

CREATE OR REPLACE FUNCTION public.reorder_website_service_categories(p_slugs text[])
RETURNS TABLE (
  slug text,
  title text,
  icon text,
  display_order integer,
  show_in_mega_menu boolean,
  active boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF p_slugs IS NULL OR cardinality(p_slugs) <> 7 OR
    (SELECT count(DISTINCT category_slug) FROM unnest(p_slugs) AS supplied(category_slug)) <> 7 OR
    (SELECT count(*) FROM public.website_service_categories WHERE website_service_categories.slug = ANY (p_slugs)) <> 7 THEN
    RAISE EXCEPTION 'Invalid website service category ordering.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.website_service_categories AS category
  SET display_order = ordering.ordinal - 1,
      updated_at = now()
  FROM unnest(p_slugs) WITH ORDINALITY AS ordering(slug, ordinal)
  WHERE category.slug = ordering.slug;

  RETURN QUERY
  SELECT category.slug, category.title, category.icon, category.display_order,
         category.show_in_mega_menu, category.active
  FROM public.website_service_categories AS category
  ORDER BY category.display_order, category.slug;
END;
$$;

REVOKE ALL ON FUNCTION public.reorder_website_service_categories(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reorder_website_service_categories(text[]) TO service_role;

WITH legacy_categories(slug, category_id, business_types, keywords, display_order) AS (
  VALUES
    ('google-business-profile', 'digital-marketing-advertising', ARRAY['local-businesses','multi-location']::text[], ARRAY['Google Business Profile','local listings','business profile']::text[], 0),
    ('local-seo', 'digital-marketing-advertising', ARRAY['local-businesses','multi-location','enterprise']::text[], ARRAY['international SEO','local SEO','organic search']::text[], 1),
    ('google-ads', 'digital-marketing-advertising', ARRAY['local-businesses','ecommerce','b2b']::text[], ARRAY['paid search','PPC','Google Ads']::text[], 2),
    ('social-media-marketing', 'digital-marketing-advertising', ARRAY['local-businesses','ecommerce','b2b']::text[], ARRAY['social media','content calendar','community management']::text[], 3),
    ('website-development', 'software-engineering-development', ARRAY['local-businesses','startups','professional-services','enterprise']::text[], ARRAY['website','web development','responsive website']::text[], 7),
    ('seo-content-marketing', 'digital-marketing-advertising', ARRAY['b2b','ecommerce','professional-services']::text[], ARRAY['SEO content','content marketing','organic content']::text[], 4),
    ('ai-automation', 'ai-business-automation', ARRAY['startups','b2b','professional-services']::text[], ARRAY['workflow automation','business automation','AI automation']::text[], 12),
    ('marketing-consultation', 'digital-marketing-advertising', ARRAY['startups','local-businesses','b2b']::text[], ARRAY['marketing strategy','growth consultation','marketing audit']::text[], 14)
)
UPDATE public.website_services AS service
SET display_order = legacy.display_order,
    draft_content = service.draft_content || jsonb_build_object(
      'categoryId', legacy.category_id,
      'businessTypes', to_jsonb(legacy.business_types),
      'searchKeywords', to_jsonb(legacy.keywords),
      'displayOrder', legacy.display_order,
      'featured', false,
      'megaMenuVisible', true
    ),
    published_content = CASE
      WHEN service.published_content IS NULL THEN NULL
      ELSE service.published_content || jsonb_build_object(
        'categoryId', legacy.category_id,
        'businessTypes', to_jsonb(legacy.business_types),
        'searchKeywords', to_jsonb(legacy.keywords),
        'displayOrder', legacy.display_order,
        'featured', false,
        'megaMenuVisible', true
      )
    END,
    updated_at = now()
FROM legacy_categories AS legacy
WHERE service.slug = legacy.slug
  AND (
    service.display_order IS DISTINCT FROM legacy.display_order
    OR NOT (service.draft_content ? 'categoryId')
    OR NOT (service.draft_content ? 'businessTypes')
    OR NOT (service.draft_content ? 'searchKeywords')
    OR service.draft_content->>'displayOrder' IS DISTINCT FROM legacy.display_order::text
    OR service.draft_content->>'featured' IS DISTINCT FROM 'false'
    OR service.draft_content->>'megaMenuVisible' IS DISTINCT FROM 'true'
    OR (service.published_content IS NOT NULL AND (
      NOT (service.published_content ? 'categoryId')
      OR NOT (service.published_content ? 'businessTypes')
      OR NOT (service.published_content ? 'searchKeywords')
      OR service.published_content->>'displayOrder' IS DISTINCT FROM legacy.display_order::text
      OR service.published_content->>'featured' IS DISTINCT FROM 'false'
      OR service.published_content->>'megaMenuVisible' IS DISTINCT FROM 'true'
    ))
  );

WITH portfolio (
  slug, category_id, title, badge, short_description, icon,
  search_keywords, business_types, deliverables
) AS (
  VALUES
    ('meta-ads-performance-marketing', 'digital-marketing-advertising', 'Meta Ads & Performance Marketing', 'Paid Social', 'Plan and manage Meta advertising campaigns with clear audience definitions, creative testing, conversion measurement, and budget reporting.', 'Megaphone', ARRAY['Meta Ads','Facebook Ads','Instagram Ads','paid social','performance marketing']::text[], ARRAY['local-businesses','ecommerce','b2b']::text[], ARRAY['Campaign and audience structure','Creative and offer testing plan','Conversion tracking review','Performance and spend reporting']::text[]),
    ('brand-identity-creative-design', 'digital-marketing-advertising', 'Brand Identity & Creative Design', 'Brand & Creative', 'Create a consistent visual identity and practical marketing assets aligned with your audience, positioning, and brand usage needs.', 'Brush', ARRAY['brand identity','logo design','creative design','brand guidelines']::text[], ARRAY['startups','local-businesses','ecommerce','professional-services']::text[], ARRAY['Brand discovery and direction','Identity and visual asset concepts','Core usage guidance','Production-ready design files']::text[]),
    ('video-production-commercial-advertising', 'digital-marketing-advertising', 'Video Production & Commercial Advertising', 'Video & Campaigns', 'Develop concise video concepts and commercial assets for digital campaigns, with scope, production requirements, and distribution formats agreed in advance.', 'Video', ARRAY['video production','commercial video','advertising creative','video ads']::text[], ARRAY['ecommerce','local-businesses','b2b','multi-location']::text[], ARRAY['Creative brief and treatment','Production plan and shot requirements','Edited campaign-ready video assets','Format and delivery specifications']::text[]),
    ('ecommerce-marketing', 'digital-marketing-advertising', 'E-commerce Marketing', 'Online Retail', 'Improve product discovery and campaign coordination across an online store through channel planning, product feed review, and measurable acquisition reporting.', 'ShoppingCart', ARRAY['ecommerce marketing','online store marketing','product feeds','retail campaigns']::text[], ARRAY['ecommerce','multi-location']::text[], ARRAY['Store and channel opportunity review','Product feed and catalog recommendations','Acquisition campaign plan','Sales and campaign reporting framework']::text[]),
    ('email-crm-marketing', 'digital-marketing-advertising', 'Email & CRM Marketing', 'Lifecycle Marketing', 'Organize permission-based email communication and CRM workflows for lead follow-up, customer updates, and lifecycle reporting.', 'Mail', ARRAY['email marketing','CRM marketing','customer lifecycle','lead nurturing']::text[], ARRAY['b2b','ecommerce','professional-services','startups']::text[], ARRAY['Audience and data-flow review','Email journey and content plan','CRM field and automation recommendations','Engagement reporting setup']::text[]),
    ('online-reputation-management', 'digital-marketing-advertising', 'Online Reputation Management', 'Reputation', 'Monitor public business feedback and establish practical review response and escalation guidance without promising specific ratings or review outcomes.', 'Star', ARRAY['online reputation','review management','business reviews','reputation strategy']::text[], ARRAY['local-businesses','multi-location','professional-services']::text[], ARRAY['Review channel and profile review','Response guidelines and escalation plan','Feedback trend summary','Reputation monitoring recommendations']::text[]),

    ('custom-software-development', 'software-engineering-development', 'Custom Software Development', 'Product Engineering', 'Design and build software around defined business workflows, with requirements, acceptance criteria, and delivery milestones agreed before implementation.', 'Code2', ARRAY['custom software','business software','software engineering','application development']::text[], ARRAY['startups','b2b','enterprise']::text[], ARRAY['Requirements and workflow discovery','Solution architecture and delivery plan','Custom application implementation','Testing and handover documentation']::text[]),
    ('mobile-app-development', 'software-engineering-development', 'Mobile App Development', 'Mobile Products', 'Plan and develop mobile experiences for agreed platforms, user journeys, integrations, and release requirements.', 'Smartphone', ARRAY['mobile app','iOS app','Android app','mobile development']::text[], ARRAY['startups','ecommerce','enterprise']::text[], ARRAY['Platform and feature definition','User journey and interface implementation','API and service integration','Device testing and release handover']::text[]),
    ('ecommerce-development', 'software-engineering-development', 'E-commerce Development', 'Commerce Platforms', 'Build or improve online storefronts with product discovery, catalog management, checkout integrations, and maintainable storefront architecture.', 'ShoppingCart', ARRAY['ecommerce development','online store development','storefront','checkout integration']::text[], ARRAY['ecommerce','startups','multi-location']::text[], ARRAY['Storefront and catalog requirements','Responsive shopping experience','Payment and fulfillment integration planning','Quality checks and operator handover']::text[]),
    ('crm-business-management-systems', 'software-engineering-development', 'CRM & Business Management Systems', 'Business Systems', 'Configure or develop business systems that organize customer records, internal workflows, and operational reporting around agreed requirements.', 'Database', ARRAY['CRM development','business management system','customer records','workflow system']::text[], ARRAY['b2b','professional-services','startups','enterprise']::text[], ARRAY['Process and data requirements','CRM configuration or implementation','Workflow and reporting setup','User acceptance and documentation']::text[]),
    ('erp-development', 'software-engineering-development', 'ERP Development', 'Operations Systems', 'Assess and implement ERP workflows for agreed business functions, integrations, and reporting needs with phased scope and stakeholder review.', 'Building2', ARRAY['ERP development','ERP implementation','operations software','enterprise resource planning']::text[], ARRAY['enterprise','multi-location','b2b']::text[], ARRAY['Workflow and stakeholder discovery','Module and integration scope','Configuration or custom development','Data validation and implementation handover']::text[]),
    ('enterprise-application-development', 'software-engineering-development', 'Enterprise Application Development', 'Enterprise Software', 'Develop internal or customer-facing enterprise applications with documented requirements, access roles, integrations, and maintainability in scope.', 'PanelsTopLeft', ARRAY['enterprise application','enterprise software development','business application']::text[], ARRAY['enterprise','b2b']::text[], ARRAY['Application requirements and role mapping','Architecture and integration plan','Application implementation','Test evidence and technical handover']::text[]),
    ('api-development-integration', 'software-engineering-development', 'API Development & Integration', 'Connected Systems', 'Design and implement APIs or system integrations with clear data contracts, authentication expectations, error handling, and verification steps.', 'Plug', ARRAY['API development','API integration','system integration','REST API']::text[], ARRAY['startups','b2b','enterprise']::text[], ARRAY['Integration and data-flow mapping','API contract and authentication design','Endpoint or connector implementation','Integration tests and usage notes']::text[]),
    ('saas-development', 'software-engineering-development', 'SaaS Development', 'SaaS Products', 'Build subscription software foundations around validated product requirements, account workflows, and the agreed billing and access integrations.', 'Layers', ARRAY['SaaS development','software as a service','subscription software','SaaS product']::text[], ARRAY['startups','b2b','enterprise']::text[], ARRAY['Product scope and tenancy requirements','Core SaaS workflows','Account and subscription integration plan','Release readiness and technical documentation']::text[]),
    ('ui-ux-design', 'software-engineering-development', 'UI/UX Design', 'Product Experience', 'Research and design usable digital experiences with clear user flows, responsive layouts, and implementation-ready interaction specifications.', 'Brush', ARRAY['UI design','UX design','product design','user experience']::text[], ARRAY['startups','ecommerce','b2b','enterprise']::text[], ARRAY['User and task discovery','Information architecture and user flows','Interface prototypes and design system guidance','Usability review and implementation handoff']::text[]),
    ('software-testing-quality-assurance', 'software-engineering-development', 'Software Testing & Quality Assurance', 'Quality Engineering', 'Create a focused quality plan and execute agreed functional, regression, and cross-device checks with clear findings and reproducible evidence.', 'TestTube2', ARRAY['software testing','quality assurance','QA testing','regression testing']::text[], ARRAY['startups','b2b','enterprise']::text[], ARRAY['Test scope and acceptance criteria','Functional and regression test execution','Issue evidence and prioritization','Release verification summary']::text[]),
    ('application-modernization', 'software-engineering-development', 'Application Modernization', 'Application Renewal', 'Review an existing application and plan targeted improvements to maintainability, usability, and supported dependencies without assuming a full rewrite.', 'Cpu', ARRAY['application modernization','legacy software','software renewal','application refactoring']::text[], ARRAY['b2b','enterprise','multi-location']::text[], ARRAY['Current application and dependency review','Modernization options and risk notes','Prioritized implementation roadmap','Agreed incremental updates and verification']::text[]),

    ('ai-chatbot-development', 'ai-business-automation', 'AI Chatbot Development', 'Customer Automation', 'Create a scoped website chatbot for common enquiries, approved knowledge sources, lead capture, and human handover with testing and ongoing tuning options.', 'Bot', ARRAY['AI chatbot','website chatbot','customer enquiry automation','knowledge base chatbot','lead capture']::text[], ARRAY['local-businesses','ecommerce','professional-services','b2b']::text[], ARRAY['Enquiry intents and handover requirements','Approved knowledge-base connection','Lead capture and human support handover','Conversation testing and optimization plan']::text[]),

    ('website-security-assessment', 'cybersecurity-data-protection', 'Website Security Assessment', 'Security Review', 'Review an authorized website configuration and common exposure areas, then provide prioritized observations and practical remediation guidance.', 'ShieldCheck', ARRAY['website security','security assessment','website risk review','security recommendations']::text[], ARRAY['local-businesses','ecommerce','b2b','professional-services']::text[], ARRAY['Written authorization and scope','Configuration and exposure review','Prioritized findings with evidence','Remediation guidance and retest scope proposal']::text[]),
    ('application-security', 'cybersecurity-data-protection', 'Application Security', 'Application Risk', 'Assess application security controls within an explicitly authorized scope and provide remediation-focused findings for the agreed application components.', 'ShieldCheck', ARRAY['application security','secure application review','app security controls']::text[], ARRAY['startups','b2b','enterprise']::text[], ARRAY['Authorization and application scope','Control and configuration review','Risk-ranked findings and evidence','Remediation recommendations']::text[]),
    ('api-security', 'cybersecurity-data-protection', 'API Security', 'API Risk', 'Review API access controls, data exposure risks, and documented usage paths within a defined authorized scope; no testing occurs without written approval.', 'Plug', ARRAY['API security','API access control','API data protection','secure API']::text[], ARRAY['startups','b2b','enterprise']::text[], ARRAY['Written authorization and API inventory','Authentication and access-control review','Data exposure and configuration observations','Prioritized remediation guidance']::text[]),
    ('vulnerability-assessment', 'cybersecurity-data-protection', 'Vulnerability Assessment', 'Authorized Assessment', 'Conduct a bounded vulnerability assessment only on explicitly authorized assets, with agreed techniques, exclusions, evidence handling, and reporting.', 'Search', ARRAY['vulnerability assessment','authorized security review','vulnerability remediation']::text[], ARRAY['b2b','enterprise','professional-services']::text[], ARRAY['Written authorization and asset list','Agreed assessment boundaries and exclusions','Risk-ranked observations with evidence','Remediation and validation recommendations']::text[]),
    ('security-monitoring', 'cybersecurity-data-protection', 'Security Monitoring', 'Monitoring Review', 'Review available security monitoring requirements and existing alerting processes to identify practical coverage and escalation improvements.', 'ShieldCheck', ARRAY['security monitoring','security alerting','monitoring process review']::text[], ARRAY['b2b','enterprise']::text[], ARRAY['Current monitoring and escalation review','Coverage and ownership observations','Alert-handling process recommendations','Documented next-step options']::text[]),
    ('identity-access-management', 'cybersecurity-data-protection', 'Identity & Access Management', 'Access Governance', 'Improve identity and access practices through role mapping, account lifecycle review, and least-privilege recommendations tailored to the agreed systems.', 'KeyRound', ARRAY['identity access management','IAM','user access review','least privilege']::text[], ARRAY['b2b','enterprise','multi-location']::text[], ARRAY['System and role inventory','Account lifecycle and access review','Role and permission recommendations','Implementation and verification checklist']::text[]),
    ('data-protection-solutions', 'cybersecurity-data-protection', 'Data Protection Solutions', 'Data Handling', 'Map how agreed business data is collected, accessed, retained, and shared, then recommend practical safeguards and handling procedures.', 'Database', ARRAY['data protection','data handling','data access controls','data security']::text[], ARRAY['b2b','enterprise','professional-services']::text[], ARRAY['Data-flow and access mapping','Retention and sharing observations','Safeguard recommendations','Operational handling guidance']::text[]),
    ('cybersecurity-consulting', 'cybersecurity-data-protection', 'Cybersecurity Consulting', 'Security Advisory', 'Provide scoped security advisory for technology decisions, risk priorities, and remediation planning without representing certification or guaranteed protection.', 'BriefcaseBusiness', ARRAY['cybersecurity consulting','security advisory','cybersecurity roadmap']::text[], ARRAY['startups','b2b','enterprise']::text[], ARRAY['Goals and current-state discussion','Risk and priority review','Practical security recommendations','Sequenced action plan']::text[]),

    ('annual-maintenance-contracts', 'managed-it-services-support', 'Annual Maintenance Contracts (AMC)', 'Planned Maintenance', 'Define a maintenance scope for agreed websites or applications, including recurring checks, update planning, and a documented request process.', 'Settings', ARRAY['annual maintenance contract','AMC','website AMC','application maintenance']::text[], ARRAY['local-businesses','professional-services','multi-location']::text[], ARRAY['Asset and maintenance scope inventory','Recurring maintenance checklist','Update and issue reporting process','Renewal and scope review checkpoints']::text[]),
    ('website-maintenance', 'managed-it-services-support', 'Website Maintenance', 'Website Care', 'Maintain agreed website components through scheduled updates, content support, routine checks, and documented change requests.', 'Laptop', ARRAY['website maintenance','website updates','website support','site care']::text[], ARRAY['local-businesses','ecommerce','professional-services']::text[], ARRAY['Website and dependency inventory','Scheduled updates and routine checks','Content or configuration changes by agreement','Maintenance activity summary']::text[]),
    ('application-support', 'managed-it-services-support', 'Application Support', 'Application Care', 'Support an agreed application through issue triage, reproducible diagnostics, and scoped fixes with availability and response expectations agreed in writing.', 'Headset', ARRAY['application support','software support','application troubleshooting']::text[], ARRAY['startups','b2b','enterprise']::text[], ARRAY['Application and support-scope handover','Issue intake and triage process','Agreed bug fixes or change requests','Support notes and recurring issue review']::text[]),
    ('database-support', 'managed-it-services-support', 'Database Support', 'Database Care', 'Provide scoped database assistance for configuration review, query or performance observations, and operational support within agreed access controls.', 'Database', ARRAY['database support','database administration','database performance review']::text[], ARRAY['b2b','startups','enterprise']::text[], ARRAY['Database environment and access review','Query or configuration observations','Agreed maintenance and support tasks','Change notes and verification summary']::text[]),
    ('technical-support-services', 'managed-it-services-support', 'Technical Support Services', 'Technical Assistance', 'Provide technical assistance for agreed systems through a clear intake process, documented troubleshooting, and support boundaries agreed with the owner.', 'Headset', ARRAY['technical support','IT support','troubleshooting services']::text[], ARRAY['local-businesses','professional-services','startups']::text[], ARRAY['Supported system and user scope','Request intake and issue categorization','Troubleshooting and agreed fixes','Resolution notes and follow-up recommendations']::text[]),
    ('it-infrastructure-monitoring', 'managed-it-services-support', 'IT Infrastructure Monitoring', 'Infrastructure Review', 'Review monitoring needs and available telemetry for agreed infrastructure, then document useful health indicators and escalation ownership.', 'Server', ARRAY['IT infrastructure monitoring','system health monitoring','infrastructure alerts']::text[], ARRAY['b2b','enterprise']::text[], ARRAY['Infrastructure inventory and monitoring goals','Health indicators and alert review','Ownership and escalation recommendations','Monitoring coverage summary']::text[]),
    ('dedicated-development-teams', 'managed-it-services-support', 'Dedicated Development Teams', 'Engineering Capacity', 'Plan a development engagement around agreed skills, responsibilities, collaboration routines, and deliverables; team composition is confirmed before commitment.', 'UsersRound', ARRAY['dedicated development team','development team extension','engineering team']::text[], ARRAY['startups','b2b','enterprise']::text[], ARRAY['Capability and delivery requirement discussion','Role and responsibility definition','Collaboration and review workflow','Scoped team proposal and onboarding plan']::text[]),
    ('managed-technology-services', 'managed-it-services-support', 'Managed Technology Services', 'Technology Operations', 'Coordinate recurring support for agreed technology assets and workflows with explicit service boundaries, ownership, and reporting expectations.', 'Settings', ARRAY['managed technology services','managed IT services','technology operations']::text[], ARRAY['local-businesses','multi-location','b2b']::text[], ARRAY['Technology and ownership inventory','Service scope and operating model','Recurring maintenance and reporting plan','Review and change-request process']::text[]),

    ('digital-transformation-consulting', 'business-consulting-digital-transformation', 'Digital Transformation Consulting', 'Transformation Planning', 'Assess business goals, existing workflows, and technology constraints to create a practical, phased digital transformation roadmap.', 'BriefcaseBusiness', ARRAY['digital transformation','technology transformation','digital roadmap']::text[], ARRAY['enterprise','multi-location','b2b']::text[], ARRAY['Business goal and workflow discovery','Current-state technology review','Prioritized transformation roadmap','Change and measurement considerations']::text[]),
    ('it-strategy-consulting', 'business-consulting-digital-transformation', 'IT Strategy Consulting', 'Technology Strategy', 'Align technology priorities with business objectives through a review of current capabilities, investment choices, dependencies, and decision criteria.', 'BriefcaseBusiness', ARRAY['IT strategy','technology strategy','IT roadmap']::text[], ARRAY['enterprise','b2b','startups']::text[], ARRAY['Business and technology priorities','Capability and dependency review','Options and decision criteria','Sequenced IT strategy recommendations']::text[]),
    ('business-process-consulting', 'business-consulting-digital-transformation', 'Business Process Consulting', 'Process Improvement', 'Map selected business processes and identify practical opportunities to reduce friction, clarify ownership, and improve workflow visibility.', 'Workflow', ARRAY['business process consulting','process improvement','workflow analysis']::text[], ARRAY['local-businesses','multi-location','enterprise']::text[], ARRAY['Process and stakeholder mapping','Current-state friction analysis','Improvement options and ownership','Implementation-ready process recommendations']::text[]),
    ('startup-technology-consulting', 'business-consulting-digital-transformation', 'Startup Technology Consulting', 'Startup Advisory', 'Help startup teams make grounded technology choices around product scope, delivery sequencing, integrations, and maintainable foundations.', 'BriefcaseBusiness', ARRAY['startup technology consulting','startup software advice','technology planning']::text[], ARRAY['startups']::text[], ARRAY['Product and team context review','Technology and build-versus-buy discussion','Delivery sequencing and risk notes','Practical next-step plan']::text[]),
    ('market-research-intelligence', 'business-consulting-digital-transformation', 'Market Research & Intelligence', 'Market Insight', 'Structure research into relevant markets, audiences, competitors, and demand signals to support defined business and marketing decisions.', 'Search', ARRAY['market research','competitor research','market intelligence','audience research']::text[], ARRAY['startups','ecommerce','b2b','enterprise']::text[], ARRAY['Research question and market definition','Source and competitor review','Audience and opportunity synthesis','Decision-focused findings and caveats']::text[]),
    ('business-intelligence-analytics', 'business-consulting-digital-transformation', 'Business Intelligence & Analytics', 'Reporting & Insights', 'Organize available business data into useful reporting, dashboards, and analysis for agreed operational or commercial questions; this is not advanced AI model development.', 'TrendingUp', ARRAY['business intelligence','BI dashboards','business analytics','reporting']::text[], ARRAY['b2b','ecommerce','multi-location','enterprise']::text[], ARRAY['Reporting goals and source review','Metric definitions and data quality notes','Dashboard or report design','Interpretation and handover guidance']::text[]),
    ('technology-modernization', 'business-consulting-digital-transformation', 'Technology Modernization', 'Modernization Roadmap', 'Review selected technology components and prioritize achievable modernization steps based on maintainability, compatibility, and business needs.', 'Cpu', ARRAY['technology modernization','legacy technology review','modernization roadmap']::text[], ARRAY['b2b','enterprise','multi-location']::text[], ARRAY['Current technology and dependency inventory','Modernization constraints and risks','Prioritized improvement options','Phased transition recommendations']::text[]),
    ('customer-experience-consulting', 'business-consulting-digital-transformation', 'Customer Experience Consulting', 'Customer Journeys', 'Review customer journeys and service touchpoints to identify practical improvements to clarity, consistency, and digital experience.', 'Star', ARRAY['customer experience consulting','customer journey','CX improvement']::text[], ARRAY['ecommerce','local-businesses','professional-services','multi-location']::text[], ARRAY['Customer journey and touchpoint mapping','Experience friction observations','Improvement priorities','Measurement and iteration suggestions']::text[]),
    ('enterprise-technology-consulting', 'business-consulting-digital-transformation', 'Enterprise Technology Consulting', 'Enterprise Advisory', 'Support enterprise technology decisions through scoped discovery, stakeholder alignment, option analysis, and documented recommendations.', 'Building2', ARRAY['enterprise technology consulting','enterprise IT advisory','technology governance']::text[], ARRAY['enterprise','b2b']::text[], ARRAY['Stakeholder and decision-context review','Architecture and capability considerations','Options, dependencies, and trade-offs','Decision-ready recommendation brief']::text[]),

    ('wildcard-advertising', 'wildcard-advertising-network', 'Wildcard Advertising', 'Wildcard Network', 'Plan a Wildcard advertising campaign using existing NearGrow Ads workflows and only confirmable placements, materials, and operational capacity.', 'Megaphone', ARRAY['Wildcard advertising','local campaign','advertising distribution']::text[], ARRAY['local-businesses','multi-location']::text[], ARRAY['Campaign objective and audience brief','Placement and material scope review','Campaign coordination through existing workflows','Available campaign reporting']::text[]),
    ('hyperlocal-advertising', 'wildcard-advertising-network', 'Hyperlocal Advertising', 'Local Reach', 'Plan geographically focused advertising based on confirmed target areas, available distribution options, and campaign requirements.', 'MapPinned', ARRAY['hyperlocal advertising','local advertising','neighborhood campaigns']::text[], ARRAY['local-businesses','multi-location']::text[], ARRAY['Target area and audience definition','Available channel and placement review','Campaign material and schedule coordination','Post-campaign activity summary']::text[]),
    ('brand-activation', 'wildcard-advertising-network', 'Brand Activation', 'On-the-Ground Campaigns', 'Coordinate a scoped brand activation using approved campaign materials, confirmed locations, and agreed operational responsibilities.', 'Star', ARRAY['brand activation','local brand campaign','offline brand experience']::text[], ARRAY['local-businesses','ecommerce','multi-location']::text[], ARRAY['Activation goals and audience brief','Location and operational feasibility review','Materials and activity coordination','Available evidence and campaign recap']::text[]),
    ('offline-campaign-management', 'wildcard-advertising-network', 'Offline Campaign Management', 'Offline Campaigns', 'Coordinate offline campaign planning and execution through confirmed suppliers, placements, timelines, and deliverables for each agreed campaign.', 'Megaphone', ARRAY['offline campaign management','offline advertising','print campaign coordination']::text[], ARRAY['local-businesses','multi-location','enterprise']::text[], ARRAY['Campaign brief and approved deliverables','Placement and supplier confirmation','Production and schedule coordination','Campaign closeout and available reporting']::text[]),
    ('delivery-partner-network', 'wildcard-advertising-network', 'Delivery Partner Network', 'Partner Coordination', 'Coordinate eligible delivery requests through the existing Wildcard partner workflows, subject to location, availability, and owner-approved operational capacity.', 'Truck', ARRAY['delivery partner network','campaign delivery','Wildcard partners']::text[], ARRAY['local-businesses','multi-location']::text[], ARRAY['Request and location eligibility review','Available partner and capacity confirmation','Delivery instructions and proof requirements','Completion status through existing workflows']::text[]),
    ('local-business-promotion', 'wildcard-advertising-network', 'Local Business Promotion', 'Local Promotion', 'Plan a local business promotion using approved campaign details and confirmed channels, with reach and availability described only when verified.', 'Store', ARRAY['local business promotion','community advertising','local campaign planning']::text[], ARRAY['local-businesses','multi-location']::text[], ARRAY['Business and offer brief','Local channel availability check','Campaign content and schedule coordination','Available engagement and activity reporting']::text[]),
    ('advertising-distribution', 'wildcard-advertising-network', 'Advertising Distribution', 'Campaign Distribution', 'Coordinate distribution of approved advertising materials using confirmed formats, locations, quantities, and existing operating procedures.', 'Truck', ARRAY['advertising distribution','campaign material distribution','offline distribution']::text[], ARRAY['local-businesses','multi-location','enterprise']::text[], ARRAY['Material and distribution requirement review','Location and capacity confirmation','Distribution coordination and available proof','Delivery status and campaign summary']::text[]),
    ('campaign-reporting', 'wildcard-advertising-network', 'Campaign Reporting', 'Campaign Insights', 'Summarize campaign activity using available, verifiable delivery and response information without estimating unmeasured reach or results.', 'TrendingUp', ARRAY['campaign reporting','advertising report','campaign activity summary']::text[], ARRAY['local-businesses','multi-location','ecommerce','b2b']::text[], ARRAY['Campaign objective and reporting scope','Available activity and evidence collection','Results summary with measurement caveats','Practical follow-up observations']::text[])
),
category_service_orders(category_id, slugs) AS (
  VALUES
    ('digital-marketing-advertising', ARRAY[
      'google-business-profile', 'local-seo', 'google-ads', 'social-media-marketing',
      'seo-content-marketing', 'meta-ads-performance-marketing', 'brand-identity-creative-design',
      'marketing-consultation', 'ecommerce-marketing', 'email-crm-marketing',
      'online-reputation-management', 'video-production-commercial-advertising'
    ]::text[]),
    ('software-engineering-development', ARRAY[
      'website-development', 'custom-software-development', 'mobile-app-development',
      'ecommerce-development', 'crm-business-management-systems', 'erp-development',
      'api-development-integration', 'ui-ux-design', 'enterprise-application-development',
      'saas-development', 'software-testing-quality-assurance', 'application-modernization'
    ]::text[]),
    ('ai-business-automation', ARRAY[
      'ai-chatbot-development', 'ai-automation'
    ]::text[]),
    ('cybersecurity-data-protection', ARRAY[
      'website-security-assessment', 'application-security', 'api-security',
      'vulnerability-assessment', 'security-monitoring', 'data-protection-solutions',
      'cybersecurity-consulting', 'identity-access-management'
    ]::text[]),
    ('managed-it-services-support', ARRAY[
      'annual-maintenance-contracts', 'website-maintenance', 'application-support',
      'technical-support-services', 'database-support', 'managed-technology-services',
      'it-infrastructure-monitoring', 'dedicated-development-teams'
    ]::text[]),
    ('business-consulting-digital-transformation', ARRAY[
      'digital-transformation-consulting', 'it-strategy-consulting',
      'business-process-consulting', 'startup-technology-consulting',
      'business-intelligence-analytics', 'technology-modernization',
      'market-research-intelligence', 'customer-experience-consulting',
      'enterprise-technology-consulting'
    ]::text[]),
    ('wildcard-advertising-network', ARRAY[
      'wildcard-advertising', 'hyperlocal-advertising', 'brand-activation',
      'offline-campaign-management', 'delivery-partner-network',
      'local-business-promotion', 'advertising-distribution', 'campaign-reporting'
    ]::text[])
),
category_service_ranks AS (
  SELECT category_id, service_slug, service_order
  FROM category_service_orders
  CROSS JOIN LATERAL unnest(slugs) WITH ORDINALITY AS ordered(service_slug, service_order)
),
priority_order(slug, display_order) AS (
  VALUES
    ('meta-ads-performance-marketing', 5),
    ('brand-identity-creative-design', 6),
    ('custom-software-development', 8),
    ('mobile-app-development', 9),
    ('ecommerce-development', 10),
    ('ai-chatbot-development', 11),
    ('annual-maintenance-contracts', 13)
),
prepared AS (
  SELECT
    portfolio.slug,
    portfolio.category_id,
    portfolio.title,
    portfolio.badge,
    portfolio.short_description,
    portfolio.icon,
    portfolio.search_keywords,
    portfolio.business_types,
    portfolio.deliverables,
    COALESCE(
      priority.display_order,
      14 + row_number() OVER (
        ORDER BY category.display_order, category_service_ranks.service_order, portfolio.slug
      ) - count(*) FILTER (WHERE priority.display_order IS NOT NULL) OVER (
        ORDER BY category.display_order, category_service_ranks.service_order, portfolio.slug
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
      )
    ) AS display_order
  FROM portfolio
  JOIN public.website_service_categories AS category
    ON category.slug = portfolio.category_id
  JOIN category_service_ranks
    ON category_service_ranks.category_id = portfolio.category_id
    AND category_service_ranks.service_slug = portfolio.slug
  LEFT JOIN priority_order AS priority
    ON priority.slug = portfolio.slug
),
drafts AS (
  SELECT
    slug,
    display_order,
    jsonb_build_object(
      'slug', slug,
      'title', title,
      'categoryId', category_id,
      'badge', badge,
      'featured', false,
      'megaMenuVisible', true,
      'shortDescription', short_description,
      'icon', icon,
      'deliverables', to_jsonb(deliverables),
      'searchKeywords', to_jsonb(search_keywords),
      'businessTypes', to_jsonb(business_types),
      'seoTitle', title || ' | NearGrow Ads',
      'seoDescription', short_description,
      'introduction', short_description || ' The engagement is scoped to your goals, current systems, and confirmed delivery requirements before work begins.',
      'problemStatement', short_description,
      'scope', to_jsonb(deliverables),
      'approach', jsonb_build_array(
        'Confirm business goals, current context, and delivery requirements.',
        'Agree the scope, responsibilities, deliverables, and review points before implementation.',
        'Validate completed work against the agreed criteria and provide a practical handover.'
      ),
      'engagementOptions', jsonb_build_array(
        'Project-based scope agreed after discovery',
        'Ongoing support or iteration by separate agreement'
      ),
      'faqs', jsonb_build_array(jsonb_build_object(
        'question', 'What is included in ' || title || '?',
        'answer', short_description || ' Final scope, deliverables, and responsibilities are confirmed with you before any work begins.'
      )),
      'relatedServices', '[]'::jsonb,
      'primaryCtaLabel', 'Request a custom quotation',
      'primaryCtaLink', '/get-started',
      'secondaryCtaLabel', 'Book a consultation',
      'secondaryCtaLink', '/get-started',
      'backgroundImageUrl', '',
      'backgroundEnabled', false,
      'backgroundFit', 'cover',
      'backgroundOpacity', 100,
      'backgroundPositionX', 50,
      'backgroundPositionY', 50,
      'displayOrder', display_order
    ) AS draft_content
  FROM prepared
)
INSERT INTO public.website_services (slug, display_order, status, draft_content, published_content)
SELECT slug, display_order, 'draft', draft_content, NULL
FROM drafts
ON CONFLICT (slug) DO NOTHING;

CREATE INDEX IF NOT EXISTS website_service_categories_active_order_idx
  ON public.website_service_categories (display_order, slug)
  WHERE active = true;

NOTIFY pgrst, 'reload schema';
