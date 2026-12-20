import { resolveThemeImage, type PublicImageTheme, type ThemeImageFields, type ThemeImageSource, type ThemeImageVariants } from './themeImages';
import { GOOGLE_META_ADS_GUIDE } from './googleMetaAdsGuide';

export function resolveBlogImage(
  url: string | undefined,
  altText: string,
  variants: ThemeImageVariants | undefined,
  theme: PublicImageTheme,
): { image: ThemeImageFields & { url: string; altText: string }; source: ThemeImageSource } {
 const resolved = resolveThemeImage<ThemeImageFields>({ url: url ?? '', altText }, variants, theme);
 return {
   ...resolved,
   image: {
     ...resolved.image,
     url: resolved.image.url || '',
     altText: resolved.image.altText ?? altText,
   },
 };
}

export function blogAuthorDisplayName(author: { name?: string } | null | undefined): string {
  return typeof author?.name === 'string' && author.name.trim() ? author.name.trim() : 'Not assigned';
}

export interface BlogPost {
  id?: string;
  slug: string;
  status?: 'draft' | 'published';
  isFeatured?: boolean;
  featuredImage?: string;
  featuredImageAltText?: string;
  featuredImageVariants?: ThemeImageVariants;
  updatedAt?: string;
  metaTitle?: string;
  focusKeywords?: string[];
  socialTitle?: string;
  socialImage?: string;
  socialImageVariants?: ThemeImageVariants;
  faqs?: { question: string; answer: string }[];
  inlineImages?: {
    id?: string;
    url: string;
    altText: string;
    decorative?: boolean;
    caption: string;
    afterSection?: number;
    sectionId?: string;
    placement?: 'before-heading' | 'after-heading' | 'cursor' | 'section-end';
    width?: string;
    alignment?: 'left' | 'center' | 'right';
    layout?: 'standalone' | 'wrap-left' | 'wrap-right';
    spacingAbove?: number;
    spacingBelow?: number;
    imageVariants?: ThemeImageVariants;
  }[];
  title: string;
  excerpt: string;
  category: string;
  readTime: string;
  publishedDate: string;
  author: {
    name: string;
    role: string;
    imageUrl?: string;
    imageVariants?: ThemeImageVariants;
  };
  contentSections: {
    id?: string;
    heading: string;
    paragraphs: string[];
    callout?: string;
  }[];
  relatedServiceSlug: string;
  metaDescription: string;
}

export const MOBILE_WEBSITE_CONVERSION_GUIDE: BlogPost & { status: 'published'; updatedAt: string } = {
  slug: 'mobile-website-conversion-mistakes',
  title: '5 Mobile Website Mistakes That Make Enquiries Harder',
  excerpt:
    'Check five practical sources of friction on mobile websites, from slow pages and difficult forms to contact options that are hard to use.',
  category: 'Website Development',
  readTime: '5 min read',
  publishedDate: 'September 14, 2026',
  author: {
    name: 'NearGrow Ads Engineering Team',
    role: 'Frontend & UX Architects',
  },
  metaTitle: '5 Mobile Website Mistakes That Cost You Enquiries',
  metaDescription:
    'Find out where phone visitors give up before getting in touch. Check five common mobile website problems and learn how to make enquiries easier.',
  focusKeywords: [
    'mobile website conversion',
    'mobile website usability mistakes',
    'mobile enquiry form usability',
    'tap-to-call website',
  ],
  relatedServiceSlug: 'website-development',
  status: 'published',
  updatedAt: '2026-09-14T09:00:00.000Z',
  faqs: [
    {
      question: 'How can I make website enquiries easier on mobile?',
      answer:
        'Make the next step visible, keep forms focused on necessary details, use clear labels and error messages, and test contact links on a phone.',
    },
    {
      question: 'What should I check on a mobile enquiry form?',
      answer:
        'Check that fields are easy to tap, labels remain visible, the keyboard suits each field, validation explains how to fix an error, and submitted forms show a clear confirmation.',
    },
    {
      question: 'Should a mobile website use a sticky contact button?',
      answer:
        'It can help when it stays unobtrusive, works with assistive technology and does not cover content, form controls or the browser’s safe areas.',
    },
  ],
  contentSections: [
    {
      heading: 'Start with the enquiry journey',
      paragraphs: [
        'A phone visitor should be able to understand what the business offers, decide whether it fits, and find a usable next step. Review the complete journey on a real phone, not only in a desktop preview.',
        'These five checks focus on common sources of friction. For help planning a responsive site, see [NearGrow Ads website development](/services/website-development).',
      ],
    },
    {
      heading: '1. Slow or unstable pages',
      paragraphs: [
        'Large images, unnecessary scripts and layout shifts can make a page feel difficult to use on a mobile connection. Resize and compress images, defer non-essential work, and check that important text and controls remain available while the page loads.',
        'Test the page on more than one device and connection. A fast desktop result does not tell you how the same page behaves on a phone.',
      ],
    },
    {
      heading: '2. Navigation that is hard to use',
      paragraphs: [
        'Small tap targets, crowded menus, tiny text and horizontal scrolling make it harder to find services or contact details. Keep the menu clear, use readable type, and make interactive controls comfortable to tap.',
        'Check that banners and sticky headers do not hide the page heading, form fields or primary action while someone scrolls.',
      ],
    },
    {
      heading: '3. Forms that take too much effort',
      paragraphs: [
        'Ask only for information needed to respond. Give every field a visible label, use suitable input types, preserve entered values after validation errors, and explain how to correct a problem.',
        'Try completing the form with one hand and the on-screen keyboard open. Confirm that the submit button and success message remain visible and understandable.',
      ],
    },
    {
      heading: '4. Contact options that are not phone-friendly',
      paragraphs: [
        'Make phone numbers real tap-to-call links and ensure email addresses open a message composer. If the business supports messaging, provide a clear link and explain what customers can expect after contacting the team.',
        'Test each link on a phone and confirm that it opens the intended app or action rather than a broken page.',
      ],
    },
    {
      heading: '5. Pop-ups or sticky elements that block the next step',
      paragraphs: [
        'Prompts, cookie notices and fixed bars can cover content or controls when the screen is short. Keep them dismissible, prevent them from overlapping forms, and check that closing one does not move the page unexpectedly.',
        'A simple mobile review is to open the page, scroll to the contact form, enter sample information and submit it. Note every point where the task becomes unclear or obstructed.',
      ],
    },
  ],
};

export const PRACTICAL_AI_AUTOMATION_GUIDE: BlogPost & { status: 'published'; updatedAt: string } = {
  slug: 'practical-ai-automation-for-small-business',
  title: 'Practical AI Automation for Small Businesses: Useful Examples',
  excerpt:
    'Explore small, reviewable workflows for handling enquiries and routine information, with people responsible for exceptions and customer decisions.',
  category: 'AI & Automation',
  readTime: '6 min read',
  publishedDate: 'August 22, 2026',
  author: {
    name: 'NearGrow Ads Automation Team',
    role: 'Workflow Engineers',
  },
  metaTitle: 'AI Automation for Small Businesses | Practical Examples',
  metaDescription:
    'See which repetitive tasks a small team can automate, where a human should review the work and how to start with one manageable workflow.',
  focusKeywords: [
    'AI automation for small businesses',
    'small business workflow automation',
    'AI automation examples',
    'human review in AI workflows',
  ],
  relatedServiceSlug: 'ai-automation',
  status: 'published',
  updatedAt: '2026-08-22T09:00:00.000Z',
  faqs: [
    {
      question: 'What are practical AI automation examples for a small business?',
      answer:
        'A team might classify incoming enquiries for review, draft a summary of a long request, or route a completed form to the person responsible. Start only when the process and data handling are understood.',
    },
    {
      question: 'Which business task should I automate first?',
      answer:
        'Choose a frequent, clearly defined task with a measurable completion step, a person who owns exceptions and a safe manual fallback.',
    },
    {
      question: 'Should AI send customer responses without review?',
      answer:
        'Not by default. Review customer-facing drafts and keep a human decision-maker for sensitive, ambiguous or consequential requests.',
    },
  ],
  contentSections: [
    {
      heading: 'Start with a repeatable workflow',
      paragraphs: [
        'Begin with a frequent, structured task such as capturing a form enquiry, routing it to the right person, and sending a timely response. Keep a person responsible for decisions and exceptions.',
        'The goal is to make a defined process easier to manage, not to automate every conversation. See [NearGrow Ads AI automation services](/services/ai-automation) for the current service scope.',
      ],
    },
    {
      heading: 'Example: sort and route incoming enquiries',
      paragraphs: [
        'A workflow can place new enquiries in one queue, identify fields such as topic or requested service, and notify the appropriate team member. A person should confirm uncertain classifications and handle requests that do not fit the agreed categories.',
        'Record the source and status needed for follow-up, and avoid collecting extra personal information just because a tool can process it.',
      ],
    },
    {
      heading: 'Example: prepare summaries for staff review',
      paragraphs: [
        'A tool can draft a short summary of a long enquiry, meeting note or support thread so a team member can review the original and decide what to do next. Keep the source available and make it clear that the summary is a draft.',
        'Do not treat generated text as a verified fact or send it to a customer without the review appropriate to the task.',
      ],
    },
    {
      heading: 'Keep a person in control',
      paragraphs: [
        'Set clear limits for what the workflow may do, who can approve an action, and how the team can pause or correct it. Human review is especially important when an answer could affect money, access, safety or a customer commitment.',
        'Check the tool’s data handling, user permissions and retention settings before sending business or customer information to it.',
      ],
    },
    {
      heading: 'Test one workflow before expanding',
      paragraphs: [
        'Write down the expected input, output, owner and failure path. Test ordinary cases and edge cases, keep a manual fallback, and review errors and staff feedback before adding another workflow.',
        'If a workflow cannot be checked or safely stopped, simplify it before connecting it to more systems.',
      ],
    },
  ],
};

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: 'google-business-profile-optimization-guide',
    title: 'The Google Business Profile Optimization Playbook for Growing Brands',
    excerpt:
      'A practical, step-by-step audit of profile categories, content, and review operations for brands managing one or more business locations.',
    category: 'Google Maps & Multi-Location Search',
    readTime: '6 min read',
    publishedDate: 'October 10, 2026',
    author: {
      name: 'NearGrow Ads Growth Team',
      role: 'Search Growth Specialists',
    },
    metaDescription:
      'Learn how to manage Google Business Profiles to strengthen search visibility, maintain accurate location information, and earn customer trust.',
    relatedServiceSlug: 'google-business-profile',
    contentSections: [
      {
        heading: 'Why Google Maps Is Often Your Real Homepage',
        paragraphs: [
          'For many customers, a Google Business Profile is an important first touchpoint before they visit a website, contact a team, or visit a business location. They use the category, location details, opening hours, photos, and review responses to decide whether a business fits their needs.',
          'When profiles are neglected or contain conflicting business information, customers can lose confidence and search platforms may show less useful results. Consistent profile management becomes especially important as a brand adds locations.',
        ],
      },
      {
        heading: '1. Audit Your Primary and Secondary Categories',
        paragraphs: [
          'Your primary category is the single heaviest ranking signal in the Google local algorithm. A common mistake is choosing an overly broad category or stacking conflicting ones.',
          'If you are an artisanal bakery that also serves coffee, setting your primary category to "Bakery" and adding "Cafe" as a secondary category signals both offerings clearly to Google search crawlers without diluting your core ranking.',
        ],
        callout:
          'Pro tip: Review the categories used by relevant competitors in each market before choosing the most accurate categories for your business.',
      },
      {
        heading: '2. The Reality of Customer Reviews',
        paragraphs: [
          'Google looks for three review attributes: velocity (steady incoming reviews over time), diversity (different customers commenting on specific services), and owner response consistency.',
          'Never buy reviews or use automated bots. Google regularly purges fake reviews and can suspend listings without warning. Instead, establish a lightweight routine where happy in-store or post-service customers receive a direct link to leave honest feedback.',
        ],
      },
      {
        heading: '3. Weekly Updates and Visual Proof',
        paragraphs: [
          'Treat your Google Business Profile like a micro-publication. Upload genuine photos of your team at work, your retail storefront, recent projects, and seasonal updates every week. This active heartbeat signals to Google’s algorithm that your business is thriving and open for business.',
        ],
      },
    ],
  },
  {
    slug: 'local-seo-vs-google-ads-guide',
    title: 'Local SEO vs. Google Ads: Which Strategy Should Your Business Prioritize?',
    excerpt:
      'Compare timeline, cost structure, sustainability, and buyer intent between paid search ads and organic local search to allocate your budget wisely.',
    category: 'Marketing Strategy',
    readTime: '7 min read',
    publishedDate: 'September 28, 2026',
    author: {
      name: 'NearGrow Ads Strategy Team',
      role: 'Growth & Acquisition',
    },
    metaDescription:
      'Should you invest in Local SEO or Google Ads first? Compare timelines, cost structures, and ROI factors to make the right choice for your business.',
    relatedServiceSlug: 'google-ads',
    contentSections: [
      {
        heading: 'Understanding the Core Difference',
        paragraphs: [
          'The debate between SEO and Paid Advertising is rarely an either/or choice, but rather a question of timing and cash flow reality. Google Ads rents commercial placement at the very top of search results immediately; Local SEO builds permanent organic equity that continues producing inquiries long after upfront work is completed.',
          'If your business needs inquiries within 72 hours to sustain overhead, Google Ads is the immediate answer. If your goal is to reduce your cost per acquisition over the next two years, Local SEO is non-negotiable.',
          'Before allocating budget, compare [Local SEO](/services/local-seo) and [Google Ads](/services/google-ads) against the markets you can serve, the customer action you need, and the evidence available for your offer.',
        ],
      },
      {
        heading: 'When to Prioritize Google Ads First',
        paragraphs: [
          'Google Ads shines when: you have clear profit margins to absorb initial testing clicks, you are entering a brand new geographic territory where your domain has zero authority, or your service has urgent buying intent (e.g. emergency repairs, urgent legal support, immediate B2B procurement).',
          'The key discipline with Google Ads is avoiding broad match traps. You must ruthlessly filter negative keywords so you only pay for searchers who are ready to book or purchase.',
        ],
      },
      {
        heading: 'When to Prioritize Local SEO First',
        paragraphs: [
          'Local SEO is ideal when your customer search volume is steady, you serve a defined radius (e.g. 10–25 km), and your business model relies on sustainable, compounding margins rather than high-margin blitz scaling.',
          'By creating localized service pages and building verified business citations, you earn high rankings that do not vanish when your monthly ad spend pauses.',
        ],
        callout:
          'The hybrid model: Use Google Ads in Month 1–3 to capture immediate business while building out your Local SEO assets. As organic rankings climb, gradually reduce paid ad spend on low-margin keywords.',
      },
    ],
  },
  MOBILE_WEBSITE_CONVERSION_GUIDE,
  PRACTICAL_AI_AUTOMATION_GUIDE,
  GOOGLE_META_ADS_GUIDE,
];
