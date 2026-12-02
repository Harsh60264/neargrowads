# NearGrow Ads — SEO Architecture

## Current implementation

- The site uses a React single-page application with an Express/Vercel handler for dynamic public pages and sitemap generation.
- The XML sitemap is generated at `/sitemap.xml`. The production audit on 2026-12-02 found 25 listed URLs, all returning HTTP 200; the migrated advertising-history article is included and its old path is not.
- The canonical host is `https://www.neargrowads.com`. The exact legacy article path on both www and non-www hosts redirects directly to its canonical blog URL with HTTP 301.
- The public robots file allows crawling and references the canonical sitemap. Robots directives do not provide access control; private routes and data must remain protected by authorization.
- Existing Organization and WebSite structured data are present. Schema coverage and factual properties still require a page-by-page validation against visible content and verified business records.

## Known limitations

- In the production audit, 25 tested page responses contained an empty React root and no initial page heading/body content. Client hydration displayed content, but important content is not currently present in the initial HTML.
- Static public routes returned generic or non-self-referencing canonicals in initial HTML. Local routing changes now send those pages through the existing metadata handler; the production result has not been verified because these changes are not deployed.
- No Search Console/GA4 exports, Hostinger backup, complete link crawl, or Core Web Vitals data were available. Do not infer search demand, rankings, traffic, historical content, or performance scores without those sources.

See the dated [SEO audit and action plan](./seo-audit-report-2026-12-02.md) for measured findings, priorities, and next steps.
