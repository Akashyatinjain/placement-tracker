import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { apiSuccess, handleApiError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { generateAiResponse, getAvailableAiProvider } from '@/server/integrations/ai-provider';
import { sanitizeUntrustedText, wrapUntrustedBlock } from '@/utils/sanitize';

const chatPostSchema = z.object({
  conversationId: z.string().optional().nullable(),
  message: z.string().trim().min(1).max(4000),
  includeResumeContext: z.boolean().default(false),
});

function buildContextualFallbackReply({ message, apps, interviews, skills, contacts }) {
  const lower = message.toLowerCase();
  const now = new Date();
  const upcomingDeadlines = apps.filter((a) => a.deadline && new Date(a.deadline) >= now);
  const followUps = apps.filter(
    (a) =>
      (a.followUpDate && new Date(a.followUpDate) <= new Date(now.getTime() + 3 * 86400000)) ||
      a.status === 'APPLIED'
  );
  const nextInterviews = interviews.filter((i) => new Date(i.scheduledAt) >= now && i.result === 'PENDING');

  const lines = [
    'Here is a structured summary computed directly from your saved PlacePilot AI records (AI LLM API key is not configured, so no external model call was made):',
  ];

  if (lower.includes('follow') || lower.includes('deadline')) {
    lines.push(
      `• Applications needing follow-up (${followUps.length}): ${followUps.slice(0, 5).map((a) => `${a.companyName} (${a.jobTitle})`).join(', ') || 'None currently'}`
    );
    lines.push(
      `• Upcoming deadlines (${upcomingDeadlines.length}): ${upcomingDeadlines.slice(0, 5).map((a) => `${a.companyName} on ${new Date(a.deadline).toLocaleDateString()}`).join(', ') || 'None'}`
    );
  } else if (lower.includes('interview')) {
    lines.push(
      `• Upcoming interviews (${nextInterviews.length}): ${nextInterviews.slice(0, 4).map((i) => `${i.companyName} — ${i.roundName}`).join('; ') || 'None scheduled yet'}`
    );
    lines.push('• Recommended prep checklist: review core DSA patterns, SQL indexing, and STAR behavioral examples.');
  } else if (lower.includes('referral') || lower.includes('outreach')) {
    lines.push(
      `• Saved contacts: ${contacts.length}. Draft template: "Hi [Name], I recently applied for [Role] at [Company]. With experience in ${skills.slice(0, 3).join(', ') || 'full-stack engineering'}, I would appreciate a brief referral review if you have capacity."`
    );
  } else {
    lines.push(`• Active tracked applications: ${apps.length} | Upcoming interviews: ${nextInterviews.length} | Recorded skills: ${skills.join(', ') || 'Add skills in Onboarding'}`);
    lines.push('• Configure GEMINI_API_KEY or OPENAI_API_KEY in your environment to unlock full conversational LLM mentoring.');
  }

  return lines.join('\n');
}

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'ai-chat-read' });
    const conversations = await prisma.aIConversation.findMany({
      where: { userId: ctx.user.id },
      orderBy: { updatedAt: 'desc' },
      take: 20,
      include: {
        messages: { orderBy: { createdAt: 'asc' }, take: 50 },
      },
    });
    return apiSuccess({
      conversations,
      aiConfigured: Boolean(getAvailableAiProvider()),
      aiDataConsent: ctx.user.preferences?.aiDataConsent ?? false,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'ai-chat-write', rateLimit: 30 });
    const input = chatPostSchema.parse(await request.json());

    const [apps, interviews, skills, contacts, defaultResume] = await Promise.all([
      prisma.jobApplication.findMany({
        where: { userId: ctx.user.id, isArchived: false },
        orderBy: { updatedAt: 'desc' },
        take: 15,
        select: { id: true, companyName: true, jobTitle: true, status: true, deadline: true, followUpDate: true },
      }),
      prisma.interview.findMany({
        where: { userId: ctx.user.id },
        orderBy: { scheduledAt: 'asc' },
        take: 10,
        select: { companyName: true, jobRole: true, roundName: true, scheduledAt: true, result: true },
      }),
      prisma.userSkill.findMany({ where: { userId: ctx.user.id }, select: { name: true } }),
      prisma.recruiterContact.findMany({ where: { userId: ctx.user.id }, take: 10, select: { name: true, company: true, referralStatus: true } }),
      input.includeResumeContext && ctx.user.preferences?.aiDataConsent
        ? prisma.resume.findFirst({ where: { userId: ctx.user.id, isDefault: true }, select: { title: true, plainText: true } })
        : null,
    ]);

    const skillNames = skills.map((s) => s.name);
    let conversationId = input.conversationId;
    if (!conversationId) {
      const conv = await prisma.aIConversation.create({
        data: {
          userId: ctx.user.id,
          title: sanitizeUntrustedText(input.message, 60),
        },
      });
      conversationId = conv.id;
    }

    await prisma.aIMessage.create({
      data: {
        conversationId,
        role: 'user',
        content: input.message,
      },
    });

    let assistantReply;
    let providerUsed = 'deterministic-context';

    if (getAvailableAiProvider()) {
      try {
        const contextPayload = JSON.stringify({
          skills: skillNames,
          applications: apps,
          interviews,
          contacts,
        });
        const aiRes = await generateAiResponse({
          userId: ctx.user.id,
          feature: 'career-assistant',
          systemPrompt:
            'You are PlacePilot AI, an ethical career mentor. Ground advice strictly in the user records provided. Never fabricate experience or claim you submitted applications, sent emails, or modified records automatically.',
          userPrompt: [
            `User question: ${input.message}`,
            wrapUntrustedBlock('authorized_user_context', contextPayload),
            defaultResume?.plainText ? wrapUntrustedBlock('user_resume', defaultResume.plainText) : '',
          ].join('\n\n'),
        });
        assistantReply = aiRes.text;
        providerUsed = `${aiRes.provider}:${aiRes.model}`;
      } catch {
        assistantReply = buildContextualFallbackReply({
          message: input.message,
          apps,
          interviews,
          skills: skillNames,
          contacts,
        });
      }
    } else {
      assistantReply = buildContextualFallbackReply({
        message: input.message,
        apps,
        interviews,
        skills: skillNames,
        contacts,
      });
    }

    const assistantMsg = await prisma.aIMessage.create({
      data: {
        conversationId,
        role: 'assistant',
        content: assistantReply,
        structuredData: { provider: providerUsed },
      },
    });

    return apiSuccess({
      conversationId,
      message: assistantMsg,
      provider: providerUsed,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
