import {test,expect} from '@playwright/test';
for(const width of [390,768,1440]) test(`landing responsive ${width}`,async({page})=>{
 await page.setViewportSize({width,height:900});
 await page.goto('/');
 await expect(page.locator('.hero-art img')).toBeVisible();
 await expect(page.locator('#gallery .public-media-card')).toHaveCount(6);
 await expect(page.locator('#farm img')).toBeVisible();
 await expect(page.locator('#story .story-photos img')).toHaveCount(4);
 await expect(page.getByRole('navigation',{name:'मुख्य मेनू'}).getByRole('link',{name:'Gallery'})).toHaveAttribute('href','#gallery');
 expect(await page.locator('.hero').evaluate(el=>getComputedStyle(el).display)).toBe('grid');
 const overflow=await page.evaluate(()=>[...document.querySelectorAll('.public-site *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1 && getComputedStyle(e).position!=='absolute').map(e=>({tag:e.tagName,cls:e.className,width:e.getBoundingClientRect().width})).slice(0,12));
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),JSON.stringify(overflow)).toBe(true);
 const box=await page.locator('.hero-art img').boundingBox(); expect(box.width).toBeLessThan(width);
 await page.locator('.farm-page-grid a[href="/farm/family"]').click();
 const people=await page.locator('.tree-person').evaluateAll(nodes=>nodes.map(node=>{const image=node.querySelector('img').getBoundingClientRect();const text=node.querySelector('strong').getBoundingClientRect();return {imageWidth:image.width,imageHeight:image.height,textWidth:text.width};}));
 for(const person of people){expect(person.imageWidth).toBe(45);expect(person.imageHeight).toBe(45);expect(person.textWidth).toBeGreaterThan(55);}
 await page.getByRole('navigation',{name:'मुख्य मेनू'}).getByRole('link',{name:'Gallery'}).click();
 await expect(page.locator('.farm-inner-intro')).toHaveCount(0);
 await expect(page.locator('#gallery h1')).toBeVisible();
 await expect.poll(() => page.locator('.public-media-card').count()).toBeGreaterThan(60);
 if(width === 1440) {
   const cards = page.locator('.public-media-card');
   const total = await cards.count();
   const filters = page.getByRole('group',{name:'फोटो आणि व्हिडिओचे गट'});
   await expect(cards.first().locator('figcaption strong')).toHaveCount(0);
   await filters.getByRole('button',{name:'नवी पालवी',exact:true}).click();
   await expect(cards).toHaveCount(6);
   await filters.getByRole('button',{name:'सर्व मीडिया'}).click();
   await expect(cards).toHaveCount(total);
 }
 await page.locator('.photo-tile').first().click();await expect(page.locator('.viewer')).toBeVisible();
 const image = page.locator('.viewer img');
 expect(await image.evaluate(node => node.dispatchEvent(new MouseEvent('contextmenu', { bubbles:true, cancelable:true })))).toBe(false);
 await expect(image).toHaveAttribute('draggable', 'false');
 await page.keyboard.press('Escape');
 await page.getByRole('link',{name:'Login',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Admin sign in'})).toBeVisible();
});

test('public video viewer provides playback without an in-page download action', async ({ page }) => {
 await page.goto('/farm/videos');
 await page.locator('.public-media-open').first().click();
 const modal = page.getByRole('dialog');
 await expect(modal.locator('video')).toHaveAttribute('controlslist', /nodownload/);
 await expect(modal.locator('[download]')).toHaveCount(0);
 await expect(page.getByRole('button', { name:/Delete|Edit details/i })).toHaveCount(0);
 await page.keyboard.press('Escape');
 await expect(modal).not.toBeVisible();
});

test('all public farm pages open directly and the visit page has a working phone link',async({page})=>{
 await page.setViewportSize({width:390,height:900});
 await page.goto('/');
 const links = await page.locator('.farm-page-grid a').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href')));
 expect(links).toHaveLength(10);
 for(const link of links){
   await page.goto(link);
   await expect(page.locator('.public-site h1')).toBeVisible();
   await expect(page.locator('.brand img')).toBeVisible();
   const overflow = await page.evaluate(()=>[...document.querySelectorAll('.public-site *')].filter(element=>element.getBoundingClientRect().right>innerWidth+1 && getComputedStyle(element).position!=='absolute').map(element=>element.className).slice(0,8));
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${link} ${JSON.stringify(overflow)}`).toBe(true);
 }
 await page.goto('/farm/visit');
 await expect(page.locator('address')).toContainText('Sugar Factory Road, Kumbhari, Ranwad, Maharashtra 422308');
 await expect(page.getByRole('link',{name:'072187 94501'})).toHaveAttribute('href','tel:+917218794501');
});
