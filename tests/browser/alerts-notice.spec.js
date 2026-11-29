import { test, expect } from '@playwright/test';

async function signIn(page) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill('test@example.com');
  await page.getByLabel('Password', { exact: true }).fill('Browser-test-only-2026');
  await page.getByRole('button', { name: 'Sign in securely' }).click();
  await expect(page.locator('#dashboard')).toBeVisible();
}

test('dashboard notice displays a dated event on the mobile homepage', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.goto('/admin/hero');
  await page.getByLabel('Show on homepage').check();
  await page.getByLabel('Announcement type').selectOption('event');
  await page.getByLabel('Event date').fill('2026-12-06');
  await page.getByLabel('Announcement title').fill('Vineyard open day');
  await page.getByLabel('Announcement message').fill('Meet our growers at the vineyard gate.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.dashboard-toast-popup.notice-save')).toContainText('Changes saved');
  await page.goto('/');
  const notice = page.getByRole('region', { name: 'Vineyard open day' });
  await expect(notice).toContainText('Meet our growers at the vineyard gate.');
  await expect(notice.locator('time')).toHaveAttribute('datetime', '2026-12-06');
  await page.goto('/farm/videos');
  await expect(page.getByRole('region', { name: 'Vineyard open day' })).toHaveCount(0);
});

test('Netlify tune and dashboard voice cues respect the notification sound setting', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    localStorage.setItem('aishwary-dashboard-sound', 'off');
    window.played = [];
    window.voiceStarts = [];
    window.AudioContext = class {
      state = 'running';
      currentTime = 0;
      destination = {};
      resume() { return Promise.resolve(); }
      decodeAudioData(bytes) { return new OfflineAudioContext(1, 1, 16000).decodeAudioData(bytes); }
      createBufferSource() {
        return {
          playbackRate: {}, connect(target) { return target; }, disconnect() {}, stop() {},
          start() { window.voiceStarts.push(this.buffer.duration); },
        };
      }
      createGain() {
        return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} };
      }
      createOscillator() {
        return {
          frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect(target) { return target; }, start() { window.played.push(this.frequency.value); }, stop() {},
        };
      }
    };
  });
  let state = 'building';
  let requests = 0;
  await page.route('**/api/admin/activity', async (route) => {
    requests += 1;
    await route.fulfill({ json: { deploys: [{ id: 'deploy-test', state, context: 'production' }], builds: [] } });
  });
  await signIn(page);
  await page.goto('/admin/notifications');
  await expect.poll(() => requests).toBeGreaterThan(1);
  await expect(page.locator('.dashboard-deploy-alert')).toHaveCount(0);
  const sound = page.getByRole('button', { name: 'Notification sound' });
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.evaluate(() => window.voiceStarts.length)).toBe(1);
  state = 'ready';
  await page.clock.fastForward(31_000);
  await expect(page.locator('.dashboard-deploy-alert')).toContainText('Netlify production deploy is live');
  await expect(page.locator('.notification-cell.notice-netlify')).toContainText('Netlify production deploy is live');
  await expect.poll(() => page.evaluate(() => window.played.slice(-4))).toEqual([392, 523, 659, 880]);
  await page.getByRole('button', { name: 'Dismiss Netlify alert' }).click();
  await page.clock.fastForward(31_000);
  await expect(page.locator('.dashboard-deploy-alert')).toHaveCount(0);
  await expect(page.locator('.notification-cell.notice-netlify')).toHaveCount(1);

  const nav = page.getByRole('navigation', { name: 'Editor sections' });
  await nav.getByRole('button', { name: 'Gallery', exact: true }).click();
  const upload = page.locator('#gallery-upload input');
  const uploadSound = page.waitForResponse('**/assets/sounds/oh-nice.wav');
  await upload.setInputFiles('public/assets/Logo/Aishwary.png');
  expect((await uploadSound).ok()).toBe(true);
  await expect.poll(() => page.evaluate(() => window.voiceStarts.length)).toBe(2);

  const deleteSound = page.waitForResponse('**/assets/sounds/oh-no.wav');
  await page.getByRole('button', { name: /^Delete permanently:/ }).first().click();
  const deleteToast = page.locator('.dashboard-toast-popup.notice-delete');
  await expect(deleteToast).toContainText('Media removed');
  await expect(deleteToast.locator('.swal2-timer-progress-bar')).toHaveCSS('transition-duration', '1s');
  await expect.poll(() => page.evaluate(() => window.played.slice(-4))).toEqual([360, 175, 720, 305]);
  expect((await deleteSound).ok()).toBe(true);
  await expect.poll(() => page.evaluate(() => window.voiceStarts.length)).toBe(3);
  await page.clock.fastForward(1100);
  await expect(deleteToast).toBeHidden();

  await nav.getByRole('button', { name: 'Notifications', exact: true }).click();
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await nav.getByRole('button', { name: 'Gallery', exact: true }).click();
  await page.getByRole('button', { name: /^Delete permanently:/ }).first().click();
  await expect(deleteToast).toContainText('Media removed');
  await page.clock.fastForward(1100);
  expect(await page.evaluate(() => window.voiceStarts.length)).toBe(3);
});

test('formatted homepage description is saved and renders with the same formatting', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/hero');
  const editor = page.getByRole('textbox', { name: /^Description/ });
  const tools = page.getByRole('group', { name: 'Description formatting' });
  const frame = page.locator('.homepage-editor-form .rich-text-field');
  await expect(frame.locator('.rich-text-heading-icon')).toBeVisible();
  await expect(frame.locator('.rich-text-tool-group')).toHaveCount(4);
  await editor.fill('Meet the growers');
  await expect(frame.locator('.rich-text-status')).toContainText('3 words');
  await expect(frame.locator('.rich-text-status')).toContainText('16 characters');
  async function apply(name) {
    await editor.press('Control+a');
    await tools.getByRole('button', { name, exact: true }).click();
  }
  await apply('Bold');
  await expect(tools.getByRole('button', { name: 'Bold', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await apply('Italic');
  await tools.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.homepage-draft-description em')).toHaveCount(0);
  await tools.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(page.locator('.homepage-draft-description em')).toContainText('Meet the growers');
  await apply('Bullet list');
  await apply('Center');
  const preview = page.locator('.homepage-draft-description');
  await expect(preview.locator('strong')).toContainText('Meet the growers');
  await expect(preview.locator('em')).toContainText('Meet the growers');
  await expect(preview.locator('ul li')).toContainText('Meet the growers');
  await expect(preview.locator('[style*="text-align: center"]').first()).toBeAttached();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.dashboard-toast-popup.notice-save')).toContainText('Changes saved');

  await page.goto('/');
  const description = page.locator('.hero-copy .rich-description');
  await expect(description.locator('strong')).toContainText('Meet the growers');
  await expect(description.locator('em')).toContainText('Meet the growers');
  await expect(description.locator('ul li')).toContainText('Meet the growers');
  await expect(description.locator('[style*="text-align: center"]').first()).toBeAttached();
});
