import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true});
try{
    const page=await browser.newPage({viewport:{width:412,height:800},isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>{errors.push(String(e));console.error('Civilization page error:',e);});
    page.on('console',m=>{if(m.text().startsWith('PE fixture:'))console.log(m.text());});
    page.setDefaultTimeout(15000);
    // Keep external astrology/holidays and native random checks reproducible.
    await page.clock.setFixedTime(new Date('2025-12-11T12:00:00Z'));
    // Native world creation requires varied random draws (e.g. unique choices).
    // Freeze draws only during measured replay, never during initialization.
    await page.addInitScript(()=>{let seed=123456789;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};});
    console.log('PE fixture: initial navigation');
    await page.goto('http://127.0.0.1:8765/Evolve/',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.peCivilizationTest&&window.peTimeClock);
    console.log('PE fixture: native sentience initialization');
    await page.evaluate(()=>window.peCivilizationTest.initialize());
    console.log('PE fixture: reload initialized save');
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.peCivilizationTest&&window.peTimeClock);
    console.log('PE fixture: before warmup',JSON.stringify(await page.evaluate(()=>window.peCivilizationTest.inspect())));
    console.log('PE fixture: native warmup');
    const start=await page.evaluate(()=>{Math.random=()=>.99;return window.peCivilizationTest.run(20);});
    console.log('PE fixture: after warmup',JSON.stringify(await page.evaluate(()=>window.peCivilizationTest.inspect())));
    assert.equal(start.state.race.species,'sporgar');
    assert.equal(start.firstRun,false);
    assert.equal(start.phase,0);
    console.log('PE fixture: analytical projection');
    const plans=await page.evaluate(()=>[1,3,4,97,100].map(ticks=>window.peCivilizationTest.project(ticks)));
    const plan=plans[plans.length-1];
    assert.ok(plan.ok,JSON.stringify({reason:plan.reason,boundaries:plan.boundaries,race:start.state.race,
        tech:start.state.tech,city:Object.keys(start.state.city),garrison:start.state.civic.garrison}));
    assert.ok(plan.processed>=20,'Synthetic fixture must cross at least one full long loop');
    assert.equal(plan.liveEligible,false);
    console.log('PE fixture: native comparison');
    let elapsed=0;
    for(const candidate of plans){
    assert.ok(candidate.ok,JSON.stringify({reason:candidate.reason,boundaries:candidate.boundaries}));
    const actual=await page.evaluate(ticks=>window.peCivilizationTest.run(ticks,true),candidate.processed-elapsed);
    elapsed=candidate.processed;
    assert.equal(actual.phase,candidate.phase);
    const projected=candidate.projectedState;
    const differences=[];
    function diff(a,b,path=[]){
        if(a===b)return;
        if(a&&b&&typeof a==='object'&&typeof b==='object'){
            for(const k of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[k],b[k],[...path,k]);
        }else differences.push({path:path.join('.'),predicted:a,actual:b});
    }
    diff(projected,actual.state);
    const modeled=(s)=>({
        resources:Object.fromEntries(Object.entries(s.resource).map(([id,r])=>[id,{amount:r.amount,max:r.max,delta:r.delta,diff:r.diff,value:r.value}])),
        jobs:Object.fromEntries(Object.entries(s.civic).filter(([id,j])=>j&&typeof j.workers==='number').map(([id,j])=>[id,{workers:j.workers,max:j.max}])),
        morale:s.city.morale.current,power:s.city.power,powerTotal:s.city.power_total,
        calendar:s.city.calendar,days:s.stats.days,event:s.event.t,minor:s.m_event.t,
        foreign:s.civic.foreign,pet:s.race.pet
    });
    console.log('Native civilization replay',JSON.stringify({ticks:candidate.processed,days:candidate.projectedDays,
        mismatchCount:differences.length,differences:differences.slice(0,100)}));
    assert.deepEqual(modeled(projected),modeled(actual.state));
    assert.deepEqual(projected,actual.state,'Complete serialized fixture parity at tick '+elapsed);
    const runtimeDifferences=[];
    for(const key of new Set([...Object.keys(candidate.projectedRuntime),...Object.keys(actual.runtime)])){
        try{assert.deepEqual(candidate.projectedRuntime[key],actual.runtime[key]);}
        catch{runtimeDifferences.push(key);}
    }
    console.log('Native runtime replay',JSON.stringify({ticks:elapsed,differences:runtimeDifferences,otherCacheKeys:Object.keys(actual.otherRuntime.tmp_vars)}));
    assert.deepEqual(candidate.projectedRuntime,actual.runtime,'Projected runtime subset at tick '+elapsed);
    assert.equal(candidate.completeRuntime,false);
    }
    assert.deepEqual(errors,[]);
    console.log('Synthetic Sporgar complete serialized state matched native full-dispatch replay at five prefixes');
}finally{await browser.close();}
