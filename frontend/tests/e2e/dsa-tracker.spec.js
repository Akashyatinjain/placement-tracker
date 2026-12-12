import { test, expect } from '@playwright/test';

test.describe('A-to-Z DSA Preparation Management System (E2E)', () => {
  test('full beginner-to-advanced DSA workflow: external solve, 4-stage hints, 8-status logging, revisions, sheets, planner, AI coach, exports & mobile', async ({
    page,
  }) => {
    const uniqueEmail = `dsa.e2e.${Date.now()}@placepilot.test`;

    // 1. Register fresh empty student account & finish onboarding
    await page.goto('/sign-up');
    await page.getByLabel('Full name').fill('DSA E2E Student');
    await page.getByLabel('Email address').fill(uniqueEmail);
    await page.getByLabel(/^Password$/).fill('StrongPass123!');
    await page.getByLabel('Confirm password').fill('StrongPass123!');
    await page.getByRole('button', { name: 'Create Account' }).click();

    await page.waitForURL(/\/onboarding|\/dashboard/, { timeout: 25000 });
    if (page.url().includes('/onboarding')) {
      await page.getByRole('button', { name: /Skip remaining & finish/i }).click();
    }
    await page.waitForURL(/\/dashboard/, { timeout: 25000 });

    // 2. Navigate to /dsa and verify empty-state baseline metrics + 468 problems
    const navStart = Date.now();
    await page.goto('/dsa');
    await expect(page.getByRole('heading', { name: 'A-to-Z DSA Preparation Tracker' })).toBeVisible({
      timeout: 25000,
    });
    const navDuration = Date.now() - navStart;
    expect(navDuration).toBeLessThan(20000);

    await expect(page.getByText('0/468 solved')).toBeVisible();
    await expect(page.getByText(/Recommended Next Problems/i)).toBeVisible();

    // Ensure external Solve button opens externally in new tab and NEVER auto-marks solved
    const solveLink = page.locator('a[target="_blank"]:has-text("Solve")').first();
    await expect(solveLink).toHaveAttribute('rel', /noopener/);
    await expect(solveLink).toHaveAttribute('href', /^https:\/\//);

    // 3. Open first recommended problem drawer -> progressive hints -> log Solved Independently + notes -> verify persistence
    await page.getByRole('button', { name: /Hint & Notes/i }).first().click();
    await expect(page.getByText(/Progressive Intuition Hints \(0\/4 revealed\)/i)).toBeVisible();
    await page.getByRole('button', { name: /Reveal Hint 1/i }).click();
    await page.getByRole('button', { name: /Reveal Hint 2/i }).click();
    await expect(page.getByText(/Hint 1 — Observation/i)).toBeVisible();
    await expect(page.getByText(/Hint 2 — Pattern/i)).toBeVisible();
    await expect(page.getByText(/No code execution/i)).toBeVisible();

    await page.getByTestId('drawer-status-select').click();
    await page.getByRole('option', { name: 'Solved Independently' }).click();
    await page.getByLabel('Approach & Core Intuition').fill('Modulo 10 digit peeling in O(log10 N) time.');
    await page.getByLabel(/Reference Snippet/i).fill('while (n > 0) { count++; n = Math.floor(n / 10); }');
    await page.getByRole('button', { name: /Log Status & Attempt/i }).click();

    await expect(page.getByText(/Attempt History \(1\)/i)).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: 'Close' }).first().click();

    // Dashboard counter updates to 1/468 solved and persists across reload
    await expect(page.getByText('1/468 solved')).toBeVisible({ timeout: 15000 });
    await page.reload();
    await expect(page.getByText('1/468 solved')).toBeVisible({ timeout: 15000 });

    // 4. Mark second problem Revision Required via inline Status select, open Revision Queue & click Comfortable rating button
    const revisionProblem = page.getByRole('combobox', { name: /^Status for Reverse Integer/ });
    await revisionProblem.click();
    await page.getByRole('option', { name: 'Revision Required', exact: true }).click();
    await expect(revisionProblem).toHaveText('Revision Required');

    await page.getByRole('tab', { name: /Revision Queue/i }).click();
    await expect(page.getByText(/Due Today \+ Overdue/i)).toBeVisible();
    await page.getByRole('button', { name: 'Comfortable' }).first().click();
    await page.getByRole('button', { name: /Review History/i }).click();
    await expect(page.getByText('COMFORTABLE', { exact: true })).toBeVisible({ timeout: 10000 });

    // 5. Study Sheets tab: create, add Step 1, verify global solved count syncs
    await page.getByRole('tab', { name: /Study Sheets/i }).click();
    await page.getByRole('button', { name: /New Study Sheet/i }).first().click();
    await page.getByLabel('Sheet Title *').fill('E2E Placement Sprint');
    await page.getByRole('button', { name: 'Create Sheet' }).click();
    await expect(page.getByText('E2E Placement Sprint')).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /\+ Add Step/i }).first().click();
    await expect(page.getByText(/2\/29 \(/)).toBeVisible({ timeout: 10000 });

    // 6. Daily Planner & AI Coach tab
    await page.getByRole('tab', { name: /Daily Planner & AI Coach/i }).click();
    await page.getByRole('button', { name: /Save Goal & Generate 7-Day Plan/i }).click();
    await expect(page.getByText(/Concept|Practice|Revision/).first()).toBeVisible({ timeout: 15000 });

    await page.getByRole('button', { name: /Recommend 5 problems for today/i }).click();
    await expect(page.getByText(/PlacePilot AI Response/i)).toBeVisible({ timeout: 15000 });

    // 7. Analytics & Readiness + Beginner Guide tabs
    await page.getByRole('tab', { name: /Analytics & Readiness/i }).click();
    await expect(page.getByText(/DSA Preparation Readiness/i)).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/12-Week Coding Activity Heatmap/i)).toBeVisible();

    await page.getByRole('tab', { name: /Beginner Roadmap & Big-O/i }).click();
    await expect(page.getByText(/Big-O, Big-Omega & Big-Theta/i)).toBeVisible();
    await expect(page.getByText(/18-Step Topic Encyclopedia/i)).toBeVisible();

    // 8. Export endpoints verification (CSV & PDF valid headers)
    const [csvRes, pdfRes] = await Promise.all([
      page.request.get('/api/v1/dsa/export?format=csv&scope=full'),
      page.request.get('/api/v1/dsa/export?format=pdf&scope=full'),
    ]);
    expect(csvRes.status()).toBe(200);
    expect(csvRes.headers()['content-type']).toContain('text/csv');
    const csvText = await csvRes.text();
    expect(csvText).toContain('Count Digits in a Number');

    expect(pdfRes.status()).toBe(200);
    expect(pdfRes.headers()['content-type']).toContain('application/pdf');
    const pdfBuf = await pdfRes.body();
    expect(pdfBuf.toString('utf8', 0, 8)).toBe('%PDF-1.4');

    // 9. Warm load & Mobile responsive viewport check
    await page.setViewportSize({ width: 390, height: 844 });
    const warmStart = Date.now();
    await page.goto('/dsa');
    await expect(page.getByRole('heading', { name: 'A-to-Z DSA Preparation Tracker' })).toBeVisible();
    const warmDuration = Date.now() - warmStart;
    expect(warmDuration).toBeLessThan(6000);

    const overflowCheck = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflowCheck.scrollWidth).toBeLessThanOrEqual(overflowCheck.innerWidth + 2);

    // 10. Clean up E2E test account cleanly via Settings Account Deletion endpoint
    const deleteRes = await page.request.delete('/api/v1/settings');
    expect(deleteRes.status()).toBe(200);
  });
});
