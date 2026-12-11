import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// Use the Android build version as the independent source of truth.
const buildVersion=readFileSync(new URL('../app/build.gradle',import.meta.url),'utf8').match(/versionName\s+'([^']+)'/)?.[1];
assert.ok(buildVersion,'Android build version must be defined');
const browser=await chromium.launch({headless:true});
try {
  for (const width of [360,412,768]) {
    const page=await browser.newPage({viewport:{width,height:800},isMobile:true,hasTouch:true,deviceScaleFactor:1});
    const errors=[], external=[];
    page.on('pageerror', e=>{errors.push(String(e));console.error('Browser exception:',e.stack||String(e));});
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.hostname==='127.0.0.1' || url.protocol==='blob:') return route.continue();
      external.push(url.href); return route.abort();
    });
    await page.goto('http://127.0.0.1:8765/Evolve/');
    await page.locator('#pe-sections').waitFor().catch(async error=>{
        console.error('Startup diagnostics:',JSON.stringify(await page.evaluate(()=>({ready:document.readyState,clock:!!window.peTimeClock,body:document.body?.innerText.slice(0,500),scripts:[...document.scripts].map(x=>x.src)}))));
        throw error;
    });
    await page.locator('#resRNA').waitFor();
    await page.locator('#evolution-rna').waitFor();
    assert.equal(await page.locator('#topBar .version').isVisible(),false);
    assert.equal(await page.locator('.promoBar').isVisible(),false);
    assert.ok(await page.locator('#msgQueue').isVisible());
    const left=await page.locator('.leftColumn').boundingBox();
    const right=await page.locator('#mainColumn').boundingBox();
    const log=await page.locator('#msgQueue').boundingBox();
    assert.ok(left.x+left.width<=right.x+1 && Math.abs(left.y-right.y)<=2);
    const calendar=await page.locator('#topBar').boundingBox();
    assert.ok(await page.locator('#mainColumn > #topBar').count()===1,'Calendar belongs inside right panel');
    assert.ok(calendar.x>=right.x-1 && calendar.x+calendar.width<=right.x+right.width+1);
    const headerBottom=(await page.locator('#pe-title').boundingBox()).y+(await page.locator('#pe-title').boundingBox()).height;
    assert.ok(Math.abs(left.y-headerBottom)<=2,'Left navigation begins below header');
    assert.equal(await page.locator('#pe-section-list button').evaluateAll(nodes=>nodes.some(n=>!n.textContent.trim())),false,'No empty navigation entries');
    assert.ok(left.width/right.width > .60 && left.width/right.width < .74);
    assert.ok(log.y>=right.y+right.height-2);
    const action=page.locator('#evolution-rna > a.button');
    assert.ok(await action.evaluate(el=>getComputedStyle(el).justifyContent==='flex-start'));
    assert.ok(await action.evaluate(el=>{const h=el.getBoundingClientRect().height;return h>=44&&h<=46;}));
    const compact=await action.evaluate(el=>{
        const row=el.parentElement.getBoundingClientRect(), title=el.querySelector('.aTitle').getBoundingClientRect();
        const arrow=el.parentElement.querySelector('.pe-details').getBoundingClientRect();
        return {height:row.height,center:Math.abs((title.top+title.bottom)/2-(arrow.top+arrow.bottom)/2)};
    });
    assert.ok(compact.height<=50,'Collapsed action should not reserve an empty timer row');
    assert.ok(compact.center<=2,'Action title must be centered against its arrow');
    const header=await page.locator('#pe-title strong').boundingBox();
    assert.ok(header.width>=45,'Game title must receive usable space');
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
    // Real Chromium touch input: two simultaneous contacts on one gather
    // button must yield exactly two native actions, no compatibility click.
    const getRNA=async()=>parseFloat(await page.locator('#cntRNA').innerText());
    const initial=await getRNA();
    await action.click();
    const single=(await getRNA())-initial;
    assert.ok(single>0,'Expected a single manual gathering increment');
    // Crossing 2 RNA unlocks DNA and redraws the entire evolution panel.
    // Wait for that real unlock before measuring physical input coordinates.
    await page.locator('#evolution-dna').waitFor({state:'visible'});
    await page.locator('#evolution-rna.pe-manual > a.button').waitFor({state:'visible'});
    const box=await action.boundingBox();
    await page.evaluate(()=>{
        window.peTouchTrace=[];
        for(const type of ['touchstart','touchend','touchcancel','click','pe-action-complete']){
            document.addEventListener(type,e=>{
                window.peTouchTrace.push({type,ids:Array.from(e.changedTouches||[],t=>t.identifier),target:e.target.id||e.target.closest?.('.action')?.id||'',rna:document.querySelector('#cntRNA')?.textContent});
            },true);
        }
    });
    const cdp=await page.context().newCDPSession(page);
    const point=(id,dx)=>({x:box.x+box.width/2+dx,y:box.y+box.height/2,id});
    const p1=point(1,-8),p2=point(2,8);
    const beforeTouch=await getRNA();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p1]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p1,p2]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForTimeout(350);
    const afterTouch=await getRNA();
    const trace=await page.evaluate(()=>window.peTouchTrace);
    assert.ok(Math.abs(afterTouch-beforeTouch-2*single)<.001,JSON.stringify({message:'Two contacts must gather exactly twice',width,beforeTouch,afterTouch,single,box,trace}));
    assert.equal(trace.filter(x=>x.type==='pe-action-complete').length,2,'Exactly two authoritative actions');
    assert.equal(trace.filter(x=>x.type==='click').length,0,'No compatibility click after handled touches');
    const beforeCancel=await getRNA();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p1]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    await page.waitForTimeout(350);
    assert.equal(await getRNA(),beforeCancel,'Canceled contact must not gather');
    await cdp.detach();
    await page.locator('#pe-section-toggle').click();
    assert.equal(await page.locator('#pe-section-list').isVisible(),false);
    assert.equal(await page.locator('#resources').isVisible(),true);
    await page.locator('#pe-section-toggle').click();
    assert.equal(await page.locator('#pe-section-list [data-section=physics]').count(),0);
    assert.equal(await page.locator('#pe-section-list [data-section=queue]').count(),0,'Queues must remain hidden before unlock');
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
    const storageBar=await resource.evaluate(el=>el.classList.contains('showBar'));
    await resource.locator('.res').click();
    assert.ok(await resource.locator('.pe-resource-panel').isVisible());
    assert.equal(await resource.evaluate(el=>el.classList.contains('showBar')),storageBar,'Resource name must not toggle the storage background');
    assert.match(await resource.locator('.pe-resource-panel').innerText(),/Capacity/);
    const overview=resource.locator('.pe-resource-overview');
    assert.ok(await overview.isVisible());
    assert.ok(await overview.locator('.pe-resource-icon').count()>=2);
    const overviewLayout=await overview.evaluate(el=>{
        const lines=[...el.querySelectorAll('.pe-resource-line')].map(n=>{const r=n.getBoundingClientRect();return {top:r.top,bottom:r.bottom,width:r.width};});
        return {direction:getComputedStyle(el).flexDirection,lines,stacked:lines.every((r,i)=>i===0||r.top>=lines[i-1].bottom-1)};
    });
    assert.equal(overviewLayout.direction,'column',JSON.stringify(overviewLayout));
    assert.ok(overviewLayout.stacked,'Overview must be vertically stacked, not a tile grid: '+JSON.stringify(overviewLayout));
    await resource.locator('.count').dispatchEvent('mouseover');
    assert.equal(await page.locator('#popper').isVisible(),false);
    await resource.dispatchEvent('mouseover');
    assert.equal(await page.locator('#main .hl-ca,#main .hl-cna').count(),0);
    await resource.locator('.count').click();
    assert.equal(await resource.locator('.pe-resource-panel').isVisible(),false);
    // Isolate the inline storage UI with a native-shaped resource and a
    // shared allocation callback; actual crate economics remain native and
    // are tested on the player's progressed civilization.
    {
        const fixture=await page.evaluate(()=>{
            const row=document.createElement('div');row.id='resPEStorageFixture';row.className='resource';
            row.innerHTML='<div><h3 class="res">Stone</h3><span class="count">17.43K</span></div><span class="pe-storage-placeholder" aria-hidden="true"></span><span class="diff">14.12/s</span>';
            let count=0,available=2,containers=false,containerCount=0,containerAvailable=1;
            row.peResource={
                snapshot:()=>({name:'Stone',exactAmount:'17430',amount:'17.43K',capacity:'20K',exactCapacity:String(20000+350*count+800*containerCount),rate:'14.12',seconds:null,sources:[{type:'Storage',label:'Compost Heap',value:'+4,800'},{type:'Production',label:'Quarry Workers',value:'+103.68'},{type:'Production',label:'Population',value:'-101'},{type:'Production',label:'Morale',value:'-10.14%'}],allocation:[{kind:'crate',label:'Crates',count,available,canAdd:available>0,canRemove:count>0},...(containers?[{kind:'container',label:'Containers',count:containerCount,available:containerAvailable,canAdd:containerAvailable>0,canRemove:containerCount>0}]:[])]}),
                sync(){},
                allocate(kind,delta){
                    if(kind==='crate'&&((delta===1&&available>0)||(delta===-1&&count>0))){count+=delta;available-=delta;return true;}
                    if(kind==='container'&&containers&&((delta===1&&containerAvailable>0)||(delta===-1&&containerCount>0))){containerCount+=delta;containerAvailable-=delta;return true;}
                    return false;
                }
            };
            document.getElementById('resources').prepend(row);
            window.peStorageFixture={unlock(){containers=true;document.dispatchEvent(new Event('pe-action-complete'));}};
            document.dispatchEvent(new Event('pe-action-complete'));
            return true;
        });
        assert.ok(fixture);
        const row=page.locator('#resPEStorageFixture'),panel=row.locator('.pe-resource-panel');
        await row.locator('.pe-resource-toggle').waitFor();
        assert.equal(await row.locator('.interact').count(),0);
        assert.equal(await row.locator('.pe-storage-placeholder').isVisible(),false);
        assert.equal(await panel.isVisible(),false);
        await row.locator('.count').click();
        assert.ok(await panel.locator('[data-resource-section=storage] .pe-resource-group').isVisible());
        const production=panel.locator('[data-resource-section=production]');
        assert.ok(await production.isVisible());
        assert.equal(await production.locator('.pe-resource-icon').count(),3);
        assert.equal(await production.locator('.pe-resource-line-value.has-text-success').innerText(),'+103.68');
        assert.deepEqual(await production.locator('.pe-resource-line-value.has-text-danger').allTextContents(),['-101','-10.14%']);
        assert.ok(await panel.evaluate(el=>{
            const b=el.getBoundingClientRect();
            const groups=[...el.querySelectorAll('.pe-resource-group')];
            return groups.every(g=>{const r=g.getBoundingClientRect();return r.left>=b.left-1&&r.right<=b.right+1&&g.scrollWidth<=g.clientWidth+1;});
        }),'Grouped detail cards must fit actual sidebar width');
        const plus=panel.locator('[data-storage-kind=crate][data-storage-delta="1"]');
        const minus=panel.locator('[data-storage-kind=crate][data-storage-delta="-1"]');
        assert.equal(await minus.isDisabled(),true);
        assert.equal(await panel.locator('[data-storage-kind=container]').count(),0);
        await plus.click();assert.equal(await panel.locator('.pe-allocation-count').innerText(),'1');
        await plus.click();assert.equal(await plus.isDisabled(),true);
        assert.match(await panel.innerText(),/20700/);
        await minus.click();assert.equal(await panel.locator('.pe-allocation-count').innerText(),'1');
        assert.equal(await plus.isDisabled(),false);
        await page.evaluate(()=>window.peStorageFixture.unlock());
        const con=panel.locator('[data-storage-kind=container][data-storage-delta="1"]');
        await con.click();assert.equal(await con.isDisabled(),true);
        assert.equal(await panel.locator('.pe-resource-allocation').count(),2);
        assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Inline allocation fits narrow sidebar');
        await row.locator('.pe-resource-toggle').click();
        assert.equal(await panel.isVisible(),false);
        assert.equal(await row.locator('button[data-storage-kind]').first().isVisible(),false);
        await row.evaluate(el=>el.remove());
    }
    // Unlock a real paid action via ordinary play and check the resource label
    // immediately after dispatch, before another simulation tick can run.
    await page.evaluate(()=>{
        for(let i=0;i<12;i++) document.querySelector('#evolution-rna > a.button').click();
    });
    const membrane=page.locator('#evolution-membrane');
    await membrane.waitFor({state:'visible'});
    await membrane.locator('.pe-details').click();
    assert.ok(await membrane.locator('.pe-cost-row').first().isVisible());
    // Render a real native cost with three resource states, then restore the
    // isolated browser's original resource values before normal play resumes.
    const costStates=await membrane.evaluate(el=>{
        const row=el.querySelector('.pe-cost-row[data-pe-resource="RNA"]');
        const res=document.querySelector('#resRNA').__vue__.$data;
        const required=Number(row.dataset.peRequired);
        if(!Number.isFinite(required)||required<=0||typeof res.amount!=='number')throw Error('Missing native RNA state');
        const original={amount:res.amount,max:res.max};
        const read=()=>{
            const temp=document.createElement('div');el.peAction.render(temp);
            const value=temp.querySelector('.pe-cost-row[data-pe-resource="RNA"] > [data-pe-cost-state]');
            document.dispatchEvent(new Event('pe-action-complete'));
            const header=el.querySelector(':scope > a.button');
            const title=header.querySelector('.aTitle');
            const probe=document.createElement('span');probe.className='has-text-danger';el.append(probe);
            const themeRed=getComputedStyle(probe).color;
            const headerRed=getComputedStyle(title).color===themeRed;
            probe.remove();
            return {state:value.dataset.peCostState,warning:value.classList.contains('has-text-warning'),danger:value.classList.contains('has-text-danger'),storage:el.peAction.storageBlocked(),text:value.textContent,headerRed,headerState:el.dataset.peAffordability,hasTimer:!el.querySelector('.pe-ready-time').hidden,timer:el.peAction.timer(),progress:el.peAction.progress()};

        };
        try {
            res.amount=required;res.max=required;const met=read();
            res.amount=0;res.max=required;const waiting=read();
            res.max=required-1;const storage=read();
            res.max=-1;const uncapped=read();
            return {met,waiting,storage,uncapped};
        } finally {res.amount=original.amount;res.max=original.max;document.dispatchEvent(new Event('pe-action-complete'));}
    });
    assert.equal(costStates.met.state,'met');
    assert.equal(costStates.waiting.state,'waiting');
    assert.equal(costStates.waiting.warning,true);
    assert.equal(costStates.waiting.danger,false);
    assert.equal(costStates.storage.state,'storage');
    assert.equal(costStates.storage.danger,true);
    assert.equal(costStates.storage.storage,true);
    assert.equal(costStates.storage.headerState,'storage');
    assert.equal(costStates.storage.headerRed,true,JSON.stringify(costStates));
    assert.equal(costStates.storage.timer,'');
    assert.equal(costStates.storage.hasTimer,false);
    assert.equal(costStates.storage.progress,null);
    assert.equal(costStates.waiting.headerRed,false);
    assert.equal(costStates.uncapped.headerRed,false);
    assert.equal(costStates.met.headerRed,false);
    assert.equal(costStates.uncapped.state,'waiting');
    assert.equal(costStates.uncapped.storage,false);
    assert.ok(!costStates.storage.text.includes('*'));
    // Verify compact formatting on real native cost rows and confirm that
    // raw engine amounts are retained in the accessible value.
    const compactCosts=await membrane.evaluate(el=>{
        const res=document.querySelector('#resRNA').__vue__.$data;
        const original=res.amount;
        const amounts=[617.5,1058,1381.7,12450,125000,1250000,1250000000,999999];
        try{
            return amounts.map(amount=>{
                res.amount=amount;
                const temp=document.createElement('div');el.peAction.render(temp);
                const value=temp.querySelector('.pe-cost-row[data-pe-resource="RNA"] > .pe-cost-value');
                return {display:value.querySelector('.pe-cost-number').textContent,exact:value.getAttribute('aria-label').split(' / ')[0]};
            });
        }finally{res.amount=original;}
    });
    assert.deepEqual(compactCosts.map(x=>x.display),['617.5','1.06K','1.38K','12.45K','125K','1.25M','1.25B','1M']);
    assert.deepEqual(compactCosts.map(x=>x.exact),['617.5','1058','1381.7','12450','125000','1250000','1250000000','999999']);
    const compactSidebar=await page.evaluate(()=>{
        const row=document.getElementById('resRNA'),count=document.getElementById('cntRNA');
        const vm=row.__vue__,res=vm.$data,original=res.amount;
        try{
            return [617.5,1058,1381.7,12450,1250000,999999].map(amount=>{
                res.amount=amount;row.peResource.sync();
                return {text:count.textContent,exact:count.getAttribute('aria-label'),snapshot:row.peResource.snapshot().exactAmount,vue:vm.$options.filters.size(amount)};
            });
        }finally{res.amount=original;row.peResource.sync();}
    });
    assert.deepEqual(compactSidebar.map(x=>x.text),['617.5','1.06K','1.38K','12.45K','1.25M','1M']);
    assert.ok(compactSidebar.every(x=>x.exact===x.snapshot&&x.text===x.vue),'Native and immediate sidebar formatting must agree');
    assert.ok(await page.locator('#main').evaluate(el=>getComputedStyle(el).fontFamily.includes('system-ui')),'Proportional interface font');
    for(const selector of ['#pe-title strong','#resRNA .res','#cntRNA','#evolution-rna .aTitle']){
        assert.ok(await page.locator(selector).evaluate(el=>getComputedStyle(el).fontFamily.includes('system-ui')),selector+' must use proportional font');
    }
    // Native-shaped long-label fixture, rendered inside the real mobile panel.
    // Test both one-line and fallback cases independently of the device width.
    const costLayout=await membrane.evaluate(el=>{
        const host=el.querySelector('.pe-action-content');
        const fixture=document.createElement('div');fixture.className='pe-cost-row';
        fixture.innerHTML='<span class="pe-cost-label">Knowledge</span><span class="pe-cost-value"><span class="pe-cost-number">1.38K</span> / <span class="pe-cost-number">1.8K</span></span>';
        host.append(fixture);
        const label=fixture.firstElementChild,value=fixture.lastElementChild;
        const measure=()=>({labelTop:label.getBoundingClientRect().top,labelBottom:label.getBoundingClientRect().bottom,labelHeight:label.getBoundingClientRect().height,valueTop:value.getBoundingClientRect().top,valueBottom:value.getBoundingClientRect().bottom,rowRight:fixture.getBoundingClientRect().right,valueRight:value.getBoundingClientRect().right});
        try{
            fixture.style.width='max-content';const wide=measure();
            const oneLineWidth=fixture.getBoundingClientRect().width;
            fixture.style.width=Math.max(label.getBoundingClientRect().width,value.getBoundingClientRect().width)+2+'px';
            const narrow=measure();
            return {wide,narrow,oneLineWidth,wordBreak:getComputedStyle(label).wordBreak,overflowWrap:getComputedStyle(label).overflowWrap};
        }finally{fixture.remove();}
    });
    assert.ok(Math.abs(costLayout.wide.labelTop-costLayout.wide.valueTop)<=2,JSON.stringify(costLayout));
    assert.ok(costLayout.narrow.valueTop>=costLayout.narrow.labelBottom-1,JSON.stringify(costLayout));
    assert.equal(costLayout.narrow.labelHeight,costLayout.wide.labelHeight);
    assert.ok(costLayout.narrow.valueRight<=costLayout.narrow.rowRight+1);
    assert.equal(costLayout.wordBreak,'normal');
    assert.equal(costLayout.overflowWrap,'normal');
    const purchase=await page.evaluate(()=>{
        const before=document.querySelector('#cntRNA').textContent;
        document.querySelector('#evolution-membrane .pe-build').click();
        const after=document.querySelector('#cntRNA').textContent;
        return {before,after};
    });
    assert.ok(parseFloat(purchase.after)<parseFloat(purchase.before),'Paid action must lower displayed RNA synchronously');
    // Vue must keep the original text node after an immediate purchase repaint.
    await membrane.locator('.pe-action-panel').waitFor({state:'visible'});
    const integrity=await page.evaluate(()=>{
        const count=document.querySelector('#cntRNA');
        const node=count.firstChild;
        document.querySelector('#evolution-rna > a.button').click();
        return node===count.firstChild && node.isConnected;
    });
    assert.ok(integrity,'Resource text node must remain attached to Vue');
    // Unlock organelles, then observe passive RNA production without clicking.
    await page.evaluate(()=>{
        const tap=(id,n)=>{for(let i=0;i<n;i++)document.querySelector(id)?.click();};
        tap('#evolution-rna > a.button',20);
        tap('#evolution-dna > a.button',4);
        tap('#evolution-rna > a.button',20);
    });
    const organelles=page.locator('#evolution-organelles');
    await organelles.waitFor({state:'visible'});
    await organelles.locator('a.button').first().click();
    // Numeric width changes must not change row height or move the next resource.
    const stable=await page.evaluate(()=>{
        const row=document.querySelector('#resRNA'), dna=document.querySelector('#resDNA');
        const count=document.querySelector('#cntRNA'), node=count.firstChild, original=node.nodeValue;
        const before=[row.getBoundingClientRect().height,dna.getBoundingClientRect().top];
        const measurements=[];
        for(const value of ['9','99.99','9,999.99','13.6K','1.234e123','123,456,789.12']){
            node.nodeValue=value;
            measurements.push([row.getBoundingClientRect().height,dna.getBoundingClientRect().top]);
        }
        node.nodeValue=original; row.peResource.sync();
        return {before,measurements,whiteSpace:getComputedStyle(count).whiteSpace};
    });
    assert.equal(stable.whiteSpace,'nowrap');
    assert.ok(stable.before[0]<=40,'Compact resource row must stay at most 40 CSS pixels');
    for(const measurement of stable.measurements) assert.deepEqual(measurement,stable.before,'Resource quantity changes must not shift layout');
    assert.ok(!(await page.locator('#cntRNA').innerText()).includes('/'),'Capacity belongs in resource details');
    const membraneHeader=membrane.locator('a.button').first();
    // Test the placement using a deterministic estimate while retaining
    // the real native resource classification tests above.
    const timerGeometry=await membrane.evaluate(el=>{
        const api=el.peAction;
        const original={timer:api.timer,affordable:api.affordable,storageBlocked:api.storageBlocked};
        const panel=el.querySelector('.pe-action-panel'), timer=panel.querySelector('.pe-ready-time');
        const arrow=el.querySelector('.pe-details'), header=el.querySelector('a.button');
        const mid=n=>{const r=n.getBoundingClientRect();return (r.top+r.bottom)/2;};
        const dispatch=()=>document.dispatchEvent(new Event('pe-action-complete'));
        const wasOpen=!panel.hidden;
        try {
            api.timer=()=> 'Affordable in 7s';
            api.affordable=()=>false;
            api.storageBlocked=()=>false;
            if(wasOpen)arrow.click();
            dispatch();
            const collapsedHeight=el.getBoundingClientRect().height;
            const collapsedTimerHidden=!timer.getClientRects().length;
            const centered=Math.abs(mid(header)-mid(el.querySelector('.aTitle')))<=2;
            arrow.click();dispatch();
            const r=timer.getBoundingClientRect(), p=panel.getBoundingClientRect();
            const expandedTimerVisible=!timer.hidden&&r.height>0;
            const inside=r.top>=p.top&&r.bottom<=p.bottom+1;
            const beforeBuild=r.bottom<=panel.querySelector('.pe-build').getBoundingClientRect().top+1;
            const text=timer.textContent;
            arrow.click();dispatch();
            const collapsedAgain=el.getBoundingClientRect().height;
            return {collapsedHeight,collapsedAgain,collapsedTimerHidden,centered,expandedTimerVisible,inside,beforeBuild,text,headerTimerCount:el.querySelectorAll(':scope > .pe-ready-time').length};
        } finally {
            Object.assign(api,original);
            if(wasOpen===panel.hidden)arrow.click();
            dispatch();
        }
    });
    assert.equal(timerGeometry.collapsedTimerHidden,true,JSON.stringify(timerGeometry));
    assert.equal(timerGeometry.headerTimerCount,0);
    assert.equal(timerGeometry.centered,true,JSON.stringify(timerGeometry));
    assert.equal(timerGeometry.expandedTimerVisible,true);
    assert.equal(timerGeometry.inside,true);
    assert.equal(timerGeometry.beforeBuild,true);
    assert.equal(timerGeometry.text,'Affordable in 7s');
    assert.equal(timerGeometry.collapsedAgain,timerGeometry.collapsedHeight);
    const passiveStart=await page.locator('#cntRNA').innerText();
    await page.waitForFunction(old=>parseFloat(document.querySelector('#cntRNA').textContent)>parseFloat(old),passiveStart,{timeout:15000});
    // Menu must not pause the native simulation. Spend RNA before opening it.
    await page.locator('#evolution-membrane .pe-build').click();
    await page.locator('#pe-menu').click();
    const menuStart=await page.locator('#cntRNA').innerText();
    await page.waitForFunction(old=>parseFloat(document.querySelector('#cntRNA').textContent)>parseFloat(old),menuStart,{timeout:15000});
    await page.locator('#pe-menu').click();
    await page.locator('#pe-menu').click();
    await page.locator('#pe-wide').click();
    await page.locator('.leftColumn').waitFor({state:'hidden'});
    await page.locator('#pe-menu').click();
    await page.locator('#pe-wide').click();
    await page.locator('.leftColumn').waitFor({state:'visible'});
    assert.equal(await page.locator('#msgQueueFilters').isVisible(),false);
    await page.locator('#pe-log-open').click();
    await page.locator('#pe-log-filters').waitFor({state:'visible'});
    assert.equal(await action.isVisible(),false);
    assert.equal(await page.locator('#msgQueueFilters').isVisible(),false);
    await page.locator('#pe-log-filters').click();
    assert.ok(await page.locator('#msgQueueFilters').isVisible());
    assert.ok(await page.locator('#msgQueueHeader').isVisible());
    await page.locator('#pe-log-filters').click();
    assert.equal(await page.locator('#msgQueueFilters').isVisible(),false);
    await page.locator('#pe-menu').click();
    await action.waitFor({state:'visible'});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+2));
    await page.locator('#pe-menu').click();
    await page.locator('#pe-menu-pane').waitFor({state:'visible'});
    assert.ok(await page.locator('.leftColumn').isVisible());
    assert.ok(await page.locator('#msgQueue').isVisible());
    assert.equal(await action.isVisible(),false);
    assert.equal(await page.locator('#pe-section-list [data-section=native-7]').count(),0);
    await page.locator('[data-workspace=options]').click();
    await page.locator('#settings').waitFor({state:'visible'});
    assert.equal(await page.locator('.leftColumn').isVisible(),false);
    assert.ok(await page.locator('#settings .theme').isVisible());
    assert.equal(await page.locator('#msgQueue').isVisible(),false);
    assert.equal(await page.locator('#topBar').isVisible(),false);
    assert.ok(await page.locator('[data-pe-category=appearance]').isVisible());
    assert.equal(await action.isVisible(),false);
    assert.equal(await page.locator('#importExport').isVisible(),false);
    await page.locator('#pe-menu').click();
    await page.locator('[data-workspace=save]').click();
    const saveField=page.locator('#importExport');
    await saveField.waitFor({state:'visible'});
    assert.equal(await page.locator('#settings .theme').isVisible(),false);
    const saveGroup=page.locator('#settings [data-pe-workspace=save]');
    await saveGroup.locator('#pe-native-export').click();
    assert.ok((await saveField.inputValue()).length>100);
    const originalSave=await saveField.inputValue();
    await page.locator('#pe-import-file').setInputFiles({name:'save.txt',mimeType:'text/plain',buffer:Buffer.from(originalSave)});
    await page.waitForFunction(()=>document.querySelector('.pe-save-status')?.textContent.includes('File loaded'));
    assert.equal(await saveField.inputValue(),originalSave);
    const cancelled=page.waitForEvent('dialog').then(async d=>{assert.match(d.message(),/Replace your current game/);await d.dismiss();});
    await Promise.all([cancelled,saveGroup.locator('#pe-native-import').click()]);
    assert.ok(await saveField.isVisible());
    await page.locator('#pe-menu').click();
    await page.locator('[data-workspace=about]').click();
    const about=page.locator('#pe-about');
    await about.waitFor({state:'visible'});
    assert.equal(await page.locator('meta[name="pe-version"]').getAttribute('content'),buildVersion,'Bundled version must match Android build metadata');
    await about.getByText('Physics Evolved '+buildVersion,{exact:true}).waitFor({state:'visible'});
    assert.ok(await about.getByText('Evolve Idle engine: v1.4.10',{exact:true}).isVisible());
    assert.ok(await about.getByRole('link',{name:'Open source licenses'}).isVisible());
    assert.equal(await page.locator('#topBar .version').isVisible(),false);
    assert.equal(await about.locator('.external-links').isVisible(),false);
    const notices=await page.request.get('http://127.0.0.1:8765/Evolve/licenses.html');
    assert.equal(notices.status(),200);
    const noticeText=await notices.text();
    assert.match(noticeText,/Mozilla Public License/);
    assert.match(noticeText,/Icons made by Lorc, Delapouite and Guard13007/);
    assert.match(noticeText,/Creative Commons Attribution 3.0/);
    assert.ok(await page.evaluate(()=>typeof window.peIconMarkup==='function'));
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.pe-resource-icon,.pe-details svg,.pe-resource-toggle svg,.pe-status-toggle svg')].every(el=>el.getAttribute('data-game-icon')?.endsWith('.svg'))));
    const localIcon=await page.request.get('http://127.0.0.1:8765/Evolve/game-icons/delapouite/wooden-crate.svg');
    assert.equal(localIcon.status(),200);
    assert.equal(await page.locator('#settings .theme').isVisible(),false);
    await page.locator('#pe-menu').click();
    await page.locator('[data-workspace=reset]').click();
    await page.locator('#settings .reset').waitFor({state:'visible'});
    assert.equal(await action.isVisible(),false);
    assert.equal(await page.locator('#importExport').isVisible(),false);
    assert.equal(await page.evaluate(()=>window.peHandleBack()),true);
    assert.ok(await page.locator('#pe-menu-pane').isVisible());
    assert.equal(await page.evaluate(()=>window.peHandleBack()),true);
    await action.waitFor({state:'visible'});
    assert.ok(await page.locator('.leftColumn').isVisible());
    {
    // Exercise the mobile decorator using native-shaped workforce rows without
    // modifying the player's real save or bypassing the actual engine rules.
    await page.evaluate(()=>{
        const fixture=document.createElement('section');fixture.id='pe-worker-fixture';fixture.className='content';
        fixture.innerHTML='<div id="jobs"><div class="job" id="civ-pe-test"><div class="job_label"><h3>Lumberjack</h3><span class="count">2 / 5</span></div><div class="controls"><span class="sub">-</span><span class="add">+</span></div></div><div class="job" id="civ-pe-default"><div class="job_label"><h3>Unemployed*</h3><span class="count">3</span></div><div class="controls" style="display:none"><span class="sub">-</span><span class="add">+</span></div></div><div class="job" id="civ-pe-fixed"><div class="job_label"><h3>Crew</h3><span class="count">1</span></div></div></div>';
        document.querySelector('#mainColumn').append(fixture);
        for(const job of fixture.querySelectorAll('.job'))job.peDescribe=target=>{target.textContent='Native job description';};
        const job=fixture.querySelector('#civ-pe-test');job.peAllocate=(direction,n)=>{job.dataset.allocation=direction+':'+n;};
    });
    const worker=page.locator('#civ-pe-test');
    const toggle=worker.locator('.pe-job-toggle');
    await toggle.waitFor({state:'visible'});
    const geometry=await worker.evaluate(el=>{
        const mid=n=>{const r=n.getBoundingClientRect();return (r.top+r.bottom)/2;};
        return {height:el.getBoundingClientRect().height,arrow:mid(el.querySelector('.pe-job-toggle svg')),name:mid(el.querySelector('h3')),count:mid(el.querySelector('.count'))};
    });
    assert.ok(geometry.height<=40,JSON.stringify(geometry));
    assert.ok(Math.abs(geometry.arrow-geometry.name)<=2&&Math.abs(geometry.arrow-geometry.count)<=2,JSON.stringify(geometry));
    await toggle.click();
    assert.ok(await worker.locator('.pe-job-description').isVisible());
    assert.equal(await worker.locator('.pe-job-bulk button').count(),8);
    const placement=await worker.evaluate(el=>({controls:el.querySelector('.pe-job-bulk').getBoundingClientRect().bottom,description:el.querySelector('.pe-job-description').getBoundingClientRect().top}));
    assert.ok(placement.description>=placement.controls-1);
    await worker.getByRole('button',{name:'+All',exact:true}).click();
    assert.equal(await worker.getAttribute('data-allocation'),'add:'+Number.MAX_SAFE_INTEGER);
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    await toggle.click();
    assert.equal(await worker.locator('.pe-job-panel').isVisible(),false);
    for(const id of ['civ-pe-default','civ-pe-fixed']){
        const row=page.locator('#'+id);await row.locator('.pe-job-toggle').click();
        assert.ok(await row.locator('.pe-job-description').isVisible());
        assert.equal(await row.locator('.pe-job-bulk').isVisible(),false);
    }
    assert.equal(await page.locator('.pe-info-toggle').count(),0);
    assert.equal(await page.locator('#topBar .pe-calendar-toggle').count(),1);
    await page.locator('#pe-worker-fixture').evaluate(el=>el.remove());
    }
    // Exercise crafting details in an existing resource expansion without
    // changing the save. Actual crafting recipe math is shared with native code.
    {
        const craftFixture=await page.evaluate(()=>{
            const row=document.querySelector('#resRNA');
            const api=row.peResource, original=api.snapshot;
            const toggle=row.querySelector('.pe-resource-toggle'), panel=row.querySelector('.pe-resource-panel');
            const wasOpen=!panel.hidden;
            try{
                if(wasOpen)toggle.click();
                api.snapshot=()=>({name:'Brick',capacity:null,rate:'0',seconds:null,sources:[{type:'Crafting',label:'Foundry',value:'+6%'}],crafting:[{label:'+5',requested:5,actual:0,output:'5.3',actualOutput:'0',inputs:[{name:'Cement',required:'200',enough:false}]}]});
                toggle.click();
                const expanded=panel.textContent.includes('Foundry')&&panel.textContent.includes('Cement')&&panel.textContent.includes('200')&&panel.textContent.includes('5.3');
                const inside=Boolean(panel.querySelector('[data-resource-section=crafting] table.pe-craft-table'));
                toggle.click();
                return {expanded,inside,collapsed:panel.hidden,popup:document.querySelectorAll('.popper').length};
            }finally{api.snapshot=original;if(wasOpen===panel.hidden)toggle.click();document.dispatchEvent(new Event('pe-action-complete'));}
        });
        assert.deepEqual(craftFixture,{expanded:true,inside:true,collapsed:true,popup:0});
        await page.evaluate(()=>{
            const row=document.createElement('div');row.id='resPEBrick';row.className='resource crafted';
            row.innerHTML='<div><h3 class="res">Brick</h3><span class="count">20</span></div><span class="craftable"><span><a>+1</a></span><span><a>+5</a></span><span><a>+A</a></span></span>';
            row.peResource={sync:()=>{},snapshot:()=>({name:'Brick',capacity:null,rate:null,seconds:null,sources:[],crafting:[]})};
            row.querySelector('.craftable a').addEventListener('click',()=>{row.dataset.crafted='yes';});
            document.getElementById('resources').append(row);
        });
        const crafted=page.locator('#resPEBrick');
        await crafted.locator('.pe-resource-toggle').waitFor({state:'visible'});
        await page.waitForFunction(()=>document.getElementById('resPEBrick')?.classList.contains('pe-craft-row'));
        assert.equal(await crafted.locator('.craftable').isVisible(),false);
        assert.ok(await crafted.evaluate(el=>el.getBoundingClientRect().height<=40));
        await crafted.locator('.res').click();
        assert.ok(await crafted.locator('.craftable').isVisible());
        await crafted.locator('.craftable a').first().click();
        assert.equal(await crafted.getAttribute('data-crafted'),'yes');
        assert.ok(await crafted.locator('.pe-resource-panel').isVisible());
        await crafted.locator('.pe-resource-toggle').click();
        assert.equal(await crafted.locator('.craftable').isVisible(),false);
        await crafted.evaluate(el=>el.remove());
    }
    // Native-shaped fixture: ensure rail hierarchy, persistent district collapse,
    // preserved activation listener, and same collapsed height as other cards.
    {
        const mountDistrictFixture=(checkBeforePaint=false)=>{
            const district=document.createElement('div');district.id='city-dist-pe-test';district.className='city pe-district';
            district.innerHTML='<div><h3 class="name has-text-warning">Military Complex</h3></div><div class="action" id="pe-powered"><a class="button"><span class="aTitle">Barracks</span><span class="count">2</span></a><span role="button" class="on">2</span><span role="button" class="off">0</span></div><div class="action" id="pe-ready"><a class="button"><span class="aTitle">Bank</span></a></div><div class="action" id="pe-waiting"><a class="button"><span class="aTitle">Quarry</span></a></div>';
            let city=document.querySelector('#city');
            if(!city||!city.getClientRects().length){
                city=document.createElement('section');city.id='city';city.className='content';city.dataset.peFixture='true';document.querySelector('#mainColumn').append(city);
            }
            city.append(district);
            district.peDistrict={target:district.querySelector('h3'),render:panel=>{panel.textContent='Native district description';}};
            for(const node of district.querySelectorAll('.action')){
                node.peAction={label:'Build',hasCost:true,old:false,operating:()=>node.id==='pe-powered'&&node.dataset.inactive!=='yes',affordable:()=>node.id!=='pe-waiting',storageBlocked:()=>false,progress:()=>node.id==='pe-waiting'?.5:1,timer:()=>'',render:target=>{target.textContent='Native effects';},run:()=>{}};
            }
            const powered=district.querySelector('#pe-powered');
            powered.peOriginalOn=powered.querySelector('.on');
            powered.peOriginalOn.addEventListener('click',()=>{powered.dataset.activated='yes';powered.dataset.inactive='yes';});
            powered.querySelector('.off').addEventListener('click',()=>{powered.dataset.reactivated='yes';delete powered.dataset.inactive;});
            if(checkBeforePaint){
                const hiddenBefore=getComputedStyle(powered).display==='none';
                window.peInstallDistrict(district);
                return {hiddenBefore,hiddenAfter:getComputedStyle(powered).display==='none',collapsed:district.dataset.peCollapsed};
            }
        };
        await page.evaluate(mountDistrictFixture);
        const district=page.locator('#city-dist-pe-test');
        await district.locator('.pe-district-toggle').waitFor({state:'visible'});
        const powered=district.locator('#pe-powered');
        await powered.locator('.pe-details').waitFor({state:'visible'});
        assert.equal(await powered.locator('.on').isVisible(),false);
        assert.equal(await powered.locator('.off').isVisible(),false);
        // Verify the live affordability state before testing its visual treatment.
        await district.locator('#pe-ready[data-pe-affordability="met"]').waitFor({state:'visible'});
        await district.locator('#pe-waiting[data-pe-affordability="waiting"]').waitFor({state:'visible'});
        const geometry=await district.evaluate(el=>{
            const p=el.querySelector('#pe-powered'),r=el.querySelector('#pe-ready'),w=el.querySelector('#pe-waiting');
            const districtRect=el.getBoundingClientRect(), heading=el.querySelector('h3').getBoundingClientRect();
            const cards=[p,r,w].map(node=>node.getBoundingClientRect()),rail=getComputedStyle(el,'::before');
            const railTop=districtRect.top+parseFloat(rail.top), railBottom=districtRect.bottom-parseFloat(rail.bottom);
            return {sameHeight:Math.abs(cards[0].height-cards[1].height)<=2&&Math.abs(cards[1].height-cards[2].height)<=2,contrast:getComputedStyle(r).backgroundColor!==getComputedStyle(w).backgroundColor,inside:p.querySelector(':scope > .pe-action-panel > .pe-activation > .on')===p.peOriginalOn,indented:cards.every(c=>c.left-heading.left>=10&&c.right<=districtRect.right+1),rail:rail.width==='3px'&&rail.display!=='none'&&railTop<=cards[0].top+2&&railBottom>=cards[2].bottom-2&&cards.every(c=>c.left>=districtRect.left+parseFloat(rail.left)+parseFloat(rail.width)+5)};
        });
        assert.deepEqual(geometry,{sameHeight:true,contrast:true,inside:true,indented:true,rail:true});
        assert.equal(await powered.getAttribute('data-pe-operating'),'true');
        assert.ok(await powered.locator('.pe-operating-rail').isVisible(),'Operating card has a visible marker');
        assert.ok(await powered.locator('.pe-operating-rail').evaluate(el=>el.getBoundingClientRect().width>=5));
        assert.equal(await district.locator('#pe-ready .pe-operating-rail').isVisible(),false);
        assert.equal(await district.locator('#pe-ready').getAttribute('data-pe-operating'),'false');
        assert.ok(await district.locator('#pe-waiting .pe-affordability > span').evaluate(el=>getComputedStyle(el).backgroundColor!=='rgba(0, 0, 0, 0)'),'Waiting meter has a visible fill');
        assert.equal(await district.locator('.pe-district-info').isVisible(),false);
        assert.ok(await powered.isVisible());
        const infoToggle=district.locator('.pe-district-info-toggle');
        await infoToggle.click();
        assert.equal(await infoToggle.getAttribute('aria-expanded'),'true');
        assert.equal(await district.locator('.pe-district-toggle').getAttribute('aria-expanded'),'true');
        assert.match(await district.locator('.pe-district-info').innerText(),/Native district description/);
        assert.ok(await powered.isVisible());
        await infoToggle.click();
        assert.equal(await district.locator('.pe-district-info').isVisible(),false);
        // A second district stays open when the first is collapsed.
        await page.evaluate(()=>{
            const first=document.getElementById('city-dist-pe-test');
            const second=document.createElement('div');second.id='city-dist-pe-second';second.className='city pe-district';
            second.innerHTML='<div><h3>Second District</h3></div><div class="action" id="pe-second-action"><a class="button"><span class="aTitle">Workshop</span></a></div>';
            second.peDistrict={target:second.querySelector('h3'),render:panel=>{panel.textContent='Other description';}};
            second.querySelector('.action').peAction={label:'Build',hasCost:false,old:false,affordable:()=>true,storageBlocked:()=>false,progress:()=>null,timer:()=>'',render:()=>{},run:()=>{}};
            first.after(second);
            window.peInstallDistrict(second);
        });
        const second=page.locator('#city-dist-pe-second');
        await second.locator('.pe-district-toggle').waitFor({state:'visible'});
        await district.locator('.pe-district-toggle').click();
        assert.equal(await second.locator('.pe-district-toggle').getAttribute('aria-expanded'),'true');
        assert.ok(await second.locator('.action').isVisible());
        await second.locator('.pe-district-toggle').click();
        assert.equal(await district.locator('.pe-district-toggle').getAttribute('aria-expanded'),'false');
        await second.locator('.pe-district-toggle').click();
        assert.ok(await second.locator('.action').isVisible());
        // Filters are independent of saved district collapse. Counts must
        // stay live for hidden cards, including cards inside closed groups.
        const filters=page.locator('#pe-building-filters');
        const selectFilter=async key=>filters.locator('button[data-filter="'+key+'"]').click();
        const count=district.locator('.pe-district-count');
        assert.equal(await count.innerText(),'2');
        const savedCollapse=await page.evaluate(()=>localStorage.getItem('physics-evolved.ui.collapsed-districts.v1'));
        await selectFilter('available');
        assert.ok(await district.isVisible());
        assert.equal(await second.isVisible(),false);
        assert.equal(await powered.isVisible(),false,'Filter must not expand closed district');
        assert.equal(await district.locator('.pe-district-toggle').getAttribute('aria-expanded'),'false');
        await page.evaluate(()=>{
            const waiting=document.getElementById('pe-waiting');
            waiting.peAction.affordable=()=>true;
            document.dispatchEvent(new Event('pe-action-complete'));
        });
        assert.equal(await count.innerText(),'3','Closed district count updates from native affordability');
        await page.evaluate(()=>{
            const waiting=document.getElementById('pe-waiting');
            waiting.peAction.affordable=()=>false;
            document.dispatchEvent(new Event('pe-action-complete'));
        });
        assert.equal(await count.innerText(),'2');
        await selectFilter('operating');
        assert.ok(await district.isVisible());
        assert.equal(await second.isVisible(),false);
        await page.evaluate(()=>{
            const powered=document.getElementById('pe-powered');
            powered.dataset.inactive='yes';
            document.dispatchEvent(new Event('pe-action-complete'));
        });
        assert.equal(await district.isVisible(),false);
        assert.ok(await page.locator('#city > .pe-building-empty').isVisible());
        await page.evaluate(()=>{
            delete document.getElementById('pe-powered').dataset.inactive;
            document.dispatchEvent(new Event('pe-action-complete'));
        });
        assert.ok(await district.isVisible(),'Filtered-out district can reappear without being expanded');
        assert.equal(await page.locator('#city > .pe-building-empty').isVisible(),false);
        await selectFilter('all');
        assert.ok(await second.isVisible());
        assert.equal(await page.evaluate(()=>localStorage.getItem('physics-evolved.ui.collapsed-districts.v1')),savedCollapse);
        // Exercise card-level filtering in an expanded district.
        await district.locator('.pe-district-toggle').click();
        await selectFilter('available');
        assert.ok(await powered.isVisible());
        assert.equal(await district.locator('#pe-waiting').isVisible(),false);
        await selectFilter('operating');
        assert.ok(await powered.isVisible());
        assert.equal(await district.locator('#pe-ready').isVisible(),false);
        await selectFilter('all');
        assert.ok(await district.locator('#pe-waiting').isVisible());
        await district.locator('.pe-district-toggle').click();
        await second.evaluate(el=>el.remove());
        assert.equal(await district.locator('.pe-district-toggle').getAttribute('aria-expanded'),'false');
        assert.equal(await powered.isVisible(),false);
        assert.equal(await district.locator('.pe-district-info').isVisible(),false);
        assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('physics-evolved.ui.collapsed-districts.v1')).includes('city-dist-pe-test')));
        // A native district redraw must not lose the saved collapsed state.
        await district.evaluate(el=>el.remove());
        // Mount and inspect synchronously before any animation frame can run.
        const firstPaint=await page.evaluate(mountDistrictFixture,true);
        assert.deepEqual(firstPaint,{hiddenBefore:true,hiddenAfter:true,collapsed:'true'});
        await district.locator('.pe-district-toggle').waitFor({state:'visible'});
        assert.equal(await district.locator('.pe-district-toggle').getAttribute('aria-expanded'),'false');
        assert.equal(await powered.isVisible(),false);
        await page.locator('#pe-building-filters button[data-filter="operating"]').click();
        // Full reload uses the same browser origin/storage but a new JS realm.
        await page.reload();
        await page.locator('#pe-sections').waitFor();
        await page.evaluate(mountDistrictFixture);
        await district.locator('.pe-district-toggle').waitFor({state:'visible'});
        assert.equal(await page.locator('#pe-building-filters button[data-filter="all"]').getAttribute('aria-pressed'),'true');
        assert.equal(await district.locator('.pe-district-toggle').getAttribute('aria-expanded'),'false');
        assert.equal(await powered.isVisible(),false);
        await district.locator('.pe-district-heading h3').click();
        assert.equal(await district.locator('.pe-district-toggle').getAttribute('aria-expanded'),'true');
        assert.ok(await powered.isVisible());
        assert.equal(await district.locator('.pe-district-info').isVisible(),false);
        assert.ok(await district.locator('.pe-district-info-toggle').isVisible());
        assert.ok(await page.evaluate(()=>!JSON.parse(localStorage.getItem('physics-evolved.ui.collapsed-districts.v1')).includes('city-dist-pe-test')));
        assert.equal(await powered.locator('.on').isVisible(),false);
        assert.ok(await powered.locator('.pe-operating-rail').isVisible());
        await powered.locator('.pe-details').click();
        assert.ok(await powered.locator('.on').isVisible());
        assert.ok(await powered.locator('.off').isVisible());
        const activationLayout=await powered.evaluate(el=>{
            const content=el.querySelector('.pe-action-content').getBoundingClientRect();
            const on=el.querySelector('.on'),off=el.querySelector('.off'),a=on.getBoundingClientRect(),b=off.getBoundingClientRect();
            return {below:a.top>=content.bottom-1,aligned:Math.abs(a.top-b.top)<=1,compact:a.height<=26&&b.height<=26,sideBySide:a.right<=b.left,inside:on.closest('.pe-action-panel')===el.querySelector('.pe-action-panel'),original:on===el.peOriginalOn};
        });
        assert.deepEqual(activationLayout,{below:true,aligned:true,compact:true,sideBySide:true,inside:true,original:true});
        await powered.locator('.on').click();
        assert.equal(await powered.getAttribute('data-activated'),'yes');
        assert.equal(await powered.locator('.pe-operating-rail').isVisible(),false);
        await powered.locator('.off').click();
        assert.equal(await powered.getAttribute('data-reactivated'),'yes');
        assert.ok(await powered.locator('.pe-operating-rail').isVisible());
        await powered.locator('.pe-details').click();
        assert.equal(await powered.locator('.on').isVisible(),false);
        assert.equal(await powered.locator('.off').isVisible(),false);
        assert.ok(await powered.locator('.pe-operating-rail').isVisible());
        // Exercise real native tab navigation using the existing evolution save.
        // The city is a fixture because the test save has not evolved yet.
        const fixtureHost=await district.evaluate(el=>{
            const host=el.parentElement,tab=document.querySelector('#evolution');
            if(!host.dataset.peFixture||!tab)return false;
            tab.append(host);return true;
        });
        if(fixtureHost){
            await district.locator('.pe-district-toggle').click();
            await page.locator('#pe-menu').click();
            await page.locator('[data-workspace=options]').click();
            assert.equal(await powered.isVisible(),false);
            assert.equal(await page.evaluate(()=>window.peHandleBack()),true);
            assert.equal(await page.evaluate(()=>window.peHandleBack()),true);
            await page.locator('#evolution-rna').waitFor({state:'visible'});
            await page.evaluate(()=>{const el=document.getElementById('city-dist-pe-test');if(el){const host=el.parentElement;el.remove();if(host.dataset.peFixture)host.remove();}});
            const afterTab=await page.evaluate(mountDistrictFixture,true);
            assert.deepEqual(afterTab,{hiddenBefore:true,hiddenAfter:true,collapsed:'true'});
            await district.locator('.pe-district-toggle').waitFor({state:'visible'});
            assert.equal(await powered.isVisible(),false);
            await district.locator('.pe-district-toggle').click();
            assert.ok(await powered.isVisible());
        }
        await district.evaluate(el=>{const host=el.parentElement;el.remove();if(host.dataset.peFixture)host.remove();});
    }
    // Native-shaped foundry row: no second name/count, no broken resource
    // words, and no loss of native allocation controls.
    {
        await page.evaluate(()=>{
            const host=document.createElement('section');host.id='pe-foundry-fixture';host.className='content';
            host.innerHTML='<div id="foundry"><div class="job pe-foundry-row"><div class="job_label foundry"><h3>Crafters Assigned</h3><span class="count">2 / 2</span></div><details class="pe-native-disclosure pe-foundry-disclosure"><summary aria-label="Crafters Assigned details">Details</summary><div class="pe-native-info">Native description</div></details></div><div class="job pe-foundry-row"><div class="job_label"><h3>Plywood</h3><span class="count">1</span></div><div class="controls"><span class="sub">«</span><span class="add">»</span></div><details class="pe-native-disclosure pe-foundry-disclosure"><summary aria-label="Plywood details">Details</summary><div class="pe-native-info">Native production details</div></details></div></div>';
            document.querySelector('#mainColumn').append(host);
            // The production popover bridge associates each disclosure with
            // its live native label. Without that association the periodic
            // cleanup correctly removes the synthetic disclosure as stale.
            for(const row of host.querySelectorAll('.pe-foundry-row')){
                const target=row.querySelector('.job_label'),details=row.querySelector('.pe-native-disclosure');
                details.peTarget=target;
                target.peNativeInfo=new Map([['fixture',details]]);
            }
            host.querySelector('.add').addEventListener('click',()=>{host.dataset.clicked='yes';});
        });
        const row=page.locator('#pe-foundry-fixture .pe-foundry-row').last();
        const layout=await row.evaluate(el=>{
            const title=el.querySelector('h3'),count=el.querySelector('.count'),summary=el.querySelector('summary');
            const a=title.getBoundingClientRect(),b=count.getBoundingClientRect(),c=el.querySelector('.controls').getBoundingClientRect();
            return {singleLine:getComputedStyle(title).whiteSpace==='nowrap',noDuplicate:summary.textContent==='Details'&&getComputedStyle(summary).fontSize==='0px',aligned:Math.abs((a.top+a.bottom-b.top-b.bottom)/2)<=2,controlsFit:c.right<=summary.getBoundingClientRect().left+1};
        });
        assert.deepEqual(layout,{singleLine:true,noDuplicate:true,aligned:true,controlsFit:true});
        await row.locator('.add').click();
        assert.equal(await page.locator('#pe-foundry-fixture').getAttribute('data-clicked'),'yes');
        // Explicitly exercise the same refresh path that used to race the click.
        await page.evaluate(()=>document.dispatchEvent(new Event('pe-action-complete')));
        assert.ok(await row.locator('summary').isVisible());
        await row.locator('summary').click();
        assert.ok(await row.locator('.pe-native-info').isVisible());
        await page.evaluate(()=>document.dispatchEvent(new Event('pe-action-complete')));
        assert.ok(await row.locator('.pe-native-info').isVisible(),'Live disclosure survives refresh');
        await row.locator('summary').click();
        assert.equal(await row.locator('.pe-native-info').isVisible(),false);
        // A removed native label must still cause its stale disclosure to be cleaned up.
        await row.evaluate(el=>{el.querySelector('.job_label').remove();document.dispatchEvent(new Event('pe-action-complete'));});
        assert.equal(await row.locator('.pe-native-disclosure').count(),0);
        await page.locator('#pe-foundry-fixture').evaluate(el=>el.remove());
    }
    // The evolution-stage save must not expose Diplomacy before its native
    // Civics entry unlocks. Exercise the virtual navigation independently
    // with an isolated native-shaped host; actual military unlocks are a
    // progressed-save device test.
    assert.equal(await page.locator('#pe-section-list [data-section=diplomacy]').count(),0);
    {
        const fixture=await page.evaluate(()=>{
            window.peTimeClock.setRunning(false);
            const nativeNav=document.querySelector('#mainColumn > .content > .b-tabs > .tabs')||document.querySelector('#mainTabs > .tabs');
            const original=document.getElementById('mTabCivic');
            if(original)original.id='pe-test-original-civic';
            const nav=document.createElement('nav');nav.className='tabs';
            nav.innerHTML='<ul>'+['Evolution','Civilization','Civics','Technology','Resources','Genetics','Stats','Settings'].map((name,i)=>'<li'+(i===2?' class="is-active"':'')+'><a>'+name+'</a></li>').join('')+'</ul>';
            nativeNav.before(nav);nativeNav.style.display='none';
            const host=document.createElement('div');host.id='mTabCivic';
            host.innerHTML='<div class="resTabs"><nav class="tabs">Native tabs</nav><div id="civic"><div id="civics">Domestic</div><div id="c_garrison">Compact garrison</div><div id="foreign"><button class="attack">Attack</button><span class="tspy">Spy</span></div></div></div>';
            document.querySelector('#mainColumn').append(host);
            const real=window.peCivicNav;
            let index=0,unlocked=false;
            window.peCivicNav={snapshot:()=>({index,visible:[true,true,false,unlocked,false,false,false,false],garrison:unlocked,foreign:unlocked}),select:i=>{index=i;}};
            window.peCivicFixture={unlock:()=>{unlocked=true;document.dispatchEvent(new Event('pe-action-complete'));},restore:()=>{window.peCivicNav=real;nav.remove();nativeNav.style.removeProperty('display');host.remove();if(original)original.id='mTabCivic';localStorage.removeItem('physics-evolved.ui.civic-sections.v1');}};
            document.dispatchEvent(new Event('pe-action-complete'));
            return true;
        });
        assert.ok(fixture);
        await page.locator('#mTabCivic .pe-civic-tabs [data-civic-tab=government]').waitFor();
        assert.equal(await page.locator('#pe-section-list [data-section=diplomacy]').count(),0);
        await page.evaluate(()=>window.peCivicFixture.unlock());
        const diplomacy=page.locator('#pe-section-list [data-section=diplomacy]');
        const civics=page.locator('#pe-section-list [data-section=native-2]');
        await diplomacy.click();
        await page.locator('#mTabCivic .pe-civic-tabs [data-civic-tab=military][aria-pressed=true]').waitFor();
        assert.equal(await diplomacy.getAttribute('aria-current'),'page');
        await page.locator('#mTabCivic .pe-civic-tabs [data-civic-tab=espionage]').click();
        await page.locator('#mTabCivic .pe-civic-tabs [data-civic-tab=espionage][aria-pressed=true]').waitFor();
        assert.equal(await page.locator('#mTabCivic #civics').isVisible(),false);
        assert.equal(await page.locator('#mTabCivic #c_garrison').isVisible(),false);
        assert.ok(await page.locator('#mTabCivic #foreign').isVisible());
        // Native-shaped card geometry at the real available pane width.
        const cardLayout=await page.evaluate(()=>{
            const foreign=document.querySelector('#mTabCivic #foreign');
            const card=document.createElement('div');card.className='foreign pe-intel-card';
            card.innerHTML='<button class="pe-intel-heading" aria-expanded="false"><span class="pe-intel-name">Shadow Protectorate</span><span class="pe-intel-chevron"></span></button><div class="pe-intel-summary"><span>Spies: 2</span><span>Training: 0</span></div><div class="pe-intel-panel" style="display:none"><section class="pe-intel-section"><h3>Intelligence</h3><div class="pe-intel-group"><div class="pe-intel-stat"><svg class="pe-intel-icon"></svg><span class="glabel">Economic strength:</span><span class="glevel">Recession</span></div></div></section><section class="pe-intel-section"><h3>Operations</h3><div class="pe-intel-group pe-intel-actions"><button class="gaction">Train spy</button><button class="gaction">Espionage</button></div><div class="pe-intel-missions"><div class="pe-intel-mission"><button class="button">Influence</button><div class="pe-intel-action-desc">Improve relations.</div></div></div></section></div>';
            foreign.append(card);
            const panel=card.querySelector('.pe-intel-panel'),header=card.querySelector('button');
            const collapsedHeight=card.getBoundingClientRect().height;
            header.setAttribute('aria-expanded','true');panel.style.display='block';
            const bounds=card.getBoundingClientRect(), label=card.querySelector('.glabel').getBoundingClientRect(),value=card.querySelector('.glevel').getBoundingClientRect();
            const inside=[...card.querySelectorAll('button,.pe-intel-group,.pe-intel-stat,.pe-intel-mission')].every(el=>{const r=el.getBoundingClientRect();return r.left>=bounds.left-1&&r.right<=bounds.right+1;});
            const result={expanded:bounds.height>collapsedHeight,inside,stacked:value.top>=label.bottom-1,overflow:card.scrollWidth>card.clientWidth+1};
            card.remove();return result;
        });
        assert.deepEqual(cardLayout,{expanded:true,inside:true,stacked:true,overflow:false});
        const militaryLayout=await page.evaluate(()=>{
            const host=document.getElementById('mTabCivic'),g=document.createElement('div');g.id='garrison';
            g.innerHTML='<section class="pe-military-card"><button class="pe-intel-heading pe-military-card-heading" aria-expanded="false"><span class="pe-military-title">'+window.peIconMarkup('military')+'<span>Garrison</span></span><span class="pe-intel-chevron"></span></button><div class="pe-intel-summary">Soldiers: 12 / 15</div><div class="pe-military-card-panel" style="display:none"><div class="header">Ratings</div><div class="bunk"><div class="barracks">Soldiers 12 / 15</div></div></div></section><div class="battle"><div class="launch pe-military-card"><button class="pe-intel-heading pe-military-card-heading">Shadow Protectorate</button><div class="pe-military-card-panel"><div class="pe-military-assessment">Assessment</div><button class="button campaign">Launch campaign</button></div></div></div>';
            host.append(g);
            const card=g.querySelector('section'),panel=card.querySelector('.pe-military-card-panel'),height=card.getBoundingClientRect().height;
            panel.style.display='block';
            const result={expanded:card.getBoundingClientRect().height>height,inside:[...g.querySelectorAll('button,.pe-military-card,.pe-military-card-panel')].every(el=>{const a=el.getBoundingClientRect(),b=g.getBoundingClientRect();return a.left>=b.left-1&&a.right<=b.right+1;}),overflow:g.scrollWidth>g.clientWidth+1,source:card.querySelector('svg').getAttribute('data-game-icon')};
            g.remove();return result;
        });
        assert.deepEqual(militaryLayout,{expanded:true,inside:true,overflow:false,source:'lorc/crossed-swords.svg'});

        await civics.click();
        await page.locator('#mTabCivic .pe-civic-tabs [data-civic-tab=industry]').click();
        await page.locator('#mTabCivic .pe-civic-tabs [data-civic-tab=industry][aria-pressed=true]').waitFor();
        await diplomacy.click();
        await page.locator('#mTabCivic .pe-civic-tabs [data-civic-tab=espionage][aria-pressed=true]').waitFor();
        await civics.click();
        await page.locator('#mTabCivic .pe-civic-tabs [data-civic-tab=industry][aria-pressed=true]').waitFor();
        await page.evaluate(()=>window.peCivicFixture.restore());
        await page.reload();
        await page.locator('#pe-sections').waitFor();
    }
    // Native-shaped Storage fixture: actual desktop classes plus the compact
    // renderer's classes, inside the real pane. Verify narrow and wider widths,
    // independently of the evolution-stage save's locked storage technologies.
    {
        const layout=await page.evaluate(()=>{
            const previous=document.getElementById('resStorage');
            if(previous)previous.id='pe-storage-test-original';
            const host=document.createElement('section');host.id='resStorage';
            const row=(id,dual=false)=>'<div id="'+id+'" class="market-item pe-storage-row '+(dual?'pe-storage-dual':'')+'"><h3 class="res">Knowledge storage</h3><span class="trade pe-storage-allocation pe-storage-crates"><span>Crates</span><span role="button" class="sub">−</span><span class="current">123</span><span role="button" class="add">+</span></span>'+(dual?'<span class="trade pe-storage-allocation pe-storage-containers"><span>Containers</span><span role="button" class="sub">−</span><span class="current">12</span><span role="button" class="add">+</span></span>':'')+'<button class="pe-storage-toggle" aria-expanded="false"></button><div class="pe-storage-detail" hidden>Capacity 100000</div></div>';
            host.innerHTML='<div id="createHead" class="storage-header"><div class="pe-storage-build"><button class="button">Build crate</button><button class="pe-storage-toggle"></button><div class="pe-storage-detail" hidden>Cost 10 plywood</div></div></div><div id="crateTotal" class="market-item"><span class="crtTotal"><span>Crates</span><span>123 / 1000</span></span><span class="cntTotal" style="display:none"><span>Containers</span><span>0 / 0</span></span></div>'+row('pe-single-storage')+row('pe-dual-storage',true);
            document.querySelector('#mainColumn').append(host);
            try{
                return [140,220].map(width=>{
                    host.style.width=width+'px';
                    const single=host.querySelector('#pe-single-storage'),dual=host.querySelector('#pe-dual-storage');
                    const title=single.querySelector('h3'),allocation=single.querySelector('.trade');
                    const bounds=host.getBoundingClientRect();
                    const inside=[...host.querySelectorAll('button,.trade,.current,h3,.crtTotal')].filter(el=>el.getClientRects().length).every(el=>{const r=el.getBoundingClientRect();return r.left>=bounds.left-1&&r.right<=bounds.right+1;});
                    const ar=allocation.getBoundingClientRect(),tr=title.getBoundingClientRect();
                    const dualRows=[...dual.querySelectorAll('.trade')].map(el=>el.getBoundingClientRect());
                    return {width,inside,noOverflow:host.scrollWidth<=host.clientWidth+1,singleLine:getComputedStyle(title).whiteSpace==='nowrap',sameRow:Math.abs(ar.top-tr.top)<8,dualSeparate:dualRows[1].top>=dualRows[0].bottom-1,lockedHidden:getComputedStyle(host.querySelector('.cntTotal')).display==='none'};
                });
            }finally{host.remove();if(previous)previous.id='resStorage';}
        });
        assert.deepEqual(layout,[{width:140,inside:true,noOverflow:true,singleLine:true,sameRow:false,dualSeparate:true,lockedHidden:true},{width:220,inside:true,noOverflow:true,singleLine:true,sameRow:true,dualSeparate:true,lockedHidden:true}]);
    }
    // Reproduce a real restored pet using the native save export format.
    // Native startup calls drawPet(); no synthetic disclosure or mobile hook.
    await page.evaluate(()=>{
        const save=JSON.parse(LZString.decompressFromBase64(window.exportGame()));
        save.race.pet={type:'dog',name:0,color:'black',pattern:'solid',event:0,pet:0};
        window.peTimeClock.shutdown();
        localStorage.setItem('evolved',LZString.compressToUTF16(JSON.stringify(save)));
    });
    await page.reload();
    await page.locator('#pe-sections').waitFor({state:'visible'});
    await page.locator('#playerPet .flair').waitFor({state:'visible'});
    const petLabel=await page.locator('#playerPet .flair').getAttribute('aria-label');
    assert.ok(petLabel?.includes('(dog)'));
    assert.equal(await page.locator('body > .pe-native-disclosure').count(),0,'Pet tooltip must not escape the calendar');
    assert.ok(await page.locator('#main').evaluate(el=>el.getBoundingClientRect().height>innerHeight*.5),'Game retains its viewport with a restored pet');
    assert.ok(await page.locator('#resRNA').isVisible());
    assert.ok(await page.locator('#evolution-rna').isVisible());
    assert.ok(await page.locator('#msgQueue').isVisible());
    await page.locator('#topBar .pe-calendar-toggle').click();
    assert.ok(await page.locator('#playerPetPop').isVisible(),'Native pet name available in calendar details');
    assert.ok(petLabel.startsWith((await page.locator('#playerPetPop').innerText()).trim()));
    await page.locator('#topBar .pe-calendar-toggle').click();
    assert.equal(await page.locator('#topBar .pe-calendar-info').isVisible(),false);
    {
        // Real startup save migration and foreground lifecycle. Old banked
        // time and elapsed time are replayed once, then gameplay stays at 1x.
        await page.evaluate(()=>{
            const state=JSON.parse(LZString.decompressFromBase64(window.exportGame()));
            state.settings.peTime={version:1,bank:2000,speed:15,suspended:true};
            state.settings.at=0;state.settings.pause=false;
            state.stats.current=Date.now()-4000;
            window.peTimeClock.shutdown();
            localStorage.setItem('evolved',LZString.compressToUTF16(JSON.stringify(state)));
        });
        await page.reload();
        await page.waitForFunction(()=>window.peTimeClock?.snapshot().report?.processed>=6000&&!window.peTimeClock.snapshot().catchingUp);
        const initial=await page.evaluate(()=>window.peTimeClock.snapshot());
        assert.equal(initial.speed,1);assert.ok(initial.bank<250);
        assert.ok(Number.isFinite(initial.report.processingMs)&&initial.report.processingMs>=0);
        assert.ok(initial.report.nativeCalls>0);
        assert.ok(initial.report.processed>=6000&&initial.report.processed<15000);
        assert.equal(await page.locator('#pe-offline-catchup').count(),0);
        await page.locator('#topBar .pe-calendar-toggle').click();
        assert.match(await page.locator('.pe-offline-report').innerText(),/Time processed/);
        assert.match(await page.locator('.pe-offline-report').innerText(),/Processing time/);
        const modes=initial.report.offlineModes;
        assert.ok(modes && Number.isSafeInteger(modes.native) && Number.isSafeInteger(modes.evolution));
        assert.equal(modes.native+modes.evolution+(modes.civilization||0),initial.report.nativeCalls+initial.report.analyticalTicks);
        const breakdownHeading=page.locator('.pe-offline-report summary').filter({hasText:/^Simulation breakdown$/});
        assert.equal(await breakdownHeading.count(),1);
        await breakdownHeading.click();
        const breakdown=breakdownHeading.locator('..');
        const reportText=await breakdown.innerText();
        for(const label of ['Native calls','Skipped ticks','Total ticks','Native replay','Evolution batch','Civilization batch'])assert.ok(reportText.includes(label),'Missing offline report label: '+label);
        const rejections=Object.entries(initial.report.offlineRejections||{});
        assert.ok(rejections.every(([reason,count])=>reason.length>0&&Number.isSafeInteger(count)&&count>0));
        assert.ok(rejections.reduce((sum,[,count])=>sum+count,0)<=modes.native);
        if(rejections.length){
            const reasonsHeading=breakdown.locator('summary').filter({hasText:/^Native fallback reasons$/});
            assert.equal(await reasonsHeading.count(),1);
            await reasonsHeading.click();
            const reasonText=await reasonsHeading.locator('..').innerText();
            for(const [reason] of rejections)assert.ok(reasonText.includes(reason.replace(/-/g,' ')),'Missing fallback reason: '+reason);
        }
        assert.equal(await page.locator('.pe-time-speed,.pe-time-reserve').count(),0);
        await page.locator('#topBar .pe-calendar-toggle').click();
        await page.evaluate(()=>window.peResourceDiagnostics.start(3));
        await page.waitForFunction(()=>window.peResourceDiagnostics.snapshot().remaining===0);
        const diagnostic=await page.evaluate(()=>window.peResourceDiagnostics.snapshot());
        assert.equal(diagnostic.sampled,3);
        assert.equal(diagnostic.matched+diagnostic.mismatched+diagnostic.unsupported,3);
        await page.evaluate(()=>window.peSetForeground(false));
        const stopped=await page.evaluate(()=>window.peTimeClock.snapshot().bank);
        await page.waitForTimeout(1250);
        assert.equal(await page.evaluate(()=>window.peTimeClock.snapshot().bank),stopped);
        await page.evaluate(()=>{window.peSetForeground(false);window.peSetForeground(true);window.peSetForeground(true);});
        await page.waitForFunction(()=>window.peTimeClock.snapshot().report.processed>=1000&&window.peTimeClock.snapshot().report.processed<4000&&!window.peTimeClock.snapshot().catchingUp);
        const returned=await page.evaluate(()=>window.peTimeClock.snapshot());
        assert.equal(returned.speed,1);assert.ok(returned.bank<250);
        await page.evaluate(()=>{
            const state=JSON.parse(LZString.decompressFromBase64(window.exportGame()));
            state.settings.pause=true;state.stats.current=Date.now()-60000;
            state.settings.peTime.bank=0;state.settings.peTime.session=null;
            window.peTimeClock.shutdown();
            localStorage.setItem('evolved',LZString.compressToUTF16(JSON.stringify(state)));
        });
        await page.reload();
        await page.waitForFunction(()=>window.peTimeClock?.snapshot().paused);
        assert.equal(await page.evaluate(()=>window.peTimeClock.snapshot().bank),0);

    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    await page.close();
  }
} finally { await browser.close(); }
