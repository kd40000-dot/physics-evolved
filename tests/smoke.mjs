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
    assert.equal(await page.locator('#topBar .version').isVisible(),false);
    assert.equal(await page.locator('.promoBar').isVisible(),false);
    assert.ok(await page.evaluate(()=>{
      const stock=document.querySelector('#resources');
      const row=document.querySelector('#resRNA');
      return stock.getBoundingClientRect().height <= row.getBoundingClientRect().height+12;
    }), 'Stockpile must fit its visible early-game row');
    assert.ok(await page.locator('#pe-resource-columns').isVisible());
    assert.match(await page.locator('#pe-resource-columns').innerText(),/Stored \/ capacity/);
    const action=page.locator('#evolution-rna > a.button');
    assert.ok(await action.evaluate(el=>getComputedStyle(el).justifyContent==='flex-start'));
    assert.ok(await action.evaluate(el=>el.getBoundingClientRect().height>=42));
    const before=await page.locator('#cntRNA').innerText();
    const button=page.locator('#evolution-rna');
    await button.click();
    // Touch mode can require a second, explicit confirmation through the original popover.
    const confirm=page.locator('#touchButton');
    if(await confirm.isVisible()) await confirm.tap();
    await page.waitForFunction(old=>document.querySelector('#cntRNA')?.textContent.trim()!==old.trim(),before);
    await page.locator('#pe-stock-header button').click();
    assert.equal(await page.locator('#resources').isVisible(),false);
    assert.equal(await page.locator('#pe-resource-columns').isVisible(),false);
    await page.locator('#pe-nav [data-view=stock]').click();
    assert.equal(await page.locator('#resources').isVisible(),true);
    assert.equal(await page.locator('#pe-resource-columns').isVisible(),true);
    await page.locator('#pe-nav [data-view=log]').click();
    assert.equal(await page.locator('#msgQueue').isVisible(),true);
    assert.equal(await page.locator('#pe-resource-columns').isVisible(),false);
    await page.locator('#pe-nav [data-view=game]').click();
    assert.equal(await page.locator('#mainColumn').isVisible(),true);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+2));
    await page.locator('#mainColumn .tabs').getByText('Settings', {exact:true}).click();
    await page.locator('#settings').waitFor({state:'visible'});
    const about=page.locator('#pe-about');
    await about.locator('summary').click();
    assert.ok(await about.getByText('Physics Evolved 1.0-alpha4',{exact:true}).isVisible());
    assert.ok(await about.getByText('Evolve Idle engine: v1.4.10',{exact:true}).isVisible());
    assert.ok(await about.getByRole('link',{name:'Open source licenses'}).isVisible());
    assert.equal(await page.locator('#topBar .version').isVisible(),false);
    assert.equal(await about.locator('.external-links').isVisible(),false);
    const notices=await page.request.get('http://127.0.0.1:8765/Evolve/licenses.html');
    assert.equal(notices.status(),200);
    assert.match(await notices.text(),/Mozilla Public License/);
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    await page.close();
  }
} finally { await browser.close(); }
