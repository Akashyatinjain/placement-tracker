import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { generateAiResponse, getAvailableAiProvider } from '@placepilot/backend/server/integrations/ai-provider';
import { sanitizeUntrustedText, wrapUntrustedBlock } from '@placepilot/backend/utils/sanitize';
import { assertOwnedReference } from '@placepilot/backend/server/policies/access';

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
    'Here is a summary computed from your saved PlacePilot AI records:',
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
        messages: { orderBy: { createdAt: 'desc' }, take: 50 },
      },
    });
    return apiSuccess({
      conversations: conversations.map((conversation) => ({ ...conversation, messages: conversation.messages.reverse() })),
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
    const input = chatPostSchema.parse(await readJson(request));
    const receivedAt = new Date();
    await assertOwnedReference(prisma.aIConversation, input.conversationId, ctx.user.id, 'Conversation');
    const useProvider = Boolean(ctx.user.preferences?.aiDataConsent && getAvailableAiProvider());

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
      input.includeResumeContext && useProvider
        ? prisma.resume.findFirst({ where: { userId: ctx.user.id, isDefault: true }, select: { title: true, plainText: true } })
        : null,
    ]);

    const skillNames = skills.map((s) => s.name);
    const fallbackReply = buildContextualFallbackReply({ message: input.message, apps, interviews, skills: skillNames, contacts });
    let assistantReply = fallbackReply;
    let providerUsed = 'deterministic-context';

    if (useProvider) {
      try {
        const dsaSummary = await (await import('@placepilot/backend/server/services/dsa')).getDsaAssistantSummary(ctx.user.id);
        const contextPayload = JSON.stringify({
          skills: skillNames,
          applications: apps,
          interviews,
          contacts,
          dsaProgress: dsaSummary,
        });
        const aiRes = await generateAiResponse({
          userId: ctx.user.id,
          feature: 'career-assistant',
          systemPrompt:
            'You are PlacePilot AI, an ethical career & DSA mentor. Ground advice strictly in the user records provided (including dsaProgress). Never fabricate experience or claim you submitted applications, sent emails, ran code, or modified records automatically.',
          userPrompt: [
            `User question: ${input.message}`,
            wrapUntrustedBlock('authorized_user_context', contextPayload),
            defaultResume?.plainText ? wrapUntrustedBlock('user_resume', defaultResume.plainText) : '',
          ].join('\n\n'),
        });
        if (aiRes.text.trim()) {
          assistantReply = aiRes.text;
          providerUsed = `${aiRes.provider}:${aiRes.model}`;
        }
      } catch {
        // Keep the local reply when the external provider is unavailable.
      }
    }

    if (
      providerUsed === 'deterministic-context' &&
      /\b(dsa|leetcode|algorithm|binary search|dp|dynamic programming|graph|tree|revision|recommend|study plan|30-day|weak|topic|hour per day|intuition)\b/i.test(input.message)
    ) {
      const { getDsaAssistantSummary, buildDsaFallbackReply } = await import('@placepilot/backend/server/services/dsa');
      const dsaSummary = await getDsaAssistantSummary(ctx.user.id);
      assistantReply = buildDsaFallbackReply(input.message, dsaSummary);
    }

    const { conversationId, assistantMsg } = await prisma.$transaction(async (tx) => {
      const conversation = input.conversationId
        ? await tx.aIConversation.update({ where: { id: input.conversationId, userId: ctx.user.id }, data: { updatedAt: new Date() }, select: { id: true } })
        : await tx.aIConversation.create({ data: { userId: ctx.user.id, title: sanitizeUntrustedText(input.message, 60) }, select: { id: true } });
      await tx.aIMessage.create({ data: { conversationId: conversation.id, role: 'user', content: input.message, createdAt: receivedAt } });
      const assistantMsg = await tx.aIMessage.create({ data: {
        conversationId: conversation.id,
        role: 'assistant',
        content: assistantReply,
        structuredData: { provider: providerUsed },
        createdAt: new Date(Math.max(Date.now(), receivedAt.getTime() + 1)),
      } });
      return { conversationId: conversation.id, assistantMsg };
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
