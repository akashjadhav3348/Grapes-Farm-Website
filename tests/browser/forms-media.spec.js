import { test, expect } from '@playwright/test';
import path from 'node:path';
import { readdirSync } from 'node:fs';

async function signIn(page) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill('test@example.com');
  await page.getByLabel('Password', {exact:true}).fill('Browser-test-only-2026');
  await page.getByRole('button',{name:'Sign in securely'}).click();
  await expect(page.locator('#dashboard')).toBeVisible();
}

async function saveAndWait(page) {
  await page.locator('.editor-save-panel').getByRole('button',{name:'Save',exact:true}).click();
  const toast = page.locator('.swal2-toast');
  await expect(toast).toBeVisible();
  await expect(page.locator('.dashboard-swal-layer')).toHaveJSProperty('popover','manual');
  expect(await page.locator('.dashboard-swal-layer').evaluate(element =>
    getComputedStyle(element,'::before').backdropFilter)).toContain('blur');
  await expect(page.locator('#root')).toHaveJSProperty('inert',true);
  await expect(toast).toBeHidden({timeout:5000});
  await expect(page.locator('#root')).toHaveJSProperty('inert',false);
}

test('required editor fields, crop without image and timed blurred toast',async({page})=>{
  await signIn(page);
  await page.goto('/admin/hero');
  const title = page.getByLabel('Main title',{exact:true});
  const original = await title.inputValue();
  await title.fill('');
  await page.locator('.editor-save-panel').getByRole('button',{name:'Save',exact:true}).click();
  await expect(page.locator('.swal2-toast')).toContainText('Unable to save changes');
  await expect(page.locator('.swal2-toast')).toBeHidden({timeout:5000});
  await title.fill(original);
  await saveAndWait(page);
  await page.goto('/admin/crops');
  await expect(page.locator('.admin-page-content input[type=file]:not(.sr-only)')).toHaveCount(0);
  const crop = page.locator('#create-crop');
  await crop.getByRole('button',{name:'Add crop to draft'}).click();
  await expect(crop.getByRole('alert')).toContainText('Enter a crop name');
  await crop.getByLabel('Crop name *',{exact:true}).fill('Local test crop');
  await crop.getByRole('button',{name:'Add crop to draft'}).click();
  await saveAndWait(page);
  await page.reload();
  await expect(page.getByLabel('Crop name',{exact:true}).last()).toHaveValue('Local test crop');
});

test('gallery accepts a video, persists it and renders preview after reload',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await signIn(page);
  await page.goto('/admin/gallery');
  const group = page.getByLabel('Upload to', { exact:true });
  await group.selectOption({ index:1 });
  const groupName = await group.locator('option:checked').textContent();
  const upload = page.getByRole('button', { name:'Add photos / videos', exact:true });
  await expect(upload).toBeVisible();
  await expect(upload).toHaveCSS('color', 'rgb(255, 255, 255)');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), upload.click()]);
  await chooser.setFiles(path.resolve('public/assets/farm/12.mp4'));
  const preview = page.getByLabel('12.mp4', { exact:true });
  await expect(preview.last()).toHaveAttribute('src',/^data:video\/mp4;base64,/);
  await expect(page.locator('.gallery-library-card').filter({ has:preview })).toContainText(groupName);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await saveAndWait(page);
  await page.reload();
  await expect(preview.last()).toHaveAttribute('src',/^data:video\/mp4;base64,/);
  for (const path of ['/', '/farm/gallery', '/farm/videos']) {
    await page.goto(path);
    const first = page.locator('.public-media-card').first();
    await expect(first).toContainText(groupName);
    await expect(first.locator('figcaption strong')).toHaveCount(0);
    await first.getByRole('button').click();
    await expect(page.getByRole('dialog').locator('video')).toHaveAttribute('src',/^data:video\/mp4;base64,/);
    await page.keyboard.press('Escape');
  }
});

test('SweetAlert confirmation cancels or deletes a stored task',async({page})=>{
  await signIn(page);
  await page.goto('/admin/tasks');
  const form = page.locator('.task-form');
  await form.getByLabel('Task',{exact:true}).fill('Confirmation task');
  await form.getByLabel('Due date',{exact:true}).fill('2099-02-01');
  await form.getByRole('button',{name:'Add task',exact:true}).click();
  await expect(page.locator('.swal2-toast')).toBeHidden({timeout:5000});
  const row = page.locator('tbody tr').filter({hasText:'Confirmation task'});
  await row.getByRole('button',{name:'Delete',exact:true}).click();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await expect(row).toBeVisible();
  await row.getByRole('button',{name:'Delete',exact:true}).click();
  await page.getByRole('button',{name:'Confirm',exact:true}).click();
  await expect(row).toHaveCount(0);
  await expect(page.locator('.swal2-toast')).toBeHidden({timeout:5000});
  await expect(page.locator('#root')).toHaveJSProperty('inert',false);
  await page.reload();
  await expect(page.locator('tbody')).not.toContainText('Confirmation task');
});

test('gallery filters and one-click deletion sync the draft to browser, GitHub and folder',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle('public', { create: true });
    };
  });
  await signIn(page);
  await page.goto('/admin/hero');
  await page.getByRole('button',{name:'Force delete photo',exact:true}).click();
  await expect(page.locator('.swal2-html-container')).toContainText('Homepage · hero photo');
  await expect(page.locator('.swal2-html-container')).toContainText('Gallery');
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await expect(page.locator('.homepage-draft-photo img')).toBeVisible();
  await page.getByRole('button',{name:'Force delete photo',exact:true}).click();
  await page.getByRole('button',{name:'Force delete',exact:true}).click();
  await expect(page.locator('.homepage-draft-photo')).toContainText('No homepage photo');
  await page.goto('/admin/gallery');
  const cards = page.locator('.gallery-library-card');
  await expect(cards.first()).toBeVisible();
  await expect(cards.locator('img[src$="/73.jpg"]')).toHaveCount(0);
  const total = await cards.count();
  expect(total).toBeGreaterThan(60);
  await page.getByLabel('Media type').selectOption('video');
  await page.getByRole('button', {name:'Apply filters'}).click();
  await expect(cards.locator('img')).toHaveCount(0);
  await page.getByRole('button', {name:'Clear', exact:true}).click();
  await expect(cards).toHaveCount(total);
  await page.locator('#gallery-upload input').setInputFiles(path.resolve('public/assets/farm/12.mp4'));
  const upload = page.getByLabel('12.mp4', { exact:true });
  await expect(upload).toHaveAttribute('src',/^data:video\/mp4;base64,/);
  let tree;
  let updated;
  const assets = readdirSync('public/assets', {recursive:true,withFileTypes:true}).filter(entry=>entry.isFile()).map(entry=>({
    type:'blob', mode:'100644', path:`public/assets/${path.basename(entry.parentPath)}/${entry.name}`,
  }));
  const headers = {'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
  await page.route('https://api.github.com/repos/**',async route=>{
    const method = route.request().method();
    const path = new URL(route.request().url()).pathname;
    if (method==='OPTIONS') return route.fulfill({status:204,headers});
    if (path.includes('/contents/')) return route.fulfill({status:404,headers});
    let json = {};
    if (path.includes('/git/ref/')) json = {object:{sha:'old-commit'}};
    if (method==='GET' && path.endsWith('/old-commit')) json = {tree:{sha:'old-tree'}};
    if (method==='GET' && path.endsWith('/old-tree')) json = {tree:assets,truncated:false};
    if (path.endsWith('/git/blobs')) json = {sha:'binary-asset'};
    if (path.endsWith('/git/trees')) { tree = route.request().postDataJSON(); json = {sha:'new-tree'}; }
    if (path.endsWith('/git/commits')) json = {sha:'new-commit'};
    if (method==='PATCH') updated = route.request().postDataJSON();
    return route.fulfill({json,headers});
  });
  await page.getByRole('button',{name:'Save destinations'}).click();
  const destinations = page.getByRole('dialog',{name:'Save destinations'});
  await destinations.getByLabel('GitHub access token').fill('mock-token');
  await destinations.getByRole('button',{name:'Connect GitHub'}).click();
  await expect(destinations.getByLabel('GitHub access token')).toHaveValue('');
  await destinations.getByRole('button',{name:'Choose folder'}).click();
  await expect(destinations).toContainText('Project folder connected.');
  await destinations.getByRole('button',{name:'Done'}).click();
  await page.getByRole('button',{name:/^Delete permanently:/}).first().click();
  const results = page.locator('.dashboard-save-results');
  await expect(results).toContainText('public/content.json and media saved');
  await expect(results.getByRole('link',{name:'View commit'})).toBeVisible();
  expect(updated).toEqual({sha:'new-commit',force:false});
  expect(tree.tree).toContainEqual(expect.objectContaining({path:expect.stringMatching(/^public\/assets\/farm\/upload-.*\.mp4$/),sha:'binary-asset'}));
  expect(tree.tree).toContainEqual(expect.objectContaining({path:'public/assets/farm/28.jpg',sha:null}));
  expect(tree.tree).toContainEqual(expect.objectContaining({path:'public/assets/thumb/28.jpg',sha:null}));
  expect(tree.tree).toContainEqual(expect.objectContaining({path:'public/assets/farm/73.jpg',sha:null}));
  expect(JSON.parse(tree.tree[0].content).hero.image).toBe('');
  expect(JSON.parse(tree.tree[0].content).gallery[0].items.at(-1).src).toMatch(/^farm\/upload-.*\.mp4$/);
  const folder = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const selected = await root.getDirectoryHandle('public');
    const manifest = await (await selected.getFileHandle('content.json')).getFile();
    const content = JSON.parse(await manifest.text());
    const filename = content.gallery[0].items.at(-1).src.split('/').at(-1);
    const assets = await selected.getDirectoryHandle('assets');
    const farm = await assets.getDirectoryHandle('farm');
    const video = await (await farm.getFileHandle(filename)).getFile();
    return { content, videoSize: video.size };
  });
  expect(folder.content).toEqual(JSON.parse(tree.tree[0].content));
  expect(folder.videoSize).toBeGreaterThan(0);
  await page.reload();
  await expect(upload).toHaveAttribute('src',/^data:video\/mp4;base64,/);
  await page.getByRole('button',{name:'Save destinations'}).click();
  await expect(destinations).toContainText('Connected to public folder.');
});
