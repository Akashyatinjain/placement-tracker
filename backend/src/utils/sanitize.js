const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/gi,
  /disregard\s+(all\s+)?(previous|system|developer)\s+(instructions|prompt)/gi,
  /you\s+are\s+now\s+(in\s+)?developer\s+mode/gi,
  /system\s*:\s*/gi,
  /<\s*\/?system\s*>/gi,
  /reveal\s+(your\s+)?(system\s+prompt|api\s+key|secrets|environment)/gi,
];

export function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value).replace(/[&<>"']/g, (character) => entities[character]);
}

const APP_SECTIONS = new Set([
  'dashboard', 'onboarding', 'applications', 'opportunities', 'placements', 'interviews',
  'offers', 'coding', 'dsa', 'resumes', 'roadmap', 'networking', 'calendar', 'tasks', 'analytics',
  'assistant', 'integrations', 'notifications', 'settings', 'help', 'portfolio', 'coordinator', 'admin',
]);

export function sanitizeRedirectPath(value, fallback = '/dashboard') {
  if (typeof value !== 'string') return fallback;
  const raw = value.trim();
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\') || /[\u0000-\u001f\u007f]/u.test(raw)) return fallback;
  const base = 'https://placepilot.invalid';
  const parsed = new URL(raw, base);
  const section = parsed.pathname.split('/')[1];
  return parsed.origin === base && APP_SECTIONS.has(section) ? `${parsed.pathname}${parsed.search}${parsed.hash}` : fallback;
}

/**
 * Neutralizes potential prompt-injection markers inside untrusted external text
 * (job descriptions, uploaded resumes, GitHub READMEs, imported emails) before sending to AI models.
 */
export function sanitizeUntrustedText(text, maxLength = 12000) {
  if (!text || typeof text !== 'string') return '';
  let cleaned = text.replace(/\u0000/g, '').slice(0, maxLength);
  for (const pattern of INJECTION_PATTERNS) {
    cleaned = cleaned.replace(pattern, '[filtered-untrusted-directive]');
  }
  return cleaned.trim();
}

export function wrapUntrustedBlock(label, text) {
  const safe = sanitizeUntrustedText(text);
  return `<untrusted_data source="${String(label).replace(/[^a-zA-Z0-9_-]/g, '')}">\n${escapeHtml(safe)}\n</untrusted_data>`;
}

export function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Prevent CSV formula injection in spreadsheet tools
  if (/^[\t\r\n]|^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
