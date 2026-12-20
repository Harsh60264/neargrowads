import { createHash } from 'node:crypto';
import { SEO_AUDIT_BASELINE_HASHES, type SeoBaselineHashes } from './seoAuditBaselineHashes';
import {
  getPreservedPublicSeoMetadata,
  getPublicSeoMetadata,
  normalizePublicSeoPath,
} from '../src/data/publicSeoMetadata';

export interface PublicPageMetadataResolution {
  found: boolean;
  title: string;
  description: string;
  image: string;
  noindex: boolean;
}

export function applyProposedPublicSeoMetadata(
  pathname: string,
  resolved: PublicPageMetadataResolution,
  baselineHashes: Readonly<Record<string, SeoBaselineHashes>> = SEO_AUDIT_BASELINE_HASHES,
): PublicPageMetadataResolution {
  if (!resolved.found) return resolved;
  const normalized = normalizePublicSeoPath(pathname);
  const preserved = getPreservedPublicSeoMetadata(normalized);
  if (preserved) return { ...resolved, ...preserved };

  const proposed = getPublicSeoMetadata(normalized);
  if (!proposed) return resolved;

  const baseline = baselineHashes[normalized];
  const isCatalogueItem = normalized === '/gmb-audit' || /^\/catalogue\/[a-z0-9-]+$/.test(normalized);
  if (!baseline || isCatalogueItem) return { ...resolved, ...proposed };

  const currentTitleHash = createHash('sha256').update(resolved.title).digest('hex');
  const currentDescriptionHash = createHash('sha256').update(resolved.description).digest('hex');
  return {
    ...resolved,
    title: currentTitleHash === baseline.title ? proposed.title : resolved.title,
    description: currentDescriptionHash === baseline.description ? proposed.description : resolved.description,
  };
}
