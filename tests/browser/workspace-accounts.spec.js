import { expect, test } from '@playwright/test';

async function signIn(page, email = 'test@example.com', password = 'Browser-test-only-2026') {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in securely' }).click();
}

test('mobile inquiry reaches the private inbox and can be marked read', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const form = page.locator('#inquiry');
  await form.getByLabel('Full name').fill('Farm Visitor');
  await form.getByLabel('Email').fill('visitor@example.com');
  await form.getByLabel('Mobile').fill('9876543210');
  await form.getByLabel('Location').fill('Kumbhari');
  await form.getByLabel('Subject').fill('Grape visit information');
  await form.getByLabel('Message').fill('Can we visit the farm on Saturday?');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await form.getByRole('button', { name: 'चौकशी पाठवा' }).click();
  await expect(form.getByRole('status')).toContainText('Our farm team will get back to you.');
  expect((await page.request.get('/api/admin/inquiries')).status()).toBe(401);

  await signIn(page);
  await expect(page.locator('#dashboard')).toBeVisible();
  await page.goto('/admin/inquiries');
  const row = page.getByRole('row').filter({ hasText: 'Grape visit information' });
  await expect(row).toContainText('visitor@example.com');
  await expect(row).toContainText('9876543210');
  await expect(row).toContainText('Kumbhari');
  await row.getByRole('button', { name: 'View inquiry' }).click();
  const detail = page.getByRole('dialog');
  await expect(detail.getByRole('heading', { name: 'Grape visit information' })).toBeVisible();
  await expect(detail.getByRole('status')).toHaveText('new');
  await expect(detail.getByRole('link', { name: 'Reply by email' })).toHaveAttribute('href', 'mailto:visitor@example.com?subject=Re%3A%20Grape%20visit%20information');
  await expect(detail).toContainText('Can we visit the farm on Saturday?');
  expect(await detail.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(detail).not.toBeVisible();
  await expect(row.getByRole('button', { name: 'View inquiry' })).toBeFocused();
  await row.getByRole('button', { name: 'View inquiry' }).click();
  await detail.getByRole('button', { name: 'Mark as read' }).click();
  await expect(detail.getByRole('status')).toHaveText('read');
  await detail.getByRole('button', { name: 'Close' }).click();
  await page.reload();
  await expect(row).toContainText('read');
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await row.getByRole('button', { name: 'View inquiry' }).click();
  await expect(detail).toHaveCSS('background-color', 'rgb(22, 37, 31)');
  await detail.getByRole('button', { name: 'Archive' }).click();
  await expect(detail.getByRole('status')).toHaveText('archived');
  await detail.getByRole('button', { name: 'Reopen' }).click();
  await expect(detail.getByRole('status')).toHaveText('read');
});

test('owner adds a password account and server enforces User and Admin roles', async ({ page, browser, baseURL }) => {
  await signIn(page);
  await expect(page.locator('#dashboard')).toBeVisible();
  await page.goto('/admin/team');
  await page.getByRole('button', { name: 'Add member' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Full name').fill('Farm Teammate');
  await form.getByLabel('Email').fill('teammate@example.com');
  await form.getByLabel('Password', { exact: true }).fill('Team-test-passphrase-2026');
  await form.getByRole('button', { name: 'Save member' }).click();
  await expect(form).not.toBeVisible();
  const stored = (await (await page.request.get('/api/admin/accounts')).json()).accounts.find((entry) => entry.email === 'teammate@example.com');
  expect(stored).toBeDefined();
  expect(stored).not.toHaveProperty('hash');
  expect(stored).not.toHaveProperty('salt');

  const teammate = await browser.newPage({ baseURL });
  try {
    await signIn(teammate, stored.email, 'Team-test-passphrase-2026');
    await expect(teammate.getByRole('heading', { name: 'Welcome, Farm Teammate' })).toBeVisible();
    expect((await teammate.request.get('/api/admin/inquiries')).status()).toBe(403);
    expect((await teammate.request.get('/api/admin/family')).status()).toBe(403);
    const origin = new URL(baseURL).origin;
    const patch = (role, status) => page.request.patch('/api/admin/accounts', {
      headers: { Origin: origin }, data: { ...stored, role, status },
    });
    expect((await patch('admin', 'active')).ok()).toBe(true);
    expect((await teammate.request.get('/api/admin/inquiries')).status()).toBe(401);
    await signIn(teammate, stored.email, 'Team-test-passphrase-2026');
    await expect(teammate.locator('#dashboard')).toBeVisible();
    expect((await teammate.request.get('/api/admin/inquiries')).ok()).toBe(true);
    expect((await teammate.request.get('/api/admin/accounts')).status()).toBe(403);
    expect((await patch('admin', 'inactive')).ok()).toBe(true);
    expect((await teammate.request.get('/api/admin/inquiries')).status()).toBe(401);
  } finally {
    await teammate.close();
  }
});
