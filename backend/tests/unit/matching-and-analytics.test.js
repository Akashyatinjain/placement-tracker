import { describe, it, expect } from 'vitest';
import { computeExplainableJobMatch } from '@placepilot/backend/server/services/matching';
import { analyzeResumeDocument } from '@placepilot/backend/server/services/resume-analyzer';
import { parseRecruitmentEmailContent } from '@placepilot/backend/server/services/email-parser';
import { generateIcsCalendar } from '@placepilot/backend/server/services/reminders';
import { buildTrackOverviewList, evaluateTrackSkillGap, resolveCareerTrack } from '@placepilot/backend/server/services/roadmap';
import { DSA_TOPICS } from '@placepilot/backend/constants';
import { A2Z_CURATED_PROBLEMS, A2Z_STEPS, DSA_BEGINNER_FOUNDATIONS } from '@placepilot/backend/constants/dsa-a2z';
import { formatCurrency, safePercent } from '@placepilot/backend/utils/format';

describe('Analytics, Matching, Resume Scoring & Calendar Helpers', () => {
  it('prevents division by zero in safePercent and formats INR properly', () => {
    expect(safePercent(5, 0)).toBe(0);
    expect(safePercent(1, 4)).toBe(25);
    expect(formatCurrency(1800000, 'INR', 'en-IN')).toContain('18,00,000');
  });

  it('computes transparent explainable job skill matching', () => {
    const match = computeExplainableJobMatch({
      opportunity: {
        title: 'Backend Engineer',
        companyName: 'Razorpay',
        requiredSkills: ['Node.js', 'PostgreSQL', 'Redis', 'Docker'],
        location: 'Bengaluru',
        workMode: 'ONSITE',
        category: 'OFF_CAMPUS',
      },
      userSkills: [{ name: 'Node.js' }, { name: 'PostgreSQL' }],
      careerPreference: { preferredRoles: ['Backend Engineer'], preferredLocations: ['Bengaluru'] },
    });
    expect(match.skillMatchPercent).toBe(50);
    expect(match.matchingSkills).toEqual(['Node.js', 'PostgreSQL']);
    expect(match.missingSkills).toEqual(['Redis', 'Docker']);
    expect(match.disclaimer).toContain('does not predict hiring outcomes');
  });

  it('analyzes resume completeness and detects missing JD keywords transparently', async () => {
    const res = await analyzeResumeDocument({
      userId: 'user-test',
      resume: {
        targetRole: 'Backend Developer',
        structuredData: {
          summary: 'Backend developer with Node.js experience',
          skills: ['JavaScript', 'Node.js', 'PostgreSQL', 'Docker'],
          projects: [{ title: 'API Gateway' }],
          education: [{ degree: 'B.Tech', institution: 'NIT' }],
        },
        plainText: 'Architected Node.js API reducing latency by 35%. Built PostgreSQL schemas.',
      },
      jobDescription: 'Looking for Node.js, PostgreSQL, Redis, and Kubernetes experience.',
    });
    expect(res.estimatedAtsScore).toBeGreaterThan(40);
    expect(res.matchedKeywords).toContain('node.js');
    expect(res.missingKeywords).toContain('redis');
    expect(res.scoreBreakdown.disclaimer).toContain('Not an official employer ATS ranking');
  });

  it('parses interview invitation email safely without auto-mutating DB', () => {
    const parsed = parseRecruitmentEmailContent({
      subject: 'Technical Interview Invitation at Stripe',
      sender: 'recruiting@stripe.com',
      body: 'Join your technical round on 15 Dec 2026 via https://meet.google.com/abc-defg-hij.',
    });
    expect(parsed.detectedCategory).toBe('INTERVIEW_INVITATION');
    expect(parsed.suggestedStatus).toBe('TECHNICAL_INTERVIEW');
    expect(parsed.detectedMeetingLink).toBe('https://meet.google.com/abc-defg-hij');
    expect(parsed.requiresUserConfirmation).toBe(true);
  });

  it('generates valid RFC 5545 ICS calendar feed', () => {
    const ics = generateIcsCalendar([
      {
        id: 'ev-1',
        title: 'Atlassian Technical Interview',
        description: 'Round 1 LLD',
        startAt: new Date('2026-12-15T10:00:00Z'),
      },
    ]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:Atlassian Technical Interview');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('evaluates slash-delimited track skill gaps and track readiness overview accurately', () => {
    const sde = resolveCareerTrack('SDE');
    const gap = evaluateTrackSkillGap(sde, ['Java', 'DSA', 'Git']);
    expect(gap.currentSkills).toEqual(['DSA', 'Java/C++/Python', 'Git']);
    expect(gap.missingSkills).toEqual(['OOP', 'OS', 'DBMS', 'Computer Networks', 'System Design']);
    expect(gap.readinessPercent).toBe(38);

    const overview = buildTrackOverviewList(new Set(['react', 'javascript', 'next.js']));
    expect(overview.length).toBe(11);
    const fe = overview.find((t) => t.id === 'FRONTEND_DEVELOPER');
    expect(fe.readinessPercent).toBeGreaterThan(0);
    expect(fe.interviewTopics.length).toBeGreaterThan(0);
  });

  it('provides complete 18-step A2Z DSA curriculum metadata with unique problem IDs and valid topics/URLs', () => {
    expect(A2Z_STEPS.length).toBe(18);
    expect(A2Z_STEPS.map((s) => s.stepNumber)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
    expect(DSA_BEGINNER_FOUNDATIONS.fiveStepMethod.length).toBe(5);
    expect(DSA_BEGINNER_FOUNDATIONS.complexityGuide.length).toBeGreaterThanOrEqual(4);

    for (const step of A2Z_STEPS) {
      expect(step.guide?.whatAndWhy).toBeTruthy();
      expect(step.guide?.mentalModelSteps?.length).toBeGreaterThanOrEqual(2);
      expect(step.guide?.commonMistakes?.length).toBeGreaterThanOrEqual(2);
    }

    const ids = new Set();
    const validTopics = new Set(DSA_TOPICS);
    for (const p of A2Z_CURATED_PROBLEMS) {
      expect(ids.has(p.id)).toBe(false);
      ids.add(p.id);
      expect(validTopics.has(p.topic)).toBe(true);
      expect(p.stepNumber).toBeGreaterThanOrEqual(1);
      expect(p.stepNumber).toBeLessThanOrEqual(18);
      expect(p.problemUrl).toMatch(/^https:\/\/(leetcode\.com|www\.geeksforgeeks\.org)\//);
      expect(p.hint?.length).toBeGreaterThan(10);
    }
  });
});
