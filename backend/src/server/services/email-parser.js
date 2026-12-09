import { sanitizeUntrustedText } from '@placepilot/backend/utils/sanitize';

/**
 * Safely parses user-pasted or synced recruitment email content into structured suggested updates.
 * Never alters application records automatically; returns a proposal requiring explicit user confirmation.
 */
export function parseRecruitmentEmailContent({ subject = '', body = '', sender = '' }) {
  const cleanSubject = sanitizeUntrustedText(subject, 500);
  const cleanBody = sanitizeUntrustedText(body, 12000);
  const combined = `${cleanSubject}\n${cleanBody}`;
  const lower = combined.toLowerCase();

  let detectedCategory = 'APPLICATION_CONFIRMATION';
  let suggestedStatus = 'APPLIED';

  if (/\b(offer letter|pleased to offer|congratulations.*offer|compensation package)\b/i.test(lower)) {
    detectedCategory = 'OFFER_NOTIFICATION';
    suggestedStatus = 'OFFER_RECEIVED';
  } else if (/\b(unfortunately|not moving forward|regret to inform|other candidates|not selected)\b/i.test(lower)) {
    detectedCategory = 'REJECTION_NOTICE';
    suggestedStatus = 'REJECTED';
  } else if (/\b(schedule.*interview|interview invitation|technical round|meet link|zoom\.us|teams\.microsoft)\b/i.test(lower)) {
    detectedCategory = 'INTERVIEW_INVITATION';
    suggestedStatus = 'TECHNICAL_INTERVIEW';
  } else if (/\b(online assessment|coding test|hackerrank|codility|codesignal|assessment link)\b/i.test(lower)) {
    detectedCategory = 'ASSESSMENT_INVITATION';
    suggestedStatus = 'ONLINE_ASSESSMENT';
  }

  const meetingMatch = combined.match(/https:\/\/(?:meet\.google\.com|[\w-]*zoom\.us|teams\.microsoft\.com)\/[^\s<>"')]+/i);
  const detectedMeetingLink = meetingMatch ? meetingMatch[0].replace(/[.,!?;:]+$/, '') : null;
  const dateMatch = combined.match(/\b(?:\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}|\d{4}-\d{2}-\d{2})\b/i);

  let suggestedCompany = '';
  const fromDomain = sender.match(/@([a-zA-Z0-9-]+)\./);
  if (fromDomain && !['gmail', 'outlook', 'yahoo', 'greenhouse', 'lever', 'ashbyhq'].includes(fromDomain[1].toLowerCase())) {
    suggestedCompany = fromDomain[1].charAt(0).toUpperCase() + fromDomain[1].slice(1);
  }
  const atMatch = cleanSubject.match(/(?:at|with|from)\s+([A-Z][A-Za-z0-9&.\- ]{1,40})/);
  if (atMatch) suggestedCompany = atMatch[1].trim();

  return {
    detectedCategory,
    suggestedStatus,
    suggestedCompany: suggestedCompany || null,
    detectedMeetingLink,
    detectedDateText: dateMatch ? dateMatch[0] : null,
    requiresUserConfirmation: true,
    extractedSummary: cleanSubject || cleanBody.slice(0, 140),
  };
}
