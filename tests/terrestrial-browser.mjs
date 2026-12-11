import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true});
try{
    const page=await browser.newPage({viewport:{width:412,height:800},isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    // Keep external astrology/holidays and native random checks reproducible.
    await page.clock.setFixedTime(new Date('2025-12-11T12:00:00Z'));
    await page.addInitScript(()=>{Math.random=()=>.99;});
    await page.goto('http://127.0.0.1:8765/Evolve/');
    await page.waitForFunction(()=>window.peCivilizationTest&&window.peTimeClock);
    await page.evaluate(()=>window.peCivilizationTest.initialize());
    await page.reload();
    await page.waitForFunction(()=>window.peCivilizationTest&&window.peTimeClock);
    const start=await page.evaluate(()=>window.peCivilizationTest.run(20));
    assert.equal(start.state.race.species,'sporgar');
    assert.equal(start.firstRun,false);
    assert.equal(start.phase,0);
    const plan=await page.evaluate(()=>window.peCivilizationTest.project(100));
    assert.ok(plan.ok,JSON.stringify({reason:plan.reason,boundaries:plan.boundaries,race:start.state.race,
        tech:start.state.tech,city:Object.keys(start.state.city),garrison:start.state.civic.garrison}));
    assert.ok(plan.processed>=20,'Synthetic fixture must cross at least one full long loop');
    assert.equal(plan.liveEligible,false);
    const actual=await page.evaluate(ticks=>window.peCivilizationTest.run(ticks),plan.processed);
    assert.equal(actual.phase,plan.phase);
    const projected=plan.projectedState;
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
    console.log('Native civilization replay',JSON.stringify({ticks:plan.processed,days:plan.projectedDays,
        mismatchCount:differences.length,differences:differences.slice(0,100)}));
    assert.deepEqual(modeled(projected),modeled(actual.state));
    assert.deepEqual(errors,[]);
    console.log('Synthetic Sporgar projected domains matched native full-dispatch replay');
}finally{await browser.close();}
