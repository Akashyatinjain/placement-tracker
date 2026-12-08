import net from 'node:net';
import dns from 'node:dns/promises';

const PRIVATE_IPV4_CIDRS = [
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^0\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
];

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  '169.254.169.254',
  '0.0.0.0',
  '[::1]',
  '::1',
]);

export function isPrivateIp(ip) {
  if (!ip) return true;
  if (ip === '::1' || ip === '::') return true;
  const normalized = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (net.isIPv4(normalized)) {
    return PRIVATE_IPV4_CIDRS.some((rx) => rx.test(normalized));
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80') || lower === '::1';
  }
  return true;
}

/**
 * Validates external URLs (e.g., job imports, portfolio links) against SSRF risks.
 * Blocks non-http(s), credentials in URL, localhost, private IPv4/IPv6 ranges, and cloud metadata endpoints.
 */
export function validateSafeExternalUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, reason: 'URL is required' };
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'Malformed URL' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, reason: 'Only HTTP/HTTPS URLs are permitted' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Credentials inside URL are prohibited' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return { valid: false, reason: 'Internal or metadata hosts are blocked' };
  }
  if (net.isIP(hostname) && isPrivateIp(hostname)) {
    return { valid: false, reason: 'Private IP addresses are blocked' };
  }

  return { valid: true, url: parsed.toString(), hostname };
}

/**
 * Performs DNS resolution check to prevent DNS rebinding SSRF before outbound fetches.
 */
export async function resolveAndVerifyPublicUrl(rawUrl) {
  const check = validateSafeExternalUrl(rawUrl);
  if (!check.valid) return check;
  try {
    if (!net.isIP(check.hostname)) {
      const addresses = await dns.lookup(check.hostname, { all: true });
      for (const addr of addresses) {
        if (isPrivateIp(addr.address)) {
          return { valid: false, reason: 'Target host resolved to a private IP address' };
        }
      }
    }
    return check;
  } catch {
    return { valid: false, reason: 'Unable to resolve external hostname safely' };
  }
}

const ALLOWED_REDIRECT_PREFIXES = [
  '/dashboard',
  '/onboarding',
  '/applications',
  '/opportunities',
  '/placements',
  '/interviews',
  '/offers',
  '/coding',
  '/dsa',
  '/resumes',
  '/roadmap',
  '/networking',
  '/calendar',
  '/tasks',
  '/analytics',
  '/assistant',
  '/integrations',
  '/notifications',
  '/settings',
  '/help',
  '/coordinator',
  '/admin',
];

export function sanitizeRedirectPath(nextPath, fallback = '/dashboard') {
  if (!nextPath || typeof nextPath !== 'string') return fallback;
  const trimmed = nextPath.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  const cleanPath = trimmed.split('?')[0];
  const allowed = ALLOWED_REDIRECT_PREFIXES.some((prefix) => cleanPath === prefix || cleanPath.startsWith(`${prefix}/`));
  return allowed ? trimmed : fallback;
}
