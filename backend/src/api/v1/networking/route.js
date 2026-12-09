import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertOwnership } from '@placepilot/backend/server/policies/access';
import { recruiterContactSchema } from '@placepilot/backend/server/validators/career';
import { patchSchema } from '@placepilot/backend/server/validators/common';

const updateContactSchema = patchSchema(recruiterContactSchema).extend({ id: z.string().min(1) });

const draftSchema = z.object({
  action: z.literal('GENERATE_OUTREACH'),
  recipientName: z.string().min(1).max(120),
  company: z.string().min(1).max(120),
  role: z.string().min(1).max(120),
  purpose: z.enum(['REFERRAL_REQUEST', 'FOLLOW_UP', 'LINKEDIN_HEADLINE', 'LINKEDIN_ABOUT']).default('REFERRAL_REQUEST'),
  userContext: z.string().max(1000).optional().default(''),
});

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'networking-read' });
    const [contacts, referrals] = await Promise.all([
      prisma.recruiterContact.findMany({
        where: { userId: ctx.user.id },
        orderBy: { updatedAt: 'desc' },
        include: { activities: { orderBy: { occurredAt: 'desc' }, take: 5 } },
      }),
      prisma.referral.findMany({
        where: { userId: ctx.user.id },
        orderBy: { requestedAt: 'desc' },
      }),
    ]);
    return apiSuccess({ contacts, referrals });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'networking-write' });
    const raw = await readJson(request);

    if (raw?.action === 'GENERATE_OUTREACH') {
      const input = draftSchema.parse(raw);
      const profile = await prisma.studentProfile.findUnique({ where: { userId: ctx.user.id } });
      const skills = await prisma.userSkill.findMany({ where: { userId: ctx.user.id }, take: 4 });
      const skillStr = skills.map((s) => s.name).join(', ') || 'full-stack software engineering';

      let draft = '';
      if (input.purpose === 'REFERRAL_REQUEST') {
        draft = `Hi ${input.recipientName},\n\nI hope you're doing well. I'm ${profile?.fullName || ctx.user.name} (${profile?.degree || 'CS'} ${profile?.graduationYear || ''} at ${profile?.college || 'my university'}), and I'm very interested in the ${input.role} opening at ${input.company}.\n\nWith hands-on experience in ${skillStr}${input.userContext ? ` (${input.userContext})` : ''}, I believe I can contribute quickly to the team. Would you be open to reviewing my resume for a referral?\n\nThank you for your time!\n${profile?.fullName || ctx.user.name}`;
      } else if (input.purpose === 'FOLLOW_UP') {
        draft = `Hi ${input.recipientName},\n\nFollowing up kindly regarding my ${input.role} application at ${input.company}. I remain very excited about the team and am happy to share any additional project details or availability.\n\nBest regards,\n${profile?.fullName || ctx.user.name}`;
      } else if (input.purpose === 'LINKEDIN_HEADLINE') {
        draft = `${input.role} Candidate | ${skillStr} | ${profile?.college || 'Engineering Student'} '${String(profile?.graduationYear || 2027).slice(-2)}`;
      } else {
        draft = `I am a ${profile?.degree || 'Computer Science'} student focused on ${skillStr}. ${profile?.internshipExperience || input.userContext || 'I enjoy designing clean APIs, reliable databases, and intuitive interfaces.'} Currently exploring ${input.role} opportunities.`;
      }

      return apiSuccess({
        draft,
        requiresManualSend: true,
        note: 'Generated from your verified profile data. Review and copy before sending manually.',
      });
    }

    const input = recruiterContactSchema.parse(raw);
    const contact = await prisma.recruiterContact.create({
      data: {
        userId: ctx.user.id,
        name: input.name,
        company: input.company,
        designation: input.designation || null,
        email: input.email || null,
        linkedinUrl: input.linkedinUrl || null,
        referralStatus: input.referralStatus,
        contactedAt: input.contactedAt ? new Date(input.contactedAt) : null,
        followUpDate: input.followUpDate ? new Date(input.followUpDate) : null,
        notes: input.notes || null,
      },
    });
    return apiSuccess(contact, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'networking-patch' });
    const { id, ...input } = updateContactSchema.parse(await readJson(request));
    const existing = await prisma.recruiterContact.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Contact not found');
    assertOwnership(existing, ctx.user.id, 'Recruiter contact');

    const updated = await prisma.recruiterContact.update({
      where: { id },
      data: {
        ...input,
        email: input.email === '' ? null : input.email,
        linkedinUrl: input.linkedinUrl === '' ? null : input.linkedinUrl,
        contactedAt: input.contactedAt ? new Date(input.contactedAt) : undefined,
        followUpDate: input.followUpDate ? new Date(input.followUpDate) : undefined,
      },
    });
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'networking-del' });
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    const existing = await prisma.recruiterContact.findUnique({ where: { id: id || '' } });
    if (!existing) throw new NotFoundError('Contact not found');
    assertOwnership(existing, ctx.user.id, 'Recruiter contact');
    await prisma.recruiterContact.delete({ where: { id } });
    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
