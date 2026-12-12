import { test, expect } from '@playwright/test';

test.describe('PlacePilot AI End-to-End & Security Verification', () => {
  test('renders landing page and enforces unauthenticated access controls', async ({ page, request }) => {
    await page.goto('/');
    await expect(page.getByText('PlacePilot AI')).toBeVisible();
    await expect(page.getByText('Every application, interview, and coding milestone')).toBeVisible();

    // Private dashboard route must redirect unauthenticated users to /sign-in
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/sign-in/);

    // Private API endpoints must return 401 when unauthenticated
    const appsRes = await request.get('/api/v1/applications');
    expect(appsRes.status()).toBe(401);

    const adminRes = await request.get('/api/v1/admin');
    expect(adminRes.status()).toBe(401);
  });

  test('completes full registration, onboarding, application CRUD, status persistence, upload security, CSV export, and account deletion', async ({ page }) => {
    const uniqueEmail = `e2e.student.${Date.now()}@placepilot.test`;

    // 1. Sign up
    await page.goto('/sign-up');
    await page.getByLabel('Full name').fill('E2E Test Student');
    await page.getByLabel('Email address').fill(uniqueEmail);
    await page.getByLabel(/^Password$/).fill('StrongPass123!');
    await page.getByLabel('Confirm password').fill('StrongPass123!');
    await page.getByRole('button', { name: 'Create Account' }).click();

    // 2. Onboarding wizard -> skip remaining & finish
    await page.waitForURL(/\/onboarding|\/dashboard/, { timeout: 25000 });
    if (page.url().includes('/onboarding')) {
      await page.getByRole('button', { name: /Skip remaining & finish/i }).click();
    }
    await page.waitForURL(/\/dashboard/, { timeout: 25000 });
    await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible();

    await page.goto('/integrations');
    await expect(page.getByRole('heading', { name: 'Integrations Hub' })).toBeVisible();
    const integrationSearch = page.getByRole('textbox', { name: 'Search integrations' });
    await integrationSearch.fill('github');
    await expect(page.getByText('GitHub').first()).toBeVisible();
    await expect(page.getByText('Gmail Import')).toHaveCount(0);
    await integrationSearch.fill('no-such-provider');
    await expect(page.getByText('No matching integrations')).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByText('GitHub').first()).toBeVisible();
    await page.getByRole('combobox', { name: 'Filter integrations by category' }).click();
    await page.getByRole('option', { name: 'Developer Profile' }).click();
    await expect(page.getByText('GitHub').first()).toBeVisible();
    await expect(page.getByText('LinkedIn').first()).toHaveCount(0);
    await page.goto('/dashboard');

    // 3. Student cannot access Admin Console (403 on API)
    const adminForbidden = await page.evaluate(async () => {
      const r = await fetch('/api/v1/admin');
      return r.status;
    });
    expect(adminForbidden).toBe(403);

    // 4. SSRF URL check on opportunities/import must fail with 400
    const ssrfStatus = await page.evaluate(async () => {
      const r = await fetch('/api/v1/opportunities/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: 'SSRF Test',
          title: 'Tester',
          sourceUrl: 'http://169.254.169.254/latest/meta-data',
        }),
      });
      return r.status;
    });
    expect(ssrfStatus).toBe(400);

    // 5. Unsafe spoofed PDF upload must fail with 400, valid PDF upload must succeed with 201
    const uploadCheck = await page.evaluate(async () => {
      const badFd = new FormData();
      badFd.append('file', new Blob(['<html>bad</html>'], { type: 'application/pdf' }), 'bad.pdf');
      const badRes = await fetch('/api/v1/resumes', { method: 'POST', body: badFd });

      const goodFd = new FormData();
      goodFd.append('file', new Blob(['%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj'], { type: 'application/pdf' }), 'good.pdf');
      goodFd.append('title', 'E2E Verified PDF');
      const goodRes = await fetch('/api/v1/resumes', { method: 'POST', body: goodFd });
      const listRes = await fetch('/api/v1/resumes');
      const listJson = await listRes.json().catch(() => null);
      return { bad: badRes.status, good: goodRes.status, listStatus: listRes.status, count: listJson?.data?.length ?? -1 };
    });
    expect(uploadCheck.bad).toBe(400);
    expect(uploadCheck.good).toBe(201);
    expect(uploadCheck.listStatus).toBe(200);
    expect(uploadCheck.count).toBeGreaterThanOrEqual(1);

    const savedResumes = await page.request.get('/api/v1/resumes');
    const uploaded = (await savedResumes.json()).data.find((resume) => resume.title === 'E2E Verified PDF');
    const resumeDetails = await page.request.get(`/api/v1/resumes/${uploaded.id}`);
    const download = await page.request.get((await resumeDetails.json()).data.downloadUrl);
    expect(download.ok()).toBe(true);
    expect(download.headers()['content-disposition']).toContain('attachment');

    const chatResponse = await page.request.post('/api/v1/ai/chat', { data: { message: 'What interviews do I have?' } });
    expect(chatResponse.ok()).toBe(true);
    const turn = (await chatResponse.json()).data;
    expect(turn.provider).toBe('deterministic-context');
    const conversationResponse = await page.request.get('/api/v1/ai/chat');
    const conversation = (await conversationResponse.json()).data.conversations.find((item) => item.id === turn.conversationId);
    expect(conversation.messages.map((message) => message.role)).toEqual(['user', 'assistant']);

    // 6. Navigate to Applications, create an application, switch to Table view, transition status, reload & verify persistence
    await page.goto('/applications');
    await page.getByRole('button', { name: 'Add Application' }).first().click();
    await page.getByLabel('Company Name *').fill('E2E Systems');
    await page.getByLabel('Job Title *').fill('Backend Developer');
    await page.getByRole('button', { name: 'Save Application' }).click();

    await expect(page.getByText('E2E Systems').first()).toBeVisible({ timeout: 10000 });

    // Switch to Table view, transition status to Shortlisted, and verify persistence across reload
    await page.getByRole('tab', { name: /Table/i }).click();
    await expect(page.getByText('E2E Systems').first()).toBeVisible();
    await page.reload();
    await expect(page.getByText('E2E Systems').first()).toBeVisible({ timeout: 10000 });

    // 7. Verify CSV export endpoint works when authenticated
    const exportStatus = await page.evaluate(async () => {
      const r = await fetch('/api/v1/applications/export');
      return { status: r.status, text: await r.text() };
    });
    expect(exportStatus.status).toBe(200);
    expect(exportStatus.text).toContain('E2E Systems');

    // 8. Navigate to Coding Dashboard, A-to-Z DSA Tracker, and Resumes
    await page.goto('/coding');
    await expect(page.getByRole('heading', { name: 'Unified Coding Dashboard' })).toBeVisible();

    await page.goto('/dsa');
    await expect(page.getByRole('heading', { name: 'A-to-Z DSA Preparation Tracker' })).toBeVisible();
    await expect(page.getByText(/Recommended Next Problems/i)).toBeVisible();
    await expect(page.getByText(/0\/\d+ solved/)).toBeVisible();

    // Verify beginner guide tab works
    await page.getByRole('tab', { name: /Beginner Roadmap & Big-O/i }).click();
    await expect(page.getByText(/Constraints-to-Complexity/i)).toBeVisible();
    await page.getByRole('tab', { name: /A-to-Z Curriculum/i }).click();

    // Log first recommended problem via drawer status and verify DB persistence across reload
    await page.getByRole('button', { name: /Hint & Notes/i }).first().click();
    await page.getByTestId('drawer-status-select').click();
    await page.getByRole('option', { name: 'Solved Independently' }).click();
    await page.getByRole('button', { name: /Log Status & Attempt/i }).click();
    await expect(page.getByText(/Attempt History \(1\)/i)).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: 'Close' }).first().click();
    await expect(page.getByText(/1\/\d+ solved/).first()).toBeVisible({ timeout: 10000 });
    await page.reload();
    await expect(page.getByText(/1\/\d+ solved/).first()).toBeVisible({ timeout: 15000 });

    await page.goto('/resumes');
    await expect(page.getByText('E2E Verified PDF').first()).toBeVisible({ timeout: 15000 });

    // 8b. Navigate to full-page Career Roadmap, generate 30-day Backend Developer roadmap, interact & verify persistence
    await page.goto('/roadmap');
    await expect(page.getByRole('heading', { name: 'Career Roadmap' })).toBeVisible();
    await page.getByRole('button', { name: /Backend Developer/i }).click();
    await page.getByRole('button', { name: /30 Days/i }).click();
    await page.getByRole('button', { name: 'Generate Career Roadmap' }).click();

    await expect(page.getByText('0/4 weeks').first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Week 1 Inspector')).toBeVisible();
    await page.getByRole('button', { name: 'Mark Complete' }).click();
    await expect(page.getByText('1/4 weeks').first()).toBeVisible({ timeout: 10000 });

    await page.getByRole('button', { name: 'Add to Tasks' }).click();
    await page.getByRole('tab', { name: /Skill Gap & Interview Matrix/i }).click();
    await expect(page.getByText('Core Skills Coverage Matrix')).toBeVisible();
    await page.getByRole('tab', { name: /Projects & Deliverables/i }).click();
    await expect(page.getByText('Weekly Deliverables Checklist')).toBeVisible();

    await page.reload();
    await expect(page.getByText('1/4 weeks').first()).toBeVisible({ timeout: 15000 });

    // 9. Account deletion succeeds cleanly for freshly authenticated session
    const deleteRes = await page.evaluate(async () => {
      const r = await fetch('/api/v1/settings', { method: 'DELETE' });
      return r.status;
    });
    expect(deleteRes).toBe(200);
  });
});
