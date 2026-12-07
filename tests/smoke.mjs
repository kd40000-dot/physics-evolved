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
    await page.locator('#pe-sections').waitFor();
    await page.locator('#resRNA').waitFor();
    await page.locator('#evolution-rna').waitFor();
    assert.equal(await page.locator('#topBar .version').isVisible(),false);
    assert.equal(await page.locator('.promoBar').isVisible(),false);
    assert.ok(await page.locator('#msgQueue').isVisible());
    const left=await page.locator('.leftColumn').boundingBox();
    const right=await page.locator('#mainColumn').boundingBox();
    const log=await page.locator('#msgQueue').boundingBox();
    assert.ok(left.x+left.width<=right.x+1 && Math.abs(left.y-right.y)<=2);
    assert.ok(left.width/right.width > .60 && left.width/right.width < .74);
    assert.ok(log.y>=right.y+right.height-2);
    const action=page.locator('#evolution-rna > a.button');
    assert.ok(await action.evaluate(el=>getComputedStyle(el).justifyContent==='flex-start'));
    assert.ok(await action.evaluate(el=>el.getBoundingClientRect().height>=48));
    await page.locator('#evolution-rna > .pe-details').click();
    const details=page.locator('#evolution-rna > .pe-action-panel');
    await details.waitFor({state:'visible'});
    assert.ok(await details.locator('.pe-description').isVisible());
    assert.equal(await page.locator('#popper').isVisible(),false);
    const beforeBuild=await page.locator('#cntRNA').innerText();
    await details.locator('.pe-build').click();
    await page.waitForFunction(old=>document.querySelector('#cntRNA')?.textContent.trim()!==old.trim(),beforeBuild);
    await page.locator('#evolution-rna > .pe-details').click();
    assert.equal(await details.isVisible(),false);
    await page.locator('#pe-section-toggle').click();
    assert.equal(await page.locator('#pe-section-list').isVisible(),false);
    assert.equal(await page.locator('#resources').isVisible(),true);
    await page.locator('#pe-section-toggle').click();
    assert.equal(await page.locator('#pe-section-list [data-section=physics]').count(),0);
    assert.equal(await page.locator('#pe-physics').isVisible(),false);
    assert.equal(await page.locator('#pe-physics').innerText(),'');
    // Simulate an investigation appearing; remove it again to verify empty menu rule.
    await page.locator('#pe-physics').evaluate(el=>{const entry=document.createElement('div');entry.dataset.investigation='test';el.append(entry);});
    await page.locator('#pe-section-list [data-section=physics]').click();
    assert.equal(await page.locator('#pe-physics').isVisible(),true);
    await page.locator('#pe-physics [data-investigation]').evaluate(el=>el.remove());
    await page.locator('#pe-section-list [data-section=physics]').waitFor({state:'detached'});
    assert.equal(await page.locator('#pe-physics').isVisible(),false);
    const before=await page.locator('#cntRNA').innerText();
    const button=page.locator('#evolution-rna > a.button');
    await button.click();
    // Touch mode can require a second, explicit confirmation through the original popover.
    const confirm=page.locator('#touchButton');
    if(await confirm.isVisible()) await confirm.tap();
    await page.waitForFunction(old=>document.querySelector('#cntRNA')?.textContent.trim()!==old.trim(),before);
    // Resource arrow opens inline without navigating away.
    const resource=page.locator('#resRNA');
    await resource.locator('.pe-resource-toggle').click();
    assert.ok(await resource.locator('.pe-resource-panel').isVisible());
    assert.match(await resource.locator('.pe-resource-panel').innerText(),/Capacity/);
    await resource.locator('.pe-resource-toggle').click();
    assert.equal(await resource.locator('.pe-resource-panel').isVisible(),false);
    // Unlock a real paid action via ordinary play and check the resource label
    // immediately after dispatch, before another simulation tick can run.
    await page.evaluate(()=>{
        for(let i=0;i<12;i++) document.querySelector('#evolution-rna > a.button').click();
    });
    const membrane=page.locator('#evolution-membrane');
    await membrane.waitFor({state:'visible'});
    await membrane.locator('.pe-details').click();
    assert.ok(await membrane.locator('.pe-cost-row').first().isVisible());
    const purchase=await page.evaluate(()=>{
        const before=document.querySelector('#cntRNA').textContent;
        document.querySelector('#evolution-membrane .pe-build').click();
        const after=document.querySelector('#cntRNA').textContent;
        return {before,after};
    });
    assert.ok(parseFloat(purchase.after)<parseFloat(purchase.before),'Paid action must lower displayed RNA synchronously');
    await page.locator('#pe-wide').click();
    assert.equal(await page.locator('.leftColumn').isVisible(),false);
    await page.locator('#pe-wide').click();
    assert.equal(await page.locator('.leftColumn').isVisible(),true);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+2));
    await page.locator('#pe-menu').click();
    await page.locator('#settings').waitFor({state:'visible'});
    const about=page.locator('#pe-about');
    await about.locator('summary').click();
    assert.ok(await about.getByText('Physics Evolved 1.0-alpha7',{exact:true}).isVisible());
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
