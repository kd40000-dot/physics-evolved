import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const asModule=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const solver=asModule(readFileSync(new URL('../engine/pe-resource-solver.js',import.meta.url),'utf8'));
const source=readFileSync(new URL('../engine/pe-offline.js',import.meta.url),'utf8').replace('./pe-resource-solver.js',solver);
const {projectEvolutionCaps,projectEvolutionProduction}=await import(asModule(source));
const upstream=new URL('../upstream/',import.meta.url);
const native=execFileSync('git',['show','HEAD:src/main.js'],{cwd:upstream,encoding:'utf8',maxBuffer:4*1024*1024});
const a=native.indexOf('        // Early Evolution Game');
const b=native.indexOf('    }\n    else {\n        // Rest of game',a);
assert.ok(a>=0&&b>a);
const step=new Function('global','global_multiplier','modRes','drawEvolution','const time_multiplier=0.25;\n'+native.slice(a,b));
const nativeFunctions=execFileSync('git',['show','HEAD:src/functions.js'],{cwd:upstream,encoding:'utf8',maxBuffer:4*1024*1024});
const start=nativeFunctions.indexOf('export function resetResBuffer(){');
const end=nativeFunctions.indexOf('export function genCivName(',start);
assert.ok(start>=0&&end>start);
const helpers=new Function('global','tmp_vars',nativeFunctions.slice(start,end).replaceAll('export function','function')+'\nreturn {resetResBuffer,modRes};');
function reference(input,ticks,m){
    const g=structuredClone(input);
    const tmp={resource:{RNA:{},DNA:{}}};
    const h=helpers(g,tmp);
    for(let i=0;i<ticks;i++){
        const prior={RNA:g.resource.RNA.amount,DNA:g.resource.DNA.amount};
        const before=Object.keys(g.evolution);
        const oldTech=g.tech.evo;
        let unlocked=false;
        h.resetResBuffer();
        step(g,m,h.modRes,()=>{unlocked=true;});
        if(unlocked){
            const event=Object.keys(g.evolution).find(k=>!before.includes(k))||
                (g.tech.evo!==oldTech?'evo':null);
            assert.ok(event);
            return {processed:i,event,amounts:prior};
        }
        for(const v of Object.values(g.resource))v.amount=Math.min(v.amount,v.max);
    }
    return {processed:ticks,event:null,amounts:{RNA:g.resource.RNA.amount,DNA:g.resource.DNA.amount}};
}
function state(evolution,tech=5,options={}){
    const g={race:{species:'protoplasm',universe:'standard',...options.race},evolution,tech:{evo:tech},
        stats:{feat:options.feat||{},achieve:options.achieve||{}},sim:options.sim||false,
        resource:{RNA:{delta:0,display:true},DNA:{delta:0,display:options.dnaDisplay??true}}};
    const caps=projectEvolutionCaps(g);
    for(const id of ['RNA','DNA'])Object.assign(g.resource[id],{max:caps[id],amount:options[id]??0});
    return g;
}
function compare(g,n,m){
    const saved=JSON.stringify(g);
    const actual=projectEvolutionProduction(g,n,{multiplier:m,frozenInputs:true,maxRegimes:10000});
    const expected=reference(g,n,m);
    assert.equal(actual.ok,true);
    assert.deepEqual({processed:actual.processed,event:actual.event,amounts:actual.amounts},expected);
    assert.equal(JSON.stringify(g),saved);
    return actual;
}
const complete={dna:1,membrane:{count:2},organelles:{count:5},nucleus:{count:4},eukaryotic_cell:{count:2},mitochondria:{count:1}};
const full=compare(state(complete,5,{RNA:10,DNA:0}),115200,1);
assert.equal(full.processed,115200);assert.ok(full.regimes<100);
compare(state(complete,5,{RNA:1,DNA:0}),1000,0.5);
compare(state(complete,5,{RNA:20,DNA:0}),1000,16);
compare(state({},0,{sim:true,RNA:1,DNA:0,dnaDisplay:false}),100,1);
compare(state({dna:1},0,{sim:true,RNA:8,DNA:0}),100,1);
compare(state({dna:1,membrane:{count:0}},0,{sim:true,DNA:3}),100,1);
compare(state({dna:1,membrane:{count:0},organelles:{count:2}},0),100,1);
const {mitochondria:omitted,...withoutMitochondria}=complete;
compare(state(withoutMitochondria,0,{RNA:4}),100,1);
compare(state(complete,0),100,1);
compare(state(complete,5,{feat:{novice:3},achieve:{apocalypse:{l:2},mass_extinction:{l:3}}}),1000,1.25);
compare(state(complete,5,{sim:true,race:{seeded:true,chose:false}}),100,1);
compare(state(complete,5,{sim:true,race:{universe:'bigbang'}}),100,1);
// Randomized legal arithmetic and sparse building combinations, including
// intentionally pending unlocks. LCG high bits avoid low-bit correlations.
let seed=123456;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
for(let i=0;i<6000;i++){
    const e={};for(const k of ['membrane','nucleus','organelles','eukaryotic_cell','mitochondria'])if(rnd(3)!==0)e[k]={count:rnd(12)};
    if(rnd(3))e.dna=1;
    const g=state(e,rnd(7),{sim:!!rnd(2),dnaDisplay:!!rnd(2),race:{rapid_mutation:!!rnd(2)}});
    for(const id of ['RNA','DNA'])g.resource[id].amount=rnd(g.resource[id].max*4+1)/4;
    compare(g,rnd(400)+1,[0,.25,.5,1,1.25,2,4,16][rnd(8)]);
}
const g=state(complete);
assert.equal(projectEvolutionProduction(g,10,{multiplier:1}).ok,false);
assert.equal(projectEvolutionProduction(g,10,{multiplier:1.123456789,frozenInputs:true}).reason,'non-exact-production-grid');
g.resource.RNA.max++;
assert.equal(projectEvolutionProduction(g,10,{multiplier:1,frozenInputs:true}).reason,'capacity-refresh-required');
console.log('Pinned native evolution block and modRes reference: 6000 random cases, 8h projection, unlock and fallback fixtures passed; 8h regimes:',full.regimes);

const {createAnalyticalEvolutionAdapter,ordinaryEvolutionEligibility}=await import(asModule(source));
function liveFixture(){
    const g=state(complete,5,{RNA:10,DNA:0});
    Object.assign(g,{settings:{expose:true,peExperimentalOffline:true},genes:{},prestige:{Plasmid:{count:0},AntiPlasmid:{count:0},Supercoiled:{count:0}},
        city:{ptrait:[]},civic:{govern:{type:'anarchy'},foreign:{gov0:{},gov1:{},gov2:{}}},event:{t:999}});
    g.resource.protoplasm={amount:0,max:0,delta:0,rate:0};
    g.resource.RNA.rate=g.resource.DNA.rate=1;
    return g;
}
function harness(g,initialPhase,u,longSkip=true){
    let phase=initialPhase,draws=0,nativeCalls=0,skippedLongs=0,triggered=0;
    const nativeBoundary=(decision,quiet)=>{
        nativeCalls++;
        const tmp={resource:{RNA:{},DNA:{}}},h=helpers(g,tmp);
        h.resetResBuffer();
        step(g,1,h.modRes,()=>{});
        for(const v of Object.values(g.resource)){v.amount=Math.min(v.amount,v.max);v.delta=0;}
        phase=(phase+1)%20;
        if(phase===0){
            if(decision===true){triggered++;g.event.t=999;}
            else if(decision===false)g.event.t--;
            else throw Error('Unscheduled native event in certified harness');
        }
        return {fastCalls:1};
    };
    const advance=createAnalyticalEvolutionAdapter({getGlobal:()=>g,getPhase:()=>phase,setPhase:p=>{phase=p;},getRatios:()=>({mid:4,long:20}),run:()=>{throw Error('Use boundary');},
        longSkipReady:()=>longSkip,skipLongBookkeeping:n=>{skippedLongs+=n;},random:()=>{draws++;return u;},runBoundary:nativeBoundary});
    return {advance,read:()=>({phase,draws,nativeCalls,skippedLongs,triggered})};
}
// A schedule ending on the immediately following native tick must not
// fall back and reroll (even with exactly one tick of available credit).
{
    const g=liveFixture();g.event.t=1;
    const h=harness(g,19,0.5);
    const result=h.advance(1);
    assert.equal(result.ticks,1);assert.equal(result.mode,'native');assert.equal(h.read().triggered,1);
    assert.equal(g.event.t,999);assert.equal(g.settings.peEvolutionMajor,undefined);
}
// An interrupted analytical interval persists its sampled event. Exact
// countdown values and dispatcher phase match after a second leap.
{
    const g=liveFixture();g.event.t=10;
    const h=harness(g,0,0.75); // event 8, tick 160
    const a=h.advance(61);
    assert.equal(a.ticks,61);assert.equal(a.analyticalTicks,60);
    assert.deepEqual(g.settings.peEvolutionMajor,{countdown:7,eventCheck:5});
    assert.equal(h.read().draws,1);
    const b=h.advance(200);
    assert.equal(b.ticks,99);assert.equal(h.read().triggered,1);
    assert.equal(h.read().draws,1);assert.equal(h.read().phase,0);
    assert.equal(h.read().skippedLongs,7);
    const expected=reference(liveFixture(),160,1);
    assert.deepEqual({RNA:g.resource.RNA.amount,DNA:g.resource.DNA.amount},expected.amounts);
}
// The real eight-hour bank can be handled without a per-day dispatcher.
{
    const g=liveFixture();const h=harness(g,0,0.99);
    assert.equal(ordinaryEvolutionEligibility(g),null);
    let remaining=115200,calls=0;
    while(remaining){const p=h.advance(remaining);assert.ok(p.ticks>0);remaining-=p.ticks;calls++;}
    assert.ok(calls<20);assert.equal(h.read().phase,0);
    assert.deepEqual({RNA:g.resource.RNA.amount,DNA:g.resource.DNA.amount},reference(liveFixture(),115200,1).amounts);
    console.log('Eight-hour live adapter mock boundary calls:',calls,'skipped long checks:',h.read().skippedLongs);
}
// Reject before mutation if ordinary multiplier cannot be proven.
{
    const g=liveFixture();g.prestige.Plasmid.count=1;
    const h=harness(g,0,0.5);const snapshot=JSON.stringify(g);
    assert.equal(h.advance(1000).reason,'prestige-multiplier');assert.equal(JSON.stringify(g),snapshot);assert.equal(h.read().nativeCalls,0);
}
console.log('Analytical evolution adapter: persisted schedule, forced event, phase, exact elapsed debit and fail-closed eligibility passed');
