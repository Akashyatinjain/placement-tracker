import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@placepilot/backend/lib/prisma';
import {
  disconnectIntegration,
  listUserIntegrations,
} from '@placepilot/backend/server/integrations/providers';

describe('persisted integrations', () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const userAId = `integration-user-a-${suffix}`;
  const userBId = `integration-user-b-${suffix}`;

  beforeAll(async () => {
    await prisma.user.createMany({
      data: [
        { id: userAId, email: `${userAId}@test.local`, name: 'Integration A', role: 'STUDENT' },
        { id: userBId, email: `${userBId}@test.local`, name: 'Integration B', role: 'STUDENT' },
      ],
    });
    await prisma.connectedIntegration.createMany({
      data: [
        {
          userId: userAId,
          provider: 'github',
          status: 'MANUAL_PROFILE',
          externalUsername: 'profile-a',
          scopes: [],
        },
        {
          userId: userBId,
          provider: 'github',
          status: 'MANUAL_PROFILE',
          externalUsername: 'profile-b',
          scopes: [],
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [userAId, userBId] } } });
  });

  it("lists only the current user's integrations and disconnects without changing another user", async () => {
    const [userAItems, userBItems] = await Promise.all([
      listUserIntegrations(userAId),
      listUserIntegrations(userBId),
    ]);
    expect(userAItems.find((item) => item.provider === 'github').externalUsername).toBe('profile-a');
    expect(userBItems.find((item) => item.provider === 'github').externalUsername).toBe('profile-b');

    await disconnectIntegration(userAId, 'github');
    const [userARecord, userBRecord] = await Promise.all([
      prisma.connectedIntegration.findUnique({
        where: { userId_provider: { userId: userAId, provider: 'github' } },
      }),
      prisma.connectedIntegration.findUnique({
        where: { userId_provider: { userId: userBId, provider: 'github' } },
      }),
    ]);

    expect(userARecord).toMatchObject({
      status: 'DISCONNECTED',
      externalUsername: null,
      encryptedAccessToken: null,
      cachedSnapshot: null,
    });
    expect(userBRecord).toMatchObject({
      status: 'MANUAL_PROFILE',
      externalUsername: 'profile-b',
    });
  });
});
