import {
  ForbiddenError,
  NotFoundError,
  RecentAuthRequiredError,
  StepUpMfaRequiredError,
  UnauthorizedError,
} from '@placepilot/backend/lib/errors';
import { USER_ROLES } from '@placepilot/backend/constants';

export function assertAuthenticated(sessionContext) {
  if (!sessionContext?.user) {
    throw new UnauthorizedError('Authentication required');
  }
  if (sessionContext.user.isSuspended || sessionContext.user.deletedAt) {
    throw new ForbiddenError('Account is inactive or suspended');
  }
  if (sessionContext.user.twoFactorEnabled && !sessionContext.mfaVerified) {
    throw new StepUpMfaRequiredError('Two-factor authentication verification required');
  }
  return sessionContext;
}

export function assertRole(sessionContext, allowedRoles = []) {
  assertAuthenticated(sessionContext);
  if (!allowedRoles.includes(sessionContext.user.role)) {
    throw new ForbiddenError('Insufficient permissions for this action');
  }
  return sessionContext;
}

export function assertOwnership(record, userId, resourceLabel = 'Resource') {
  if (!record) {
    throw new ForbiddenError(`${resourceLabel} not found or inaccessible`);
  }
  if (record.userId !== userId) {
    throw new ForbiddenError(`Access denied to ${resourceLabel.toLowerCase()}`);
  }
  return record;
}

export async function assertOwnedReference(model, id, userId, label) {
  if (id && !(await model.findUnique({ where: { id, userId }, select: { id: true } }))) {
    throw new NotFoundError(`${label} not found`);
  }
}

export function visibleOpportunities(userId) {
  return {
    isActive: true,
    OR: [
      { createdByUserId: null, id: { notIn: ['opp-atlassian-sde', 'opp-razorpay-be'] } },
      { createdByUserId: userId },
    ],
  };
}

/**
 * Enforces recent authentication (default 15 minutes) for sensitive account changes:
 * password change, 2FA disable, passkey removal, integration disconnect, account deletion.
 */
export function assertRecentAuth(sessionContext, maxAgeMinutes = 15) {
  assertAuthenticated(sessionContext);
  const authTime = sessionContext.session?.createdAt;
  const ageMs = authTime ? Date.now() - new Date(authTime).getTime() : NaN;
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > maxAgeMinutes * 60 * 1000) {
    throw new RecentAuthRequiredError();
  }
}

/**
 * Ensures placement coordinators only manage or query placement data inside their authorized institution,
 * and never gain access to private student resumes, personal notes, or external credentials.
 */
export async function assertInstitutionCoordinator(prisma, sessionContext, institutionId) {
  assertRole(sessionContext, [USER_ROLES.COORDINATOR, USER_ROLES.ADMIN]);
  if (sessionContext.user.role === USER_ROLES.ADMIN) {
    return true;
  }
  const membership = await prisma.institutionMembership.findFirst({
    where: {
      userId: sessionContext.user.id,
      institutionId,
      role: USER_ROLES.COORDINATOR,
      isAuthorized: true,
    },
  });
  if (!membership) {
    throw new ForbiddenError('You are not an authorized placement coordinator for this institution');
  }
  return membership;
}

/**
 * Evaluates student eligibility for a placement drive strictly from verified profile fields.
 * Never guesses eligibility if required criteria fields are missing.
 */
export function evaluateDriveEligibility(drive, profile) {
  const missingFields = [];
  const failedCriteria = [];

  if (!profile) {
    return {
      status: 'INCOMPLETE_PROFILE',
      missingFields: ['department', 'graduationYear', 'currentCgpa'],
      failedCriteria: [],
      summary: 'Complete your academic profile (department, graduation year, CGPA) to determine eligibility.',
    };
  }

  if (drive.eligibleBranches?.length > 0) {
    if (!profile.department) {
      missingFields.push('department');
    } else {
      const normalizedDept = profile.department.trim().toLowerCase();
      const matched = drive.eligibleBranches.some(
        (b) => b.trim().toLowerCase() === normalizedDept || normalizedDept.includes(b.trim().toLowerCase())
      );
      if (!matched) {
        failedCriteria.push(`Branch must be one of: ${drive.eligibleBranches.join(', ')}`);
      }
    }
  }

  if (drive.eligibleGradYears?.length > 0) {
    if (!profile.graduationYear) {
      missingFields.push('graduationYear');
    } else if (!drive.eligibleGradYears.includes(Number(profile.graduationYear))) {
      failedCriteria.push(`Graduation year must be ${drive.eligibleGradYears.join(' or ')}`);
    }
  }

  if (drive.minCgpa !== null && drive.minCgpa !== undefined) {
    if (profile.currentCgpa === null || profile.currentCgpa === undefined) {
      missingFields.push('currentCgpa');
    } else if (Number(profile.currentCgpa) < Number(drive.minCgpa)) {
      failedCriteria.push(`Minimum CGPA required is ${Number(drive.minCgpa).toFixed(2)}`);
    }
  }

  if (drive.maxBacklogs !== null && drive.maxBacklogs !== undefined) {
    if (profile.activeBacklogs === null || profile.activeBacklogs === undefined) {
      missingFields.push('activeBacklogs');
    } else if (Number(profile.activeBacklogs) > Number(drive.maxBacklogs)) {
      failedCriteria.push(`Maximum allowed active backlogs: ${drive.maxBacklogs}`);
    }
  }

  if (failedCriteria.length > 0) {
    return {
      status: 'INELIGIBLE',
      missingFields,
      failedCriteria,
      summary: failedCriteria.join('; '),
    };
  }

  if (missingFields.length > 0) {
    return {
      status: 'INCOMPLETE_PROFILE',
      missingFields,
      failedCriteria: [],
      summary: `Eligibility unknown — missing profile fields: ${missingFields.join(', ')}`,
    };
  }

  return {
    status: 'ELIGIBLE',
    missingFields: [],
    failedCriteria: [],
    summary: 'Meets all published drive eligibility criteria',
  };
}
