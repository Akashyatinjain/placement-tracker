import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test.use({ javaScriptEnabled: false });

test('email sign-in submits without JavaScript and keeps credentials out of the URL', async ({ page }) => {
  await page.goto('/sign-in?next=%2Fonboarding');
  await page.getByLabel('Email address').fill(`e2e.${randomUUID()}@placepilot.test`);
  await page.locator('input[type="password"]').fill('SyntheticPassword123!');

  const submitted = page.waitForResponse('**/api/auth/form/sign-in');
  await page.getByRole('button', { name: 'Sign in with Email' }).click();
  const response = await submitted;
  expect(response.request().method()).toBe('POST');
  expect(response.headers().location).toBe('/sign-in?next=%2Fonboarding&authError=INVALID_EMAIL_OR_PASSWORD');
  await expect(page.getByRole('alert')).toHaveText('The email or password is incorrect.');
});

test('sign-up validates password confirmation without JavaScript and keeps credentials out of the URL', async ({ page }) => {
  await page.goto('/sign-up');
  await page.getByLabel('Full name').fill('Synthetic Test User');
  await page.getByLabel('Email address').fill('synthetic@placepilot.test');
  await page.getByLabel('Password', { exact: true }).fill('SyntheticPassword123!');
  await page.getByLabel('Confirm password').fill('DifferentPassword123!');

  const submitted = page.waitForResponse('**/api/auth/form/sign-up');
  await page.getByRole('button', { name: 'Create Account' }).click();
  const response = await submitted;
  expect(response.request().method()).toBe('POST');
  expect(response.headers().location).toBe('/sign-up?authError=password-mismatch');
  await expect(page.getByRole('alert')).toHaveText('Passwords do not match.');
});
