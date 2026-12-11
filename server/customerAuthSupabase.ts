export const CUSTOMER_AUTH_PREVIEW_BRANCH = 'release/partner-android-20261211';
export const CUSTOMER_AUTH_PRODUCTION_PROJECT_REF = 'axbjzmdokfoftzfgwiql';

export interface CustomerAuthSupabaseConfiguration {
  url: string;
  anonKey?: string;
  usesProductionPreview: boolean;
}

function readJwtClaims(value: string): Record<string, unknown> | undefined {
  const parts = value.split('.');
  if (parts.length !== 3 || !parts[1]) return undefined;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return typeof parsed === 'object' && parsed !== null
      ? parsed as Record<string, unknown>
      : undefined;
  } catch {
    return undefined;
  }
}

function validateProductionAnonKey(value: string): void {
  if (value !== value.trim() || value.length < 20) {
    throw new Error('CUSTOMER_AUTH_PREVIEW_SUPABASE_ANON_KEY is invalid.');
  }

  const claims = readJwtClaims(value);
  if (!claims) return;

  if (claims.role !== 'anon') {
    throw new Error('CUSTOMER_AUTH_PREVIEW_SUPABASE_ANON_KEY must be an anon key.');
  }

  const claimRef = typeof claims.ref === 'string'
    ? claims.ref
    : typeof claims.iss === 'string'
      ? (() => {
        try {
          const issuer = new URL(claims.iss as string);
          return issuer.hostname.endsWith('.supabase.co')
            ? issuer.hostname.slice(0, -'.supabase.co'.length)
            : undefined;
        } catch {
          return undefined;
        }
      })()
      : undefined;
  if (claimRef && claimRef !== CUSTOMER_AUTH_PRODUCTION_PROJECT_REF) {
    throw new Error('CUSTOMER_AUTH_PREVIEW_SUPABASE_ANON_KEY is not bound to the approved Production project.');
  }
}

function validateProductionUrl(value: string): void {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('CUSTOMER_AUTH_PREVIEW_SUPABASE_URL must identify the approved Production project.');
  }
  const authority = /^https:\/\/([^/?#]*)/i.exec(value)?.[1];
  if (value !== value.trim() ||
    url.protocol !== 'https:' ||
    url.hostname !== `${CUSTOMER_AUTH_PRODUCTION_PROJECT_REF}.supabase.co` ||
    authority !== `${CUSTOMER_AUTH_PRODUCTION_PROJECT_REF}.supabase.co` ||
    (url.pathname !== '/' && url.pathname !== '') ||
    value.includes('?') ||
    value.includes('#') ||
    url.username ||
    url.password ||
    url.port) {
    throw new Error('CUSTOMER_AUTH_PREVIEW_SUPABASE_URL must identify the approved Production project.');
  }
}

export function resolveCustomerAuthSupabaseConfiguration(
  environment: NodeJS.ProcessEnv,
): CustomerAuthSupabaseConfiguration {
  const branch = environment.CUSTOMER_AUTH_PREVIEW_BRANCH;
  const previewUrl = environment.CUSTOMER_AUTH_PREVIEW_SUPABASE_URL;
  const previewAnonKey = environment.CUSTOMER_AUTH_PREVIEW_SUPABASE_ANON_KEY;
  const hasPreviewOverride = Boolean(branch || previewUrl || previewAnonKey);

  if (!hasPreviewOverride) {
    const url = environment.SUPABASE_URL;
    if (!url) throw new Error('Supabase Auth is not configured.');
    return {
      url,
      anonKey: environment.SUPABASE_ANON_KEY,
      usesProductionPreview: false,
    };
  }

  const vercelBranch = environment.VERCEL_GIT_COMMIT_REF;
  if (environment.VERCEL_ENV !== 'preview' ||
    branch !== CUSTOMER_AUTH_PREVIEW_BRANCH ||
    (vercelBranch && vercelBranch !== CUSTOMER_AUTH_PREVIEW_BRANCH)) {
    throw new Error('Production customer authentication is only enabled for the approved release Preview.');
  }
  if (!previewUrl) {
    throw new Error('CUSTOMER_AUTH_PREVIEW_SUPABASE_URL is not configured.');
  }
  validateProductionUrl(previewUrl);
  if (previewAnonKey) validateProductionAnonKey(previewAnonKey);

  return {
    url: previewUrl,
    anonKey: previewAnonKey,
    usesProductionPreview: true,
  };
}

export async function customerAuthSupabaseRequest(
  pathname: string,
  init: RequestInit = {},
  accessToken?: string,
  environment: NodeJS.ProcessEnv = process.env,
): Promise<Response> {
  const configuration = resolveCustomerAuthSupabaseConfiguration(environment);
  if (!configuration.anonKey) {
    throw new Error('Supabase Auth anon key is not configured.');
  }

  const headers = new Headers(init.headers);
  headers.set('apikey', configuration.anonKey);
  headers.set('Content-Type', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);

  return fetch(
    `${configuration.url.replace(/\/+$/, '')}/auth/v1/${pathname.replace(/^\/+/, '')}`,
    { ...init, headers },
  );
}
