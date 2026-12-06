import { createHash } from 'node:crypto';

export type SecurityNotificationSeverity = 'informational' | 'low' | 'medium' | 'high' | 'critical';

export interface SecurityNotificationContent {
  incidentReference: string;
  severity: SecurityNotificationSeverity;
  detectedAt: string;
  title: string;
  endpoint: string;
  details: string;
  relatedRequests: number;
  observedClientIp?: string;
  mitigationStatus: string;
  recommendedAction: string;
  dashboardUrl: string;
}

export interface SecurityNotificationEmail {
  subject: string;
  text: string;
  html: string;
}

export interface SecurityEmailAttemptResult {
  ok: boolean;
  attempts: number;
  status?: number;
  failureCode?: 'network_error' | 'provider_error';
}

function safeText(value: string, maxLength: number): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/-]+=*/gi, '$1 [redacted]')
    .replace(/\b(password|passwd|token|secret|api[\s_-]?key|credential|cookie|authorization|jwt|session[\s_-]?id)\b\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1=[redacted]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted-email]')
    .slice(0, maxLength);
}

function safeEndpoint(value: string): string {
  const endpoint = safeText(value, 160).split(/[?#]/, 1)[0].trim();
  return /^\/?[a-zA-Z0-9._/-]{1,160}$/.test(endpoint) ? endpoint : 'Not available';
}

function safeMaskedIp(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return /^(?:(?:\d{1,3}\.){3}0\/24|[0-9a-f:]+::\/64)$/i.test(value)
    ? value
    : undefined;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeDashboardUrl(value: string): string {
  try {
    const url = new URL(value);
    const localOrigin = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
    const approvedSiteOrigin = url.protocol === 'https:' && /(?:^|\.)neargrowads\.com$/i.test(url.hostname);
    if (!localOrigin && !approvedSiteOrigin) {
      return 'https://www.neargrowads.com/admin/security-monitoring';
    }
    return new URL('/admin/security-monitoring', url.origin).toString();
  } catch {
    return 'https://www.neargrowads.com/admin/security-monitoring';
  }
}

export function securityNotificationIdempotencyKey(dedupeKey: string): string {
  return `security-${createHash('sha256').update(dedupeKey).digest('hex')}`;
}

export function buildSecurityNotificationEmail(
  input: SecurityNotificationContent,
): SecurityNotificationEmail {
  const severity = input.severity;
  const incidentReference = /^[A-Za-z0-9_-]{1,48}$/.test(input.incidentReference)
    ? input.incidentReference
    : 'Reference unavailable';
  const timestamp = Number.isFinite(Date.parse(input.detectedAt))
    ? new Date(input.detectedAt).toISOString()
    : new Date(0).toISOString();
  const title = safeText(input.title, 120) || 'Security notification';
  const endpoint = safeEndpoint(input.endpoint);
  const details = safeText(input.details, 2000) || 'No sanitized incident details are available.';
  const relatedRequests = Number.isSafeInteger(input.relatedRequests) && input.relatedRequests >= 0
    ? input.relatedRequests
    : 0;
  const clientIp = safeMaskedIp(input.observedClientIp);
  const mitigationStatus = safeText(input.mitigationStatus, 200) || 'Status requires administrator review.';
  const recommendedAction = safeText(input.recommendedAction, 300) || 'Review the incident in Security Monitoring.';
  const dashboardUrl = safeDashboardUrl(input.dashboardUrl);
  const fields: Array<[string, string]> = [
    ['Incident reference', incidentReference],
    ['Severity', severity.toUpperCase()],
    ['Detected', timestamp],
    ['Affected endpoint', endpoint],
    ['Related requests', String(relatedRequests)],
    ...(clientIp ? [['Observed client IP (masked)', clientIp] as [string, string]] : []),
    ['Mitigation status', mitigationStatus],
    ['Recommended action', recommendedAction],
  ];
  const text = [
    'NearGrow Ads · Security Monitoring',
    title,
    '',
    ...fields.map(([label, value]) => `${label}: ${value}`),
    '',
    `Sanitized incident details: ${details}`,
    '',
    `Open Security Monitoring: ${dashboardUrl}`,
    'This message contains no credentials, authorization headers, or raw request bodies.',
  ].join('\n');
  const rows = fields.map(([label, value]) =>
    `<tr><th align="left" style="padding:10px 12px;color:#526174;font-size:13px;font-weight:600;border-bottom:1px solid #e5eaf0">${escapeHtml(label)}</th><td style="padding:10px 12px;color:#071426;font-size:13px;border-bottom:1px solid #e5eaf0">${escapeHtml(value)}</td></tr>`,
  ).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head><body style="margin:0;background:#f3f6f8;font-family:Arial,Helvetica,sans-serif;color:#071426"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f6f8;padding:28px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border:1px solid #dfe7ea;border-radius:16px;overflow:hidden"><tr><td style="padding:24px 28px;background:#071426;border-bottom:4px solid #008A55"><p style="margin:0;color:#45A849;font-size:12px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase">NearGrow Ads · Security Monitoring</p><h1 style="margin:12px 0 0;color:#ffffff;font-size:23px;line-height:1.35">${escapeHtml(title)}</h1></td></tr><tr><td style="padding:24px 28px"><p style="margin:0 0 18px;color:#526174;font-size:14px;line-height:1.65">A security indicator was recorded for administrator review. Rejected requests are not evidence of a successful breach.</p><p style="margin:0 0 18px"><span style="display:inline-block;padding:6px 11px;background:${severity === 'critical' || severity === 'high' ? '#fff1dc' : '#e8f5ed'};color:${severity === 'critical' || severity === 'high' ? '#8a4c00' : '#006b42'};border-radius:999px;font-size:12px;font-weight:700;text-transform:uppercase">${escapeHtml(severity)}</span></p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">${rows}</table><div style="margin:20px 0 0;padding:16px;background:#f5f8fa;border-left:3px solid #F5A623;border-radius:6px"><p style="margin:0 0 6px;color:#071426;font-size:13px;font-weight:700">Sanitized incident details</p><p style="margin:0;color:#344256;font-size:13px;line-height:1.65;overflow-wrap:anywhere">${escapeHtml(details)}</p></div><p style="margin:22px 0 0"><a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;padding:12px 18px;background:#008A55;color:#ffffff;border-radius:8px;text-decoration:none;font-size:14px;font-weight:700">Review in Security Monitoring</a></p></td></tr><tr><td style="padding:16px 28px;background:#f5f8fa;color:#647286;font-size:11px;line-height:1.6">Automated security notification · Never reply with passwords, API keys, session tokens, or request payloads.</td></tr></table></td></tr></table></body></html>`;
  return {
    subject: `NearGrow Ads security alert: ${title}`,
    text,
    html,
  };
}

export async function sendSecurityEmailWithRetry(
  sendAttempt: (attempt: number) => Promise<Response>,
  wait: (milliseconds: number) => Promise<void> = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds)),
): Promise<SecurityEmailAttemptResult> {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await sendAttempt(attempt);
      if (response.ok) return { ok: true, attempts: attempt, status: response.status };
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt === maxAttempts) {
        return {
          ok: false,
          attempts: attempt,
          status: response.status,
          failureCode: 'provider_error',
        };
      }
    } catch {
      if (attempt === maxAttempts) {
        return { ok: false, attempts: attempt, failureCode: 'network_error' };
      }
    }
    await wait(attempt * 250);
  }
  return { ok: false, attempts: maxAttempts, failureCode: 'network_error' };
}
