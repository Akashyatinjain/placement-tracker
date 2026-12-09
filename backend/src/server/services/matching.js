import { safePercent } from '@placepilot/backend/utils/format';

/**
 * Computes an explainable, non-probabilistic skill and preference alignment score
 * between a student's profile/skills/preferences and a target job opportunity.
 */
export function computeExplainableJobMatch({ opportunity, userSkills = [], studentProfile = null, careerPreference = null }) {
  const required = (opportunity.requiredSkills || []).map((s) => s.trim()).filter(Boolean);
  const ownedSet = new Set([
    ...userSkills.map((s) => (typeof s === 'string' ? s : s.name).trim().toLowerCase()),
    ...(studentProfile?.programmingLanguages || []).map((l) => l.trim().toLowerCase()),
  ]);

  const matchingSkills = [];
  const missingSkills = [];

  for (const reqSkill of required) {
    const norm = reqSkill.toLowerCase();
    const isMatched = Array.from(ownedSet).some(
      (owned) => owned === norm || owned.includes(norm) || norm.includes(owned)
    );
    if (isMatched) {
      matchingSkills.push(reqSkill);
    } else {
      missingSkills.push(reqSkill);
    }
  }

  const skillMatchPercent = required.length > 0 ? safePercent(matchingSkills.length, required.length, 0) : 100;

  const reasons = [];
  if (required.length > 0) {
    reasons.push(`Matches ${matchingSkills.length} of ${required.length} listed technical skills (${skillMatchPercent}%).`);
  } else {
    reasons.push('No specific technical skill tags listed; compare the job description manually.');
  }

  if (careerPreference?.preferredRoles?.length) {
    const roleMatch = careerPreference.preferredRoles.some((r) =>
      opportunity.title.toLowerCase().includes(r.toLowerCase()) ||
      r.toLowerCase().includes(opportunity.title.toLowerCase())
    );
    if (roleMatch) reasons.push(`Aligns with your preferred role target (${opportunity.title}).`);
  }

  if (careerPreference?.preferredLocations?.length && opportunity.location) {
    const locMatch =
      opportunity.workMode === 'REMOTE' ||
      careerPreference.preferredLocations.some((l) =>
        opportunity.location.toLowerCase().includes(l.toLowerCase())
      );
    if (locMatch) reasons.push(`Matches location/remote preference (${opportunity.location}).`);
  }

  if (missingSkills.length > 0) {
    reasons.push(`Skill gaps to address before applying: ${missingSkills.join(', ')}.`);
  }

  return {
    skillMatchPercent,
    matchingSkills,
    missingSkills,
    experienceRequirement: opportunity.experienceLevel || 'Not specified',
    eligibilityNote:
      opportunity.category === 'ON_CAMPUS'
        ? 'Check campus drive criteria (CGPA, branch, graduation year).'
        : 'Open off-campus listing — verify requirements on original posting.',
    reasons,
    disclaimer: 'Alignment score reflects keyword and preference overlap only; it does not predict hiring outcomes.',
  };
}
