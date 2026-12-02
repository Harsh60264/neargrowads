export interface ServiceStructuredDataInput {
  origin: string;
  canonicalUrl: string;
  name: string;
  description: string;
  faqs: Array<{ question: string; answer: string }>;
}

export function buildServiceStructuredData({
  origin,
  canonicalUrl,
  name,
  description,
  faqs,
}: ServiceStructuredDataInput) {
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Service',
      '@id': `${canonicalUrl}#service`,
      name,
      description,
      url: canonicalUrl,
      provider: { '@id': `${origin}/#organization` },
      areaServed: { '@type': 'Country', name: 'India' },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Services', item: `${origin}/services` },
        { '@type': 'ListItem', position: 3, name, item: canonicalUrl },
      ],
    },
  ];

  const validFaqs = faqs.filter(({ question, answer }) => question.trim() && answer.trim());
  if (validFaqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonicalUrl}#faq`,
      mainEntity: validFaqs.map(({ question, answer }) => ({
        '@type': 'Question',
        name: question,
        acceptedAnswer: { '@type': 'Answer', text: answer },
      })),
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}
