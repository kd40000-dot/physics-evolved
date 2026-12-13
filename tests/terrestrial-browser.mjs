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
    // The signed-bundle preview is exposed only through developer mode.
    // The test fixture checks its availability without mutating any state.
    const previewDisabled=await page.evaluate(()=>window.peTerrestrialPreview());
    assert.deepEqual(previewDisabled,{ok:false,reason:'developer-tools-disabled'});
    const preview=await page.evaluate(()=>window.peCivilizationTest.preview());
    assert.ok(preview.ok,JSON.stringify(preview));
    assert.equal(preview.mode,'read-only-preview');
    assert.equal(preview.liveEligible,false);
    assert.ok(preview.projectedTicks>0&&preview.projectedTicks<=115200);
    assert.deepEqual(await page.evaluate(()=>window.peCivilizationTest.snapshot()),start);
    console.log('Production civilization read-only preview',JSON.stringify(preview));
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

    // Independent identical browser instance; do not restore a native
    // reference snapshot to fake the analytic branch's starting runtime.
    const leap=await browser.newPage({viewport:{width:412,height:800},isMobile:true,hasTouch:true});
    leap.on('pageerror',e=>{errors.push(String(e));console.error('Leap page error:',e);});
    await leap.clock.setFixedTime(new Date('2025-12-11T12:00:00Z'));
    await leap.addInitScript(()=>{let seed=123456789;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};});
    await leap.goto('http://127.0.0.1:8765/Evolve/',{waitUntil:'domcontentloaded'});
    await leap.waitForFunction(()=>window.peCivilizationTest&&window.peTimeClock);
    await leap.evaluate(()=>window.peCivilizationTest.initialize());
    await leap.reload({waitUntil:'domcontentloaded'});
    await leap.waitForFunction(()=>window.peCivilizationTest&&window.peTimeClock);
    const leapStart=await leap.evaluate(()=>{Math.random=()=>.99;return window.peCivilizationTest.run(20);});
    assert.deepEqual(leapStart,start,'Independent fixture start equality');

    // A prepared plan must be discarded if any native tick intervenes.
    const stale=await leap.evaluate(()=>{
        const test=window.peCivilizationTest;
        const prepared=test.prepare(100);
        test.run(1,true);
        const before=test.snapshot(),result=test.commit(),after=test.snapshot();
        return {prepared,result,before,after,reused:test.commit()};
    });
    assert.ok(stale.prepared.ok,stale.prepared.reason);
    assert.deepEqual(stale.result,{ok:false,reason:'stale-projection'});
    assert.deepEqual(stale.before,stale.after);
    assert.deepEqual(stale.reused,{ok:false,reason:'no-prepared-projection'});

    // Starting at phase one also exercises a nonzero cadence alignment.
    const applied=await leap.evaluate(()=>{
        const test=window.peCivilizationTest,refs=[globalThis.peTimeClock];
        const prepared=test.prepare(99);
        if(!prepared.ok)return prepared;
        const committed=test.commit();
        if(committed.ok&&refs[0]!==globalThis.peTimeClock)throw Error('Clock identity changed');
        return committed;
    });
    assert.ok(applied.ok,applied.reason);
    assert.equal(applied.processed,99);
    const reference=await page.evaluate(()=>window.peCivilizationTest.snapshot());
    assert.deepEqual(applied.snapshot.state,reference.state,'In-place leap serialized parity');
    assert.deepEqual(applied.snapshot.runtime,reference.runtime,'In-place leap runtime parity');
    assert.equal(applied.snapshot.phase,reference.phase);
    assert.deepEqual(applied.snapshot.otherRuntime,reference.otherRuntime,'In-place leap remaining caches');
    console.log('Analytical in-place leap',JSON.stringify({ticks:applied.processed,writes:applied.writes,phase:applied.snapshot.phase}));

    // The strongest gate here: both actual running engines continue
    // normally, crossing multiple mid and long boundaries afterward.
    for(const n of [1,3,16,20]){
        const a=await page.evaluate(n=>window.peCivilizationTest.run(n,true),n);
        const b=await leap.evaluate(n=>window.peCivilizationTest.run(n,true),n);
        assert.deepEqual(b,a,'Native continuation after in-place analytical leap: '+n);
    }
    assert.deepEqual(errors,[]);
    console.log('Analytical in-place transaction, stale-plan rejection and 40 native continuation ticks passed');
    // Exercise a sampled event that occurs before the countdown expires.
    // The reference dispatch uses native effects with explicitly selected
    // checks; the leap dispatch must derive the same checks from schedules.
    const eventStart=await page.evaluate(()=>window.peCivilizationTest.snapshot());
    assert.equal(eventStart.phase,0);
    const schedules={major:{countdown:eventStart.state.event.t,check:1},
        minor:{countdown:eventStart.state.m_event.t,check:2}};
    const projectedEvent=await leap.evaluate(schedules=>{
        const test=window.peCivilizationTest;
        const prepared=test.prepare(100,schedules);
        if(!prepared.ok)return prepared;
        const committed=test.commit();
        return {...committed,boundaries:prepared.boundaries};
    },schedules);
    assert.ok(projectedEvent.ok,projectedEvent.reason);
    assert.equal(projectedEvent.processed,19,'Must stop immediately before the event tick');
    assert.ok(projectedEvent.boundaries.some(b=>b.events?.some(e=>e.domain==='major-event')));
    const preEvent=await page.evaluate(()=>window.peCivilizationTest.run(19,true));
    assert.deepEqual(projectedEvent.snapshot,preEvent,'Pre-event analytical state');
    const staleSchedule=structuredClone(projectedEvent.schedules);
    staleSchedule.major.countdown++;
    const rejected=await leap.evaluate(schedules=>{
        const test=window.peCivilizationTest,before=test.snapshot();
        return {result:test.scheduledEventTick(schedules),before,after:test.snapshot()};
    },staleSchedule);
    assert.equal(rejected.result.ok,false);
    assert.deepEqual(rejected.before,rejected.after);
    const eventNative=await page.evaluate(()=>window.peCivilizationTest.nativeEventTick({major:true,minor:false}));
    const eventLeap=await leap.evaluate(s=>window.peCivilizationTest.scheduledEventTick(s),projectedEvent.schedules);
    assert.ok(eventLeap.ok,eventLeap.reason);
    assert.deepEqual(eventLeap.decisions,{major:true,minor:false});
    assert.deepEqual(eventLeap.snapshot,eventNative,'Native event effects after analytical leap');
    assert.equal(Object.hasOwn(eventLeap.schedules,'major'),false);
    assert.deepEqual(eventLeap.schedules.minor,{countdown:schedules.minor.countdown-1,check:1});
    console.log('Analytical scheduled event boundary',JSON.stringify({ticks:projectedEvent.processed,
        major:eventLeap.snapshot.state.event,minor:eventLeap.snapshot.state.m_event,next:eventLeap.schedules}));
    assert.deepEqual(errors,[]);
    await leap.close();

    // Real reserve-clock integration in the isolated bundle. Start with
    // 100 ticks banked, warm up without debiting reserve, then checkpoint
    // after 99 projected ticks. Reload and consume the remaining tick.
    const clockPage=await browser.newPage({viewport:{width:412,height:800},isMobile:true,hasTouch:true});
    clockPage.on('pageerror',e=>{errors.push(String(e));console.error('Clock page error:',e);});
    await clockPage.clock.setFixedTime(new Date('2025-12-11T12:00:00Z'));
    await clockPage.addInitScript(()=>{let seed=123456789;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};});
    await clockPage.goto('http://127.0.0.1:8765/Evolve/',{waitUntil:'domcontentloaded'});
    await clockPage.waitForFunction(()=>window.peCivilizationTest&&window.peTimeClock);
    await clockPage.evaluate(()=>window.peCivilizationTest.initialize(25000));
    await clockPage.reload({waitUntil:'domcontentloaded'});
    await clockPage.waitForFunction(()=>window.peCivilizationTest&&window.peTimeClock);
    await clockPage.evaluate(()=>{
        Math.random=()=>.99;
        window.peCivilizationTest.run(20,false,true);
        window.peCivilizationTest.startClock(true);
    });
    await clockPage.waitForFunction(()=>window.peTimeClock.snapshot().paused&&window.peCivilizationTest.clockLeaps()>0);
    const interrupted=await clockPage.evaluate(()=>({clock:window.peTimeClock.snapshot(),saved:window.peCivilizationTest.saved(),
        snapshot:window.peCivilizationTest.snapshot()}));
    assert.equal(interrupted.clock.bank,250);
    assert.equal(interrupted.clock.session.processed,24750);
    assert.equal(interrupted.saved.settings.peTime.bank,250);
    assert.equal(interrupted.saved.settings.peTime.phase,19);
    assert.equal(interrupted.saved.settings.peTime.session.analyticalTicks,99);
    assert.equal(interrupted.saved.settings.peTime.session.nativeCalls,0);
    assert.deepEqual(interrupted.saved,interrupted.snapshot.state,'Checkpoint atomically contains game and debit');
    console.log('Clock checkpoint after analytical transaction',JSON.stringify({bank:interrupted.clock.bank,
        processed:interrupted.clock.session.processed,phase:interrupted.saved.settings.peTime.phase}));
    await clockPage.reload({waitUntil:'domcontentloaded'});
    await clockPage.waitForFunction(()=>window.peCivilizationTest&&window.peTimeClock);
    const restored=await clockPage.evaluate(()=>({clock:window.peTimeClock.snapshot(),snapshot:window.peCivilizationTest.snapshot()}));
    assert.equal(restored.clock.bank,250);
    assert.equal(restored.clock.session.processed,24750);
    assert.equal(restored.snapshot.phase,19);
    await clockPage.evaluate(()=>{Math.random=()=>.99;window.peCivilizationTest.startClock();});
    await clockPage.waitForFunction(()=>window.peTimeClock.snapshot().report?.processed===25000&&window.peTimeClock.snapshot().paused);
    const done=await clockPage.evaluate(()=>({clock:window.peTimeClock.snapshot(),saved:window.peCivilizationTest.saved(),
        snapshot:window.peCivilizationTest.snapshot()}));
    assert.equal(done.clock.bank,0);
    assert.equal(done.clock.session,null);
    assert.equal(done.clock.report.credited,25000);
    assert.equal(done.clock.report.processed,25000);
    assert.equal(done.clock.report.analyticalTicks,99);
    assert.equal(done.clock.report.nativeCalls,1);
    assert.equal(done.saved.settings.peTime.phase,0);
    assert.deepEqual(done.saved.resource,plan.projectedState.resource,'Final resources match native-validated projection');
    assert.deepEqual(done.saved.city.calendar,plan.projectedState.city.calendar);
    assert.deepEqual(done.saved.civic,plan.projectedState.civic);
    console.log('Clock reload and final native tick',JSON.stringify({bank:done.clock.bank,report:done.clock.report}));
    await clockPage.reload({waitUntil:'domcontentloaded'});
    await clockPage.waitForFunction(()=>window.peCivilizationTest&&window.peTimeClock);
    const final=await clockPage.evaluate(()=>window.peTimeClock.snapshot());
    assert.equal(final.bank,0);assert.equal(final.session,null);assert.equal(final.report.processed,25000);
    assert.deepEqual(errors,[]);
    await clockPage.close();
}finally{await browser.close();}
