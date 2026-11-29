import { test, expect } from '@playwright/test';

test('shared dashboard shell opens every separated page', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email address').fill('test@example.com');
  await page.getByLabel('Password', { exact: true }).fill('Browser-test-only-2026');
  await page.getByRole('button', { name: 'Sign in securely' }).click();
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await page.locator('.dashboard-topbar').evaluate((element) => element.getBoundingClientRect().height)).toBe(44);
  expect(await page.locator('.dashboard-search').evaluate((element) => element.getBoundingClientRect().height)).toBe(32);

  const pages = [
    ['Team directory', 'team'], ['Family tree', 'family-tree'], ['Members', 'members'],
    ['My profile', 'profile'], ['Settings', 'settings'], ['Tasks & calendar', 'tasks'],
    ['Notifications', 'notifications'], ['Netlify activity', 'activity'], ['Homepage', 'hero'],
    ['Farm', 'farm'], ['Crops', 'crops'], ['Gallery', 'gallery'], ['Contact', 'visit'],
  ];
  const navigation = page.getByRole('navigation', { name: 'Editor sections' });
  for (const [label, section] of pages) {
    await navigation.getByRole('button', { name: label, exact: true }).click();
    await expect(page.locator('#dashboard')).toHaveAttribute('data-section', section);
    await expect(page.locator('#admin-title')).toBeVisible();
    if (section === 'members') {
      const rows = page.locator('.family-member-table-person');
      await expect(rows).toHaveCount(10);
      const portraits = rows.locator('.member-avatar img');
      await expect(portraits).toHaveCount(10);
      await expect.poll(() => portraits.evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
      await expect(rows.filter({ hasText: 'अनुजा विकास जाधव' }).locator('img')).toHaveAttribute('src', /\/family\/woman\.jpg$/);
      await expect(rows.filter({ hasText: 'ऐश्वर्य विकास जाधव' }).locator('img')).toHaveAttribute('src', /\/family\/boy\.jpg$/);
    }
    const pageIcon = page.locator('.dashboard-page-icon');
    await expect(pageIcon).toBeVisible();
    const iconColor = await pageIcon.evaluate((element) => getComputedStyle(element).color);
    expect(iconColor).not.toBe('rgb(255, 255, 255)');
  }
  await expect(page.locator('.admin-sidebar')).toBeVisible();
  await expect(page.locator('.dashboard-topbar')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await expect(navigation.getByRole('button', {name:'Family',exact:true})).toHaveCount(0);
  await page.goto('/admin/family');
  await expect(page).toHaveURL(/\/admin\/family-tree$/);
  await expect(navigation.getByRole('button',{name:'Members',exact:true})).toBeVisible();
  await page.setViewportSize({width:1280,height:600});
  const sidebar = page.locator('.admin-sidebar');
  await expect(sidebar).toHaveCSS('background-image', /rgb\(16, 28, 21\)/);
  await expect(sidebar.locator('.sidebar-vineyard-banner')).toBeVisible();
  const active = navigation.getByRole('button', {name:'Family tree',exact:true});
  await expect(active).toHaveCSS('background-image', /rgb\(83, 122, 35\)/);
  await expect(active.locator('span')).toHaveCSS('color', 'rgb(242, 255, 246)');
  expect(await active.evaluate((el) => getComputedStyle(el, '::after').animationName)).toBe('sidebar-shine');
  await page.emulateMedia({reducedMotion:'reduce'});
  expect(await active.evaluate((el) => getComputedStyle(el, '::after').animationName)).toBe('none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await expect(navigation).toHaveCSS('scrollbar-color', /rgba\(0, 0, 0, 0\)$/);
  const footer = sidebar.locator('.sidebar-footer');
  await expect(footer).toHaveCSS('background-image', /rgb\(33, 26, 40\)/);
  const footerY = (await footer.boundingBox()).y;
  const scrollTop = await navigation.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    return element.scrollTop;
  });
  expect(scrollTop).toBeGreaterThan(0);
  expect((await footer.boundingBox()).y).toBe(footerY);
  await page.setViewportSize({width:320,height:800});
  for (const route of ['farm','crops','gallery','team','notifications']) {
    await page.goto(`/admin/${route}`);
    await expect(page.locator('.editor-intro h2, .gallery-library-header h2')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),route).toBe(true);
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(page.locator('.editor-page')).toHaveCSS('animation-name','none');
});

test('dashboard controls adapt across desktop and mobile and profile form fits the viewport', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email address').fill('test@example.com');
  await page.getByLabel('Password', { exact: true }).fill('Browser-test-only-2026');
  await page.getByRole('button', { name: 'Sign in securely' }).click();
  await expect(page.locator('#dashboard')).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('.mobile-menu-button')).toBeHidden();
  await expect(page.locator('.sidebar-close')).toBeHidden();
  expect(await page.locator('.dashboard-topbar').evaluate((element) => element.getBoundingClientRect().height)).toBe(44);
  expect(await page.locator('.dashboard-search').evaluate((element) => element.getBoundingClientRect().height)).toBe(32);
  const profileTrigger = page.getByRole('button', { name: 'Profile menu' });
  const dropdown = page.locator('#dashboard-profile-dropdown');
  await profileTrigger.click();
  await expect(profileTrigger).toHaveAttribute('aria-expanded', 'true');
  await expect(dropdown.getByRole('link', { name: 'View website' })).toHaveAttribute('href', '/');
  await expect(dropdown.getByRole('button', { name: 'Notifications' })).toBeVisible();
  await expect(page.locator('.dashboard-topbar .toolbar-language')).toBeVisible();
  await expect(dropdown).not.toContainText('English');
  await dropdown.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/settings$/);
  await expect(dropdown).toBeHidden();
  await profileTrigger.click();
  await dropdown.getByRole('button', { name: 'My profile', exact: true }).click();
  await expect(page.locator('.profile-form')).toBeVisible();
  await page.getByLabel('Profile photo').setInputFiles('public/assets/Logo/Aishwary.png');
  await expect(page.locator('.profile-identity .workspace-avatar img')).toHaveAttribute('src', /^data:image\//);
  await page.getByLabel('Display name').fill('Dashboard test profile');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.locator('.swal2-container.swal2-top-end')).toContainText('Profile updated');
  await expect(page.locator('.swal2-container.swal2-top-end')).toContainText('Saved at');
  await expect(page.locator('.toolbar-profile')).toContainText('Dashboard test profile');
  const sidebarProfile = page.locator('.sidebar-profile');
  await expect(sidebarProfile.locator('strong')).toHaveText('Dashboard test profile');
  const checkSidebarName = () => sidebarProfile.evaluate(element => {
    const name = element.querySelector('strong');
    const role = element.querySelector('small');
    const range = document.createRange();
    range.selectNodeContents(name);
    const nameBox = name.getBoundingClientRect();
    const roleBox = role.getBoundingClientRect();
    return range.getClientRects().length === 1 && roleBox.top >= nameBox.bottom && roleBox.left === nameBox.left;
  });
  expect(await checkSidebarName()).toBe(true);
  await expect(page.locator('.sidebar-avatar img')).toBeVisible();
  await page.reload();
  await expect(page.locator('.toolbar-profile img')).toBeVisible();
  await expect(page.getByLabel('Display name')).toHaveValue('Dashboard test profile');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.setViewportSize({ width: 768, height: 1024 });
  expect(await page.locator('.dashboard-topbar').evaluate((element) => element.getBoundingClientRect().height)).toBe(44);
  expect(await page.locator('.dashboard-search').evaluate((element) => element.getBoundingClientRect().height)).toBe(32);
  await expect(page.locator('.mobile-menu-button')).toBeVisible();
  await page.getByRole('button', { name: 'Sections', exact: true }).click();
  await expect(page.locator('.admin-sidebar')).toHaveAttribute('data-open', 'true');
  await page.locator('.sidebar-close').click();
  await expect(page.locator('.admin-sidebar')).toHaveAttribute('data-open', 'false');
  await page.getByRole('button', { name: 'Sections', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Sections', exact: true })).toBeFocused();
  await expect(page.locator('.admin-sidebar')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.locator('.dashboard-search').evaluate((element) => element.getBoundingClientRect().height)).toBe(36);
  await expect(page.locator('.mobile-menu-button')).toBeVisible();
  await page.getByRole('button', { name: 'Sections', exact: true }).click();
  await expect(page.locator('.admin-sidebar')).toHaveAttribute('data-open', 'true');
  expect(await checkSidebarName()).toBe(true);
  await page.locator('.sidebar-close').click();
  await expect(page.locator('.admin-sidebar')).toHaveAttribute('data-open', 'false');
  await page.getByRole('button', { name: 'Sections', exact: true }).click();
  await page.getByRole('button', { name: 'My profile', exact: true }).click();
  await expect(page.locator('.profile-form')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await profileTrigger.click();
  const bounds = await dropdown.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
  await page.keyboard.press('Tab');
  await expect(dropdown.getByRole('button', { name: 'My profile', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dropdown).toBeHidden();
  await expect(profileTrigger).toBeFocused();
  await expect(page.locator('.dashboard-topbar .toolbar-language')).toBeVisible();
  const themeToggle = page.locator('.dashboard-topbar').getByRole('button', { name: /Switch to dark theme|Switch to light theme/ });
  await expect(themeToggle).toBeVisible();
  const previous = await themeToggle.getAttribute('aria-pressed');
  await themeToggle.click();
  await expect(themeToggle).toHaveAttribute('aria-pressed', previous === 'true' ? 'false' : 'true');
  await profileTrigger.click();
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await expect(dropdown).toBeHidden();
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.locator('.toolbar-profile img')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.toolbar-profile .workspace-avatar')).toHaveText('D');
  await page.goto('/admin');
  await expect(page.getByAltText('Aishwary Farms — our family farm at Kumbhari')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('homepage editor fields adapt to columns with a rounded save footer inside the form', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email address').fill('test@example.com');
  await page.getByLabel('Password', { exact: true }).fill('Browser-test-only-2026');
  await page.getByRole('button', { name: 'Sign in securely' }).click();
  await page.getByRole('navigation', { name: 'Editor sections' })
    .getByRole('button', { name: 'Homepage', exact: true }).click();

  const form = page.locator('.homepage-editor-form');
  const savePanel = form.locator('.editor-save-panel');
  await expect(form).toBeVisible();
  await expect(savePanel).toHaveCount(1);
  await expect(savePanel.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
  await expect(savePanel.getByRole('button', { name: 'Download JSON' })).toBeVisible();
  expect(await savePanel.evaluate((element) => element.getBoundingClientRect().top))
    .toBeGreaterThan(await form.locator('input:not([type="file"])').last()
      .evaluate((element) => element.getBoundingClientRect().bottom));
  expect(await savePanel.locator('.editor-save-primary').evaluate((element) => getComputedStyle(element).borderRadius))
    .toBe('9999px');

  await savePanel.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(savePanel.locator('time')).toBeVisible();
  const savedAt = await savePanel.locator('time').getAttribute('datetime');
  expect(savedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  await expect(page.locator('.swal2-container.swal2-top-end')).toContainText('Saved at');
  await page.reload();
  await expect(page.locator('.editor-save-panel time')).toHaveAttribute('datetime', savedAt);

  for (const [width, columns] of [[1440, 3], [1024, 2], [768, 2], [390, 1], [320, 1]]) {
    await page.setViewportSize({ width, height: 900 });
    const columnCount = await form.evaluate((element) =>
      getComputedStyle(element).gridTemplateColumns.split(' ').length,
    );
    expect(columnCount).toBe(columns);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true, `Horizontal overflow at ${width}px`);
  }
});

test('settings cards fit mobile and link to the profile editor', async ({page}) => {
  await page.setViewportSize({width:320,height:800});
  await page.goto('/login');
  await page.getByLabel('Email address').fill('test@example.com');
  await page.getByLabel('Password',{exact:true}).fill('Browser-test-only-2026');
  await page.getByRole('button',{name:'Sign in securely'}).click();
  await page.waitForURL('**/admin');
  await page.goto('/admin/settings');
  await expect(page.locator('.settings-summary article')).toHaveCount(5);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const file = page.waitForEvent('download');
  await page.getByRole('button',{name:'Download workspace backup'}).click();
  expect((await file).suggestedFilename()).toBe('aishwary-workspace.json');
  await page.getByRole('button',{name:'Open profile'}).click();
  await expect(page.getByLabel('Display name')).toBeVisible();
});
