import { test, expect } from '@playwright/test';

test('reference dashboard actions open forms and task status persists', async ({page}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login');
  await page.getByLabel('Email address').fill('test@example.com');
  await page.getByLabel('Password', {exact:true}).fill('Browser-test-only-2026');
  await page.getByRole('button', {name:'Sign in securely'}).click();
  const quick = page.locator('.overview-quick-actions');
  await quick.getByRole('button', {name:'Add Family Member'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', {name:'Cancel',exact:true}).click();
  await page.getByRole('navigation').getByRole('button',{name:'Overview',exact:true}).click();
  await quick.getByRole('button', {name:'Add Farm',exact:true}).click();
  await expect(page.getByLabel('Farm name *',{exact:true})).toBeVisible();
  await page.getByRole('navigation').getByRole('button',{name:'Overview',exact:true}).click();
  await quick.getByRole('button', {name:'Add Crop',exact:true}).click();
  await expect(page.locator('#create-crop input').first()).toBeFocused();
  await page.getByRole('navigation').getByRole('button',{name:'Overview',exact:true}).click();
  await quick.getByRole('button', {name:'Create Task',exact:true}).click();
  const form = page.locator('.task-form');
  const calendar = page.locator('.task-calendar');
  const title = form.getByLabel('Task',{exact:true});
  const dueDate = form.getByLabel('Due date',{exact:true});
  const assignee = form.getByLabel('Assigned to',{exact:true});
  const layout = () => page.locator('.task-workspace-grid').evaluate(grid => {
    const box = selector => grid.querySelector(selector).getBoundingClientRect().toJSON();
    return { form: box('.task-form'), calendar: box('.task-calendar'), title: box('[name="title"]'),
      dueDate: box('[name="date"]'), assignee: box('[name="assignee"]') };
  });
  await page.setViewportSize({width:1440,height:900});
  const desktop = await layout();
  expect(desktop.title.width).toBeGreaterThan(desktop.form.width * .85);
  expect(desktop.dueDate.y).toBe(desktop.assignee.y);
  expect(desktop.calendar.x).toBeGreaterThan(desktop.form.x + desktop.form.width);
  await form.getByLabel('Task',{exact:true}).fill('Check irrigation');
  const planned = await page.evaluate(() => {
    const now = new Date();
    const day = now.getDate() === 1 ? 2 : 1;
    const date = new Date(now.getFullYear(), now.getMonth(), day);
    return {
      input: [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(day).padStart(2, '0')].join('-'),
      label: date.toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' }),
    };
  });
  await dueDate.fill(planned.input);
  await form.getByRole('combobox',{name:'Status',exact:true}).selectOption('in-progress');
  await form.getByRole('button',{name:'Add task',exact:true}).click();
  await page.reload();
  await expect(page.locator('.admin-table')).toContainText('Check irrigation');
  await page.setViewportSize({width:390,height:844});
  const mobile = await layout();
  expect(mobile.dueDate.y).toBeLessThan(mobile.assignee.y);
  expect(mobile.calendar.y).toBeGreaterThan(mobile.form.y + mobile.form.height);
  const scheduled = calendar.getByRole('button', { name: `${planned.label}, 1 task`, exact: true });
  await scheduled.click();
  await expect(scheduled).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.admin-table')).toContainText('Check irrigation');
  await calendar.getByRole('button',{name:'Today',exact:true}).click();
  await expect(page.locator('.task-table-card')).toContainText('No tasks match this date or status.');
  await page.getByRole('button',{name:'Show all dates'}).click();
  await expect(page.locator('.admin-table')).toContainText('Check irrigation');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.setViewportSize({width:1280,height:800});
  await page.getByRole('navigation').getByRole('button',{name:'Overview',exact:true}).click();
  await expect(page.locator('.task-status-legend li').filter({hasText:'In progress'})).toContainText('1');
});
