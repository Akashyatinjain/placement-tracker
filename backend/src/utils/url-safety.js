import net from 'node:net';
import dns from 'node:dns/promises';

export { sanitizeRedirectPath } from '@placepilot/backend/utils/sanitize';

const PRIVATE_IPV4_CIDRS = [
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^0\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
  /^192\.(0\.(0|2)|88\.99)\./,
  /^198\.(1[89]\.|51\.100\.)/,
  /^203\.0\.113\./,
  /^(22[4-9]|23\d|24\d|25[0-5])\./,
];

const ipv6GlobalUnicast = new net.BlockList();
ipv6GlobalUnicast.addSubnet('2000::', 3, 'ipv6');
const reservedIpv6Ranges = new net.BlockList();
reservedIpv6Ranges.addSubnet('2001::', 23, 'ipv6');
reservedIpv6Ranges.addSubnet('2001:db8::', 32, 'ipv6');
reservedIpv6Ranges.addSubnet('2002::', 16, 'ipv6');
reservedIpv6Ranges.addSubnet('3fff::', 20, 'ipv6');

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
    return !ipv6GlobalUnicast.check(ip, 'ipv6') || reservedIpv6Ranges.check(ip, 'ipv6');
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

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$|\.$/g, '');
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
