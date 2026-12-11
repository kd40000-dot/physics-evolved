import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const asModule=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const solver=asModule(readFileSync(new URL('../engine/pe-resource-solver.js',import.meta.url),'utf8'));
const source=readFileSync(new URL('../engine/pe-offline.js',import.meta.url),'utf8').replace('./pe-resource-solver.js',solver);
const {planResourceInterval,predictOfflineRna,createOfflineProgression,OFFLINE_POLICY}=await import(asModule(source));
const resources={Wood:{amount:10,max:100},Iron:{amount:10,max:100},Genes:{amount:2,max:-2}};
const ops=[{id:'Wood',delta:5},{id:'Iron',delta:-2},{id:'Genes',delta:1}];
const before=structuredClone(resources);
let p=planResourceInterval(resources,ops,100,3);
assert.equal(p.processed,3);assert.equal(p.boundary,'event-boundary');
assert.deepEqual(p.amounts,{Wood:25,Iron:4,Genes:5});
assert.deepEqual(resources,before);
p=planResourceInterval(resources,ops,100);
assert.equal(p.processed,5);assert.equal(p.boundary,'resource-boundary');
assert.deepEqual(p.amounts,{Wood:35,Iron:0,Genes:7});
assert.equal(planResourceInterval(resources,ops,0).ok,false);
assert.equal(planResourceInterval(resources,[{id:'unknown',delta:1}],10).ok,false);
assert.equal(planResourceInterval({Bad:{amount:1,max:NaN}},[],10).ok,false);
assert.equal(predictOfflineRna({amount:95,max:100},3,100000),100);
assert.equal(predictOfflineRna({amount:5,max:100},-3,4),null);
assert.equal(OFFLINE_POLICY.population,'isolated-citizen-growth-and-detached-event-planner');
let calls=[];
const run=(...args)=>{calls.push(args);return {fastCalls:1};};
const native=createOfflineProgression({run});
assert.deepEqual(native.advance(10),{ticks:1,mode:'native',quiet:true,nativeCalls:1,analyticalTicks:0,profile:{fastCalls:1}});
assert.deepEqual(calls.pop(),[1,true,false,true]);
const evolution=createOfflineProgression({run,planEvolution:n=>Math.min(4,n)});
assert.equal(evolution.advance(9).ticks,4);
assert.deepEqual(calls.pop(),[4,true,true,true]);
assert.equal(evolution.advance(4).quiet,false);
assert.deepEqual(calls.pop(),[4,false,true,true]);
const bad=createOfflineProgression({run,planEvolution:()=>999});
assert.equal(bad.advance(4).mode,'native');
assert.throws(()=>native.advance(0),RangeError);
let attempted=0;
const broken=createOfflineProgression({run:()=>{attempted++;throw Error('partial mutation');}});
assert.throws(()=>broken.advance(5),/partial mutation/);assert.equal(attempted,1);
console.log('Dedicated offline resource interval, event/depletion bounds, RNA adapter, native fallback and execution accounting passed');

const declined=createOfflineProgression({run,advanceCivilization:()=>({reason:'food-depleted'})});
const rejection=declined.advance(10);assert.equal(rejection.ticks,1);assert.equal(rejection.reason,'food-depleted');assert.deepEqual(calls.pop(),[1,true,false,true]);

 // Analytical windows use actual ordered resource operations, and are not
 // capped by the old mid/long loop cadence when coverage is certified.
const {planAnalyticalWindow,ANALYTICAL_DOMAINS}=await import(asModule(source));
const full=()=>Object.fromEntries(ANALYTICAL_DOMAINS.map(id=>[id,n=>({ok:true,safeTicks:n})]));
const stocks={Wood:{amount:1,max:100},Genes:{amount:2,max:-2}};
const production=[{id:'Wood',delta:1},{id:'Genes',delta:2}];
const input={available:115200,resources:stocks,operations:production,certificates:full()};
let window=planAnalyticalWindow(input);
assert.equal(window.processed,115200);
assert.deepEqual(window.amounts,{Wood:100,Genes:230402});
assert.ok(window.resourceWork.analyticalResourceTicks>200000);
assert.deepEqual(stocks,{Wood:{amount:1,max:100},Genes:{amount:2,max:-2}});
const bounds=full();
bounds.queues=n=>{assert.equal(n,115200);return {ok:true,safeTicks:41,reason:'construction'};};
bounds.population=n=>{assert.equal(n,115200);return {ok:true,safeTicks:41,reason:'birth'};};
bounds.calendar=()=>({ok:true,safeTicks:60,reason:'weather'});
window=planAnalyticalWindow({...input,certificates:bounds});
assert.equal(window.processed,41);
assert.deepEqual(window.amounts,{Wood:42,Genes:84});
assert.deepEqual(window.boundaries.map(x=>x.domain),['population','queues']);
window=planAnalyticalWindow({...input,resources:{Iron:{amount:9,max:100}},operations:[{id:'Iron',delta:-2}],certificates:bounds});
assert.equal(window.processed,4);
assert.equal(window.amounts.Iron,1);
assert.deepEqual(window.boundaries.map(x=>x.domain),['resources']);
const missing=full();delete missing.military;
assert.equal(planAnalyticalWindow({...input,certificates:missing}).reason,'missing-coverage:military');
const zero=full();zero.randomEvents=()=>({ok:true,safeTicks:0,reason:'random-event'});
window=planAnalyticalWindow({...input,certificates:zero});
assert.equal(window.processed,0);assert.equal(window.reason,'native-boundary');
assert.equal(window.boundaries[0].domain,'randomEvents');
const invalid=full();invalid.industry=()=>({ok:true,safeTicks:115201});
assert.equal(planAnalyticalWindow({...input,certificates:invalid}).reason,'uncertified:industry');
invalid.industry=()=>{throw Error('bad model');};
assert.equal(planAnalyticalWindow({...input,certificates:invalid}).reason,'certificate-error:industry');
invalid.industry=()=>({ok:true,safeTicks:1});
assert.equal(planAnalyticalWindow({...input,certificates:invalid}).reason,'uncertified:industry');
console.log('Alpha 16.2 detached common horizon, eight-hour projection, ties, depletion and explicit coverage passed');

const {projectLoopCadence,sampleCountdownEvent,planCountdownEvent,projectEvolutionCaps}=await import(asModule(source));
// Compare phase arithmetic to the pinned dispatcher's increment/reset order.
for(let phase=0;phase<20;phase++)for(let n=0;n<200;n++){
    let p=phase,m=0,l=0;
    for(let i=0;i<n;i++){p++;if(p%4===0)m++;if(p%20===0){l++;p=0;}}
    const q=projectLoopCadence(phase,n);
    assert.deepEqual([q.phase,q.fastCalls,q.midCalls,q.longCalls],[p,n,m,l]);
}
assert.deepEqual(projectLoopCadence(0,115200),{phase:0,fastCalls:115200,midCalls:28800,longCalls:5760,nextMid:4,nextLong:20});
assert.equal(projectLoopCadence(20,1),null);
assert.equal(projectLoopCadence(1,Number.MAX_SAFE_INTEGER),null);
assert.equal(projectLoopCadence(0,20,3,20),null);
// Exact probability mass under the original shrinking native countdown.
for(let t=1;t<=100;t++)for(let k=1;k<=t;k++){
    assert.equal(sampleCountdownEvent(t,(k-.5)/t),k);
    let survival=1;
    for(let i=0;i<k-1;i++)survival*=1-1/(t-i);
    assert.ok(Math.abs(survival/(t-k+1)-1/t)<1e-12);
}
assert.equal(sampleCountdownEvent(0,0.5),1);
assert.equal(sampleCountdownEvent(5,1),null);
for(let phase=0;phase<20;phase++)for(let t=1;t<=20;t++)for(let k=1;k<=t;k++){
    const a=planCountdownEvent({countdown:t,eventCheck:k,phase,ticks:9});
    const b=planCountdownEvent({...a,phase:(phase+a.safeTicks)%20,ticks:1000});
    const all=planCountdownEvent({countdown:t,eventCheck:k,phase,ticks:1009});
    assert.equal(a.safeTicks+b.safeTicks,all.safeTicks);
    assert.equal(b.countdown,all.countdown);
    assert.equal(b.eventCheck,all.eventCheck);
}
assert.equal(planCountdownEvent({countdown:0,eventCheck:1,phase:19,ticks:10}).safeTicks,0);
assert.equal(planCountdownEvent({countdown:2,eventCheck:3,phase:0,ticks:100}).ok,false);
const evo={race:{species:'protoplasm'},stats:{achieve:{mass_extinction:{l:3}}},evolution:{membrane:{count:2},eukaryotic_cell:{count:3},mitochondria:{count:4}}};
assert.deepEqual(projectEvolutionCaps(evo),{RNA:250,DNA:350});
assert.deepEqual(projectEvolutionCaps({...evo,evolution:{},stats:{achieve:{}}}),{RNA:100,DNA:100});
assert.equal(projectEvolutionCaps({...evo,race:{species:'human'}}),null);
console.log('Source-derived cadence, exact countdown distribution, resumable event horizon and evolution caps passed');
