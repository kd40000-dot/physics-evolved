import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true});
try {
  for (const width of [360,412,768]) {
    const page=await browser.newPage({viewport:{width,height:800},isMobile:true,hasTouch:true,deviceScaleFactor:1});
    const errors=[], external=[];
    page.on('pageerror', e=>errors.push(String(e)));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.hostname==='127.0.0.1' || url.protocol==='blob:') return route.continue();
      external.push(url.href); return route.abort();
    });
    await page.goto('http://127.0.0.1:8765/Evolve/');
    await page.locator('#pe-nav').waitFor();
    await page.locator('#resRNA').waitFor();
    await page.locator('#evolution-rna').waitFor();
    const before=await page.locator('#cntRNA').innerText();
    const button=page.locator('#evolution-rna');
    await button.click();
    // Touch mode can require a second, explicit confirmation through the original popover.
    const confirm=page.locator('#touchButton');
    if(await confirm.isVisible()) await confirm.tap();
    await page.waitForFunction(old=>document.querySelector('#cntRNA')?.textContent.trim()!==old.trim(),before);
    await page.locator('#pe-stock-header button').click();
    assert.equal(await page.locator('#resources').isVisible(),false);
    await page.locator('#pe-nav [data-view=stock]').click();
    assert.equal(await page.locator('#resources').isVisible(),true);
    await page.locator('#pe-nav [data-view=log]').click();
    assert.equal(await page.locator('#msgQueue').isVisible(),true);
    await page.locator('#pe-nav [data-view=game]').click();
    assert.equal(await page.locator('#mainColumn').isVisible(),true);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+2));
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    await page.close();
  }
} finally { await browser.close(); }
