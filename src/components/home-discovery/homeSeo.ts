/** Integrate through the existing homepage metadata resolver, on / only. */
export const homeSeo = {
  title: "NearGrow Ads | Digital Marketing, Software & AI Services",
  description:
    "NearGrow Ads is a New Delhi agency serving businesses worldwide with SEO, paid ads, web and app development, AI automation, cybersecurity and managed IT.",
  canonical: "https://www.neargrowads.com/",
  image: "https://www.neargrowads.com/home-discovery/home-share.jpg",
  imageAlt:
    "Grow your business with NearGrow Ads. Digital marketing, software development, AI and IT services.",
  imageWidth: 1200,
  imageHeight: 630,
} as const;
export const homePageNode = {
  "@type": "WebPage",
  "@id": homeSeo.canonical + "#webpage",
  url: homeSeo.canonical,
  name: homeSeo.title,
  description: homeSeo.description,
  inLanguage: "en",
  isPartOf: { "@id": homeSeo.canonical + "#website" },
  about: { "@id": homeSeo.canonical + "#organization" },
  image: homeSeo.image,
} as const;
