import { z } from 'zod';
import { generateAiResponse, getAvailableAiProvider } from '@placepilot/backend/server/integrations/ai-provider';
import { wrapUntrustedBlock } from '@placepilot/backend/utils/sanitize';
import { safePercent } from '@placepilot/backend/utils/format';

const ACTION_VERBS = [
  'architected', 'automated', 'built', 'created', 'designed', 'developed',
  'engineered', 'implemented', 'improved', 'launched', 'led', 'migrated',
  'optimized', 'reduced', 'refactored', 'scaled', 'shipped', 'streamlined',
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'will', 'your',
  'are', 'you', 'our', 'about', 'work', 'role', 'team', 'experience', 'skills',
  'years', 'ability', 'strong', 'knowledge', 'using', 'requirements', 'preferred',
]);

const aiAnalysisOutputSchema = z.object({
  summaryFeedback: z.string(),
  bulletSuggestions: z.array(z.string()).max(6),
  grammarNotes: z.array(z.string()).max(6),
  projectRecommendations: z.array(z.string()).max(5),
});

function extractKeywords(text = '') {
  const words = String(text)
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return Array.from(new Set(words));
}

function buildResumePlainText(resume) {
  if (resume.plainText && resume.plainText.trim().length > 20) {
    return resume.plainText;
  }
  const data = resume.structuredData || {};
  const chunks = [
    data.fullName,
    data.summary,
    ...(data.skills || []),
    ...(data.education || []).map((e) => `${e.degree} ${e.institution} ${e.grade || ''}`),
    ...(data.experience || []).map((e) => `${e.role} ${e.company} ${e.description || ''}`),
    ...(data.projects || []).map((p) => `${p.title} ${p.techStack || ''} ${p.description || ''}`),
    ...(data.certifications || []),
    ...(data.achievements || []),
  ];
  return chunks.filter(Boolean).join('\n');
}

export async function analyzeResumeDocument({ userId, resume, jobDescription = '', targetJobTitle = '' }) {
  const text = buildResumePlainText(resume);
  const lowerText = text.toLowerCase();
  const data = resume.structuredData || {};

  // 1. Section Completeness (35 pts)
  const completenessIssues = [];
  let sectionScore = 0;
  if (data.summary || text.length > 200) sectionScore += 7;
  else completenessIssues.push('Add a concise 2-3 sentence professional summary.');

  if ((data.skills && data.skills.length >= 4) || /skills/i.test(text)) sectionScore += 7;
  else completenessIssues.push('List at least 4 relevant technical skills.');

  if ((data.projects && data.projects.length >= 1) || /project/i.test(text)) sectionScore += 7;
  else completenessIssues.push('Include 2+ technical projects with tech stack and measurable impact.');

  if ((data.experience && data.experience.length >= 1) || /intern|experience/i.test(text)) sectionScore += 7;
  else completenessIssues.push('Add internship, open-source, or work experience details if available.');

  if ((data.education && data.education.length >= 1) || /b\.?tech|bachelor|university|cgpa/i.test(text)) sectionScore += 7;
  else completenessIssues.push('Ensure education degree, institution, and graduation year are clearly listed.');

  // 2. Action Verb & Quantified Impact (25 pts)
  const usedVerbs = ACTION_VERBS.filter((v) => lowerText.includes(v));
  const metricMatches = text.match(/\b\d+(?:\.\d+)?%|\b\d+x\b|\b\d+\s*(?:ms|s|users|requests|lpa|inr|k)\b/gi) || [];
  const verbScore = Math.min(13, usedVerbs.length * 3);
  const impactScore = Math.min(12, metricMatches.length * 4);
  if (usedVerbs.length < 3) {
    completenessIssues.push('Start experience and project bullets with strong action verbs (e.g., Architected, Optimized, Reduced).');
  }
  if (metricMatches.length < 2) {
    completenessIssues.push('Quantify outcomes where factual (latency reduction %, scale, throughput, or test coverage).');
  }

  // 3. Keyword Alignment vs Job Description (30 pts)
  let matchedKeywords = [];
  let missingKeywords = [];
  let keywordScore = 20; // Baseline if no JD supplied

  if (jobDescription && jobDescription.trim().length > 20) {
    const jdKeywords = extractKeywords(jobDescription).slice(0, 40);
    for (const kw of jdKeywords) {
      if (lowerText.includes(kw)) matchedKeywords.push(kw);
      else missingKeywords.push(kw);
    }
    missingKeywords = missingKeywords.slice(0, 15);
    const pct = safePercent(matchedKeywords.length, jdKeywords.length, 0);
    keywordScore = Math.round((pct / 100) * 30);
  }

  // 4. Formatting Hygiene (10 pts)
  let formattingScore = 10;
  if (text.length < 150) {
    formattingScore -= 5;
    completenessIssues.push('Resume content appears too sparse for effective parsing.');
  }
  if (text.length > 15000) {
    formattingScore -= 3;
    completenessIssues.push('Consider tightening wording to keep resume concise (1 page for early career).');
  }

  const estimatedAtsScore = Math.min(100, Math.max(0, sectionScore + verbScore + impactScore + keywordScore + formattingScore));

  const scoreBreakdown = {
    sectionCompleteness: { score: sectionScore, max: 35 },
    actionVerbsAndImpact: { score: verbScore + impactScore, max: 25 },
    keywordAlignment: { score: keywordScore, max: 30 },
    formattingHygiene: { score: formattingScore, max: 10 },
    disclaimer: 'Estimated compatibility rubric based on local keyword & structure checks. Not an official employer ATS ranking.',
  };

  let aiSuggestions = null;
  if (getAvailableAiProvider() && text.trim().length > 40) {
    try {
      const aiRes = await generateAiResponse({
        userId,
        feature: 'resume-analysis',
        systemPrompt:
          'You are a careful technical resume reviewer. Suggest truthful phrasing improvements only based on existing facts in the user resume. NEVER invent companies, jobs, degrees, certifications, or metrics. Return valid JSON with keys: summaryFeedback (string), bulletSuggestions (string[]), grammarNotes (string[]), projectRecommendations (string[]).',
        userPrompt: [
          `Target role: ${targetJobTitle || resume.targetRole || 'Software Engineer'}`,
          wrapUntrustedBlock('resume_text', text),
          jobDescription ? wrapUntrustedBlock('job_description', jobDescription) : '',
        ].join('\n\n'),
        zodSchema: aiAnalysisOutputSchema,
      });
      aiSuggestions = aiRes.data;
    } catch {
      aiSuggestions = null;
    }
  }

  const suggestions = {
    requiresUserApproval: true,
    recommendedActionVerbs: ACTION_VERBS.filter((v) => !usedVerbs.includes(v)).slice(0, 8),
    bulletSuggestions: aiSuggestions?.bulletSuggestions || [
      'Rewrite passive bullets using the pattern: [Action Verb] + [Technical Scope] + [Factual Result].',
      'Highlight concrete technologies (e.g., PostgreSQL indexes, Redis caching, React state) inside project bullets.',
    ],
    grammarNotes: aiSuggestions?.grammarNotes || [
      'Maintain consistent past tense for completed roles/projects and present tense for ongoing work.',
    ],
    projectRecommendations: aiSuggestions?.projectRecommendations || [
      'Include architecture trade-offs and repository/live verification links for featured projects.',
    ],
    summaryFeedback:
      aiSuggestions?.summaryFeedback ||
      'Deterministic analysis completed. Review missing keywords and section suggestions before updating your resume.',
  };

  return {
    estimatedAtsScore,
    scoreBreakdown,
    matchedKeywords: matchedKeywords.slice(0, 20),
    missingKeywords,
    completenessIssues,
    suggestions,
  };
}
