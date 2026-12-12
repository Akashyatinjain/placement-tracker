import { expect, test } from '@playwright/test';

test('hydrates the DSA overview on a cold visit and reuses it when navigating back', async ({ page, context }) => {
  const login = await context.request.post('/api/auth/sign-in/email', {
    data: { email: 'student@placepilot.dev', password: 'PlacePilot@2026!' },
  });
  expect(login.ok()).toBe(true);

  const overviewRequests = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/v1/dsa') overviewRequests.push(request.method());
  });

  const response = await page.goto('/dsa');
  expect(response.ok()).toBe(true);
  expect(response.headers()['cache-control']).toContain('no-store');
  const overview = page.getByRole('heading', { name: 'A-to-Z DSA Preparation Tracker' });
  await expect(overview).toBeVisible();
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  await navigation.getByRole('link', { name: 'Applications', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Job Application Tracker' })).toBeVisible();
  await navigation.getByRole('link', { name: 'DSA Tracker' }).click();
  await expect(overview).toBeVisible();
  expect(overviewRequests).toEqual([]);
});

test('keeps application tabs and active sessions within the mobile viewport', async ({ page, context }) => {
  const login = await context.request.post('/api/auth/sign-in/email', {
    data: { email: 'student@placepilot.dev', password: 'PlacePilot@2026!' },
  });
  expect(login.ok()).toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  for (const [route, ready] of [
    ['/applications', () => page.getByRole('tab', { name: 'Company', exact: true })],
    ['/settings/security', () => page.getByText('Current Session', { exact: true })],
  ]) {
    await page.goto(route);
    await expect(ready()).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
      .toBeLessThanOrEqual(2);
  }
});
