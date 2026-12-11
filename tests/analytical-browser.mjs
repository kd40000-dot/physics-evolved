import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const url='http://127.0.0.1:8765/Evolve/';
const browser=await chromium.launch({headless:true});
try{
    const origin=await browser.newPage();
    origin.on('pageerror',e=>console.error('Initial browser error:',e));
    await origin.goto(url);
    await origin.waitForFunction(()=>window.peTimeClock&&window.exportGame);
    await origin.locator('#evolution-rna').waitFor();
    const base=await origin.evaluate(()=>{
        window.peTimeClock.setRunning(false);
        return JSON.parse(LZString.decompressFromBase64(window.exportGame()));
    });
    // Export an explicitly synthetic standalone benchmark save, never a
    // personal save. Predetermined distant major event isolates production.
    const fixture=await origin.evaluate(base=>{
        const g=base;
        g.evolution={dna:1,membrane:{count:2},organelles:{count:5},nucleus:{count:4},eukaryotic_cell:{count:2},mitochondria:{count:1}};
        g.tech.evo=5;g.settings.expose=true;g.settings.peExperimentalOffline=true;g.settings.pause=false;g.settings.at=0;
        g.settings.peTime={version:2,bank:28800000,phase:0,session:null,report:null};
        g.settings.peEvolutionMajor={countdown:999999,eventCheck:999999};
        g.stats.current=Date.now();g.event={t:999999,l:false};g.seed=1234;
        Object.assign(g.resource.RNA,{amount:10,max:120,delta:0,display:true,rate:1});
        Object.assign(g.resource.DNA,{amount:0,max:140,delta:0,display:true,rate:1});
        return LZString.compressToBase64(JSON.stringify(g));
    },base);
    writeFileSync('Physics-Evolved-alpha16.2-benchmark-save.txt',fixture+'\n');
    await origin.close();
    async function replay({experimental,bank,countdown,seed}){
        const page=await browser.newPage({viewport:{width:412,height:800},isMobile:true,hasTouch:true});
        const errors=[];page.on('pageerror',e=>errors.push(String(e)));
        await page.addInitScript(({base,experimental,bank,countdown,seed})=>{
            // Browser fixture only: identical deterministic random sources.
            Math.random=()=>0.99;
            Object.defineProperty(Crypto.prototype,'getRandomValues',{configurable:true,value(arr){arr.fill(0xffffffff);return arr;}});
            document.addEventListener('pe-time-change',()=>{
                if(!sessionStorage.getItem('pe-analytical-fixture')||window.__analyticalResult)return;
                const clock=window.peTimeClock,s=clock?.snapshot();
                if(!s?.report||s.catchingUp||s.report.processed!==bank)return;
                window.__analyticalResult={report:s.report};
                clock.setRunning(false);
                window.__analyticalResult.state=JSON.parse(LZString.decompressFromBase64(window.exportGame()));
            });
        },{base,experimental,bank,countdown,seed});
        await page.goto(url);
        await page.waitForFunction(()=>window.peTimeClock&&window.exportGame);
        await page.evaluate(({base,experimental,bank,countdown,seed})=>{
            const g=base;
            g.evolution={dna:1,membrane:{count:2},organelles:{count:5},nucleus:{count:4},eukaryotic_cell:{count:2},mitochondria:{count:1}};
            g.tech.evo=5;
            g.settings.expose=experimental;g.settings.peExperimentalOffline=experimental;
            g.settings.pause=false;g.settings.at=0;
            g.settings.peTime={version:2,bank,phase:0,session:null,report:null};
            delete g.settings.peEvolutionMajor;
            g.stats.current=Date.now()+60000;
            g.event={t:countdown,l:false};g.seed=seed;
            Object.assign(g.resource.RNA,{amount:10,max:120,delta:0,display:true,rate:1});
            Object.assign(g.resource.DNA,{amount:0,max:140,delta:0,display:true,rate:1});
            window.peTimeClock.shutdown();
            localStorage.setItem('evolved',LZString.compressToUTF16(JSON.stringify(g)));
            sessionStorage.setItem('pe-analytical-fixture','ready');
        },{base,experimental,bank,countdown,seed});
        await page.reload();
        await page.waitForFunction(()=>window.__analyticalResult?.state,{},{timeout:120000});
        const result=await page.evaluate(()=>window.__analyticalResult);
        assert.deepEqual(errors,[]);
        await page.close();
        return result;
    }
    const model=s=>({RNA:s.resource.RNA.amount,DNA:s.resource.DNA.amount,
        rates:[s.resource.RNA.diff,s.resource.DNA.diff],deltas:[s.resource.RNA.delta,s.resource.DNA.delta],
        evolution:s.evolution,tech:s.tech,event:s.event,seed:s.seed,phase:s.settings.peTime.phase});
    const native=await replay({experimental:false,bank:60000,countdown:999999,seed:1234});
    const analytical=await replay({experimental:true,bank:60000,countdown:999999,seed:1234});
    console.log('60s native report',JSON.stringify(native.report));
    console.log('60s analytical report',JSON.stringify(analytical.report));
    assert.deepEqual(model(analytical.state),model(native.state));
    assert.ok(analytical.report.analyticalTicks>200,'Real ordinary evolution must use long analytical intervals');
    assert.ok(analytical.report.nativeCalls<10,'No periodic replay bottleneck for certified evolution');
    const eventNative=await replay({experimental:false,bank:5000,countdown:1,seed:1234});
    const eventAnalytical=await replay({experimental:true,bank:5000,countdown:1,seed:1234});
    assert.deepEqual(model(eventAnalytical.state),model(eventNative.state));
    assert.equal(eventAnalytical.state.event.t,eventNative.state.event.t);
    const long=await replay({experimental:true,bank:28800000,countdown:999999,seed:1234});
    console.log('8h actual browser analytical report',JSON.stringify(long.report));
    assert.equal(long.report.processed,28800000);
    assert.ok(long.report.nativeCalls<10);
    assert.equal(long.state.resource.RNA.amount,long.state.resource.RNA.max);
    assert.equal(long.state.resource.DNA.amount,long.state.resource.DNA.max);
    assert.equal(long.state.event.t,999999-5760);
    assert.equal(long.state.settings.peTime.phase,0);
    console.log('Real browser ordinary evolution parity, major event resolution, exact eight-hour debit and analytical coverage passed');
}finally{await browser.close();}
