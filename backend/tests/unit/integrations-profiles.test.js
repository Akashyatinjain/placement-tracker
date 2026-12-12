import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { upsert, update, syncLogCreate, cacheGet, cacheSet } = vi.hoisted(() => ({
  upsert: vi.fn(),
  update: vi.fn(),
  syncLogCreate: vi.fn(),
  cacheGet: vi.fn(),
  cacheSet: vi.fn(),
}));

vi.mock('@placepilot/backend/lib/prisma', () => ({
  prisma: {
    connectedIntegration: { upsert, update },
    integrationSyncLog: { create: syncLogCreate },
  },
}));

vi.mock('@placepilot/backend/lib/redis', () => ({
  cacheGet,
  cacheSet,
  cacheDel: vi.fn(),
}));

vi.mock('@placepilot/backend/server/integrations/oauth', () => ({
  resolveGitHubAccessToken: vi.fn(),
  revokeGitHubAuthorization: vi.fn(),
}));

import { connectOrSyncIntegration } from '@placepilot/backend/server/integrations/providers';

describe('manual developer profile integrations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    upsert.mockResolvedValue({ provider: 'leetcode', status: 'MANUAL_PROFILE' });
    update.mockResolvedValue({ provider: 'codeforces', status: 'CONNECTED' });
    cacheGet.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('saves a canonical LeetCode profile link without claiming live synchronization', async () => {
    const result = await connectOrSyncIntegration('user-1', 'leetcode', {
      profileUrl: 'https://www.leetcode.com/u/alice_dev/?tab=submissions',
    });

    expect(result).toMatchObject({ provider: 'leetcode', status: 'MANUAL_PROFILE' });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_provider: { userId: 'user-1', provider: 'leetcode' } },
      create: expect.objectContaining({
        externalUsername: 'alice_dev',
        profileUrl: 'https://leetcode.com/u/alice_dev/',
        status: 'MANUAL_PROFILE',
      }),
    }));
  });

  it('rejects non-profile URLs and invalid Codeforces handles before writing', async () => {
    await expect(connectOrSyncIntegration('user-1', 'leetcode', {
      profileUrl: 'https://leetcode.com/problems/two-sum/',
    })).rejects.toMatchObject({ code: 'INVALID_LEETCODE_URL' });
    await expect(connectOrSyncIntegration('user-1', 'codeforces', {
      username: 'invalid handle',
    })).rejects.toMatchObject({ code: 'INVALID_HANDLE' });

    expect(upsert).not.toHaveBeenCalled();
  });

  it('syncs real Codeforces API responses and persists them as live data', async () => {
    const user = { status: 'OK', result: [{ handle: 'sampleUser', rating: 1742 }] };
    const submissions = {
      status: 'OK',
      result: [
        { verdict: 'OK', problem: { contestId: 1, index: 'A', name: 'A', rating: 800 } },
        { verdict: 'OK', problem: { contestId: 1, index: 'A', name: 'A', rating: 800 } },
        { verdict: 'OK', problem: { contestId: 1, index: 'B', name: 'B', rating: 1400 } },
      ],
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => user })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => submissions });
    vi.stubGlobal('fetch', fetchMock);
    update.mockResolvedValue({
      provider: 'codeforces',
      status: 'CONNECTED',
      cachedSnapshot: {
        username: 'sampleUser',
        totalSolved: 2,
        easySolved: 1,
        mediumSolved: 1,
      },
    });

    const result = await connectOrSyncIntegration('user-1', 'codeforces', { username: 'sampleUser' });

    expect(result).toMatchObject({
      provider: 'codeforces',
      status: 'CONNECTED',
      cachedSnapshot: { totalSolved: 2, easySolved: 1, mediumSolved: 1 },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ provider: 'codeforces', externalUsername: 'sampleUser' }),
    }));
    expect(syncLogCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'SUCCESS', itemsSynced: 2 }),
    }));
  });
});
