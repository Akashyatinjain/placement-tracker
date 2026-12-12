import { expect, test } from '@playwright/test';

test('keeps dashboard data independent and clears it on sign-out', async ({ page, context, baseURL }) => {
  const login = await context.request.post('/api/auth/sign-in/email', {
    headers: { origin: new URL(baseURL).origin },
    data: { email: 'student@placepilot.dev', password: 'PlacePilot@2026!' },
  });
  expect(login.ok()).toBe(true);

  const settings = await context.request.get('/api/v1/settings');
  const previousWidgets = (await settings.json()).data.preference.dashboardWidgets;
  const updateWidgets = (dashboardWidgets) => context.request.patch('/api/v1/settings', { data: { dashboardWidgets } });
  const dashboardRequests = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/api/v1/analytics' || url.pathname === '/api/v1/opportunities') dashboardRequests.push(url.search);
  });

  try {
    expect((await updateWidgets({ ...previousWidgets, kpis: true, charts: false, opportunities: false, tasksAndInsights: true })).ok()).toBe(true);
    const dashboard = await page.goto('/dashboard');
    expect(dashboard.headers()['cache-control']).toContain('no-store');
    await expect(page.getByText('Total Applications', { exact: true })).toBeVisible();
    await expect(page.getByText(/submitted applications reached|Submit your first application/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Recommended Opportunities' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Application Activity Over Time' })).toHaveCount(0);
    expect(dashboardRequests).toEqual([]);

    await page.route('**/api/v1/analytics?section=charts', (route) => route.fulfill({ status: 500 }));
    await page.getByRole('button', { name: 'Customize Widgets' }).click();
    await page.getByRole('checkbox', { name: 'Activity & Distribution Charts' }).click();
    await expect(page.getByText('Could not load dashboard charts')).toBeVisible();
    await expect(page.getByText('Total Applications', { exact: true })).toBeVisible();
  } finally {
    await updateWidgets(previousWidgets ?? {});
  }

  const secondTab = await context.newPage();
  await secondTab.goto('/dashboard');
  await expect(secondTab.getByText('Total Applications', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(secondTab).toHaveURL(/\/sign-in/);
  expect((await context.request.get('/api/v1/analytics?section=summary')).status()).toBe(401);
});
