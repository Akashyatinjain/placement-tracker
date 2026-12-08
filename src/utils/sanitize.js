const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/gi,
  /disregard\s+(all\s+)?(previous|system|developer)\s+(instructions|prompt)/gi,
  /you\s+are\s+now\s+(in\s+)?developer\s+mode/gi,
  /system\s*:\s*/gi,
  /<\s*\/?system\s*>/gi,
  /reveal\s+(your\s+)?(system\s+prompt|api\s+key|secrets|environment)/gi,
];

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
  return `<untrusted_data source="${String(label).replace(/[^a-zA-Z0-9_-]/g, '')}">\n${safe}\n</untrusted_data>`;
}

export function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Prevent CSV formula injection in spreadsheet tools
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
