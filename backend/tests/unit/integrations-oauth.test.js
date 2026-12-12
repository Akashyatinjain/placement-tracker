import { describe, expect, it } from 'vitest';
import {
  createGitHubOAuthCookieHeader,
  verifyGitHubOAuthCallback,
} from '@placepilot/backend/server/integrations/oauth';

function cookieValue(cookieHeader) {
  return cookieHeader.split(';', 1)[0].split('=').slice(1).join('=');
}

describe('GitHub integration OAuth state', () => {
  it('accepts a signed, unexpired state only for the initiating user', () => {
    const cookie = cookieValue(createGitHubOAuthCookieHeader('user-one', 'state-one', 'verifier-one'));

    expect(verifyGitHubOAuthCallback({
      cookieValue: cookie,
      userId: 'user-one',
      state: 'state-one',
    })).toMatchObject({
      userId: 'user-one',
      state: 'state-one',
      codeVerifier: 'verifier-one',
    });

    expect(() => verifyGitHubOAuthCallback({
      cookieValue: cookie,
      userId: 'user-two',
      state: 'state-one',
    })).toThrow(/expired or did not match/);
  });

  it('rejects a changed state and a tampered cookie signature', () => {
    const cookie = cookieValue(createGitHubOAuthCookieHeader('user-one', 'state-one', 'verifier-one'));

    expect(() => verifyGitHubOAuthCallback({
      cookieValue: cookie,
      userId: 'user-one',
      state: 'state-two',
    })).toThrow(/expired or did not match/);
    const sigStart = cookie.indexOf('.') + 1;
    const replacementChar = cookie[sigStart] === 'A' ? 'B' : 'A';
    const tamperedCookie = `${cookie.slice(0, sigStart)}${replacementChar}${cookie.slice(sigStart + 1)}`;

    expect(() => verifyGitHubOAuthCallback({
      cookieValue: tamperedCookie,
      userId: 'user-one',
      state: 'state-one',
    })).toThrow(/could not be verified/);
  });
});
