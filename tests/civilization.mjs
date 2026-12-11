import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const load=p=>readFileSync(new URL('../engine/'+p,import.meta.url),'utf8');
const solver=mod(load('pe-resource-solver.js'));
const industry=mod(load('pe-industry.js').replace('./pe-resource-solver.js',solver));
const {recordOfflineOperation,createCivilizationAdapter,planSampledCivilization,civilizationEligibility,recordOfflineFoundry,recordOfflineFuel}=await import(mod(load('pe-civilization.js').replace('./pe-resource-solver.js',solver).replace('./pe-industry.js',industry)));
function fixture(){return {settings:{expose:true,peExperimentalOffline:true,showResearch:true,peTime:{}},race:{species:'human'},resource:{human:{amount:10,max:10},Food:{amount:50,max:100,delta:0,diff:4},Wood:{amount:10,max:100,delta:0,diff:8}},city:{},civic:{homeless:0},power:[]};}
let g=fixture(),phase=0,nativeCalls=0,mode='normal',callbacks=false,active=false,industrial={power:1};
function run(t,quiet,linear,offline){
    assert.deepEqual([t,quiet,linear,offline],[1,true,false,true]);nativeCalls++;phase++;
    for(const [id,delta] of [['Food',1],['Wood',2]]){recordOfflineOperation(id,delta,false);g.resource[id].amount=Math.min(g.resource[id].max,g.resource[id].amount+delta);}
    if(mode==='random')Math.random();
    if(mode==='partial-foundry')recordOfflineFoundry([{r:'Wood',a:140}],1,1,2,1);
    if(mode==='partial-fuel')recordOfflineFuel('Wood',0,1,.25,2);
    if(mode==='industrial-change')industrial.power=2;
    if(mode==='state')g.city.timer=1;
    if(mode==='untracked')recordOfflineOperation('Wood',0,true);
    if(mode==='hidden')g.resource.Wood.amount++;
    if(mode==='throw')throw Error('native failed');
    return {fastCalls:1};
}
const advance=createCivilizationAdapter({getGlobal:()=>g,getPhase:()=>phase,setPhase:p=>{phase=p;},getRatios:()=>({mid:4,long:20}),run,hasCallbacks:()=>callbacks,diagnosticsActive:()=>active,getIndustrialState:()=>industrial});
assert.equal(civilizationEligibility(g),null);
const result=advance(20);assert.equal(result.mode,'civilization');assert.equal(result.ticks,3);assert.equal(result.nativeCalls,1);assert.equal(result.analyticalTicks,2);assert.equal(phase,3);assert.equal(nativeCalls,1);assert.equal(g.resource.Food.amount,53);assert.equal(g.resource.Wood.amount,16);
assert.equal(advance(20).reason,'periodic-boundary'); // boundary tick stays native
phase=0;assert.equal(advance(2).reason,'final-ticks'); // last visible tick stays native
for(const x of ['random','state','untracked','hidden','partial-foundry','partial-fuel','industrial-change']){
    g=fixture();phase=0;mode=x;let n=nativeCalls;
    const p=advance(20);assert.equal(p.mode,'native');assert.equal(p.ticks,1);assert.equal(phase,1);assert.equal(nativeCalls,n+1);
}
g=fixture();phase=0;mode='normal';callbacks=true;assert.equal(advance(20).reason,'pending-callbacks');callbacks=false;active=true;assert.equal(advance(20).reason,'diagnostics-active');active=false;
g.settings.expose=false;assert.equal(advance(20).reason,'experimental-disabled');g=fixture();g.resource.human.amount=9;assert.equal(advance(20).reason,'population-change');
g=fixture();phase=0;g.city.foundry={Wood:1};assert.equal(advance(20).mode,'civilization');
g=fixture();phase=0;g.power=['city:x'];assert.equal(advance(20).mode,'civilization');
g=fixture();phase=0;g.power=['city:x'];g.settings.lowPowerBalance=true;assert.equal(advance(20).reason,'dynamic-power-balance');
g=fixture();phase=0;g.resource.Food.amount=0;assert.equal(advance(20).reason,'food-depleted');
g=fixture();const before={human:{amount:10,max:10},Food:{amount:50,max:100},Wood:{amount:10,max:100}};
const after={human:{amount:10,max:10},Food:{amount:49,max:100},Wood:{amount:12,max:100}};
const declining=planSampledCivilization(before,after,[{id:'Food',delta:-1},{id:'Wood',delta:2}],2,'human');
assert.equal(declining.ok,true);assert.equal(declining.amounts.Food,47);
const near={...before,Food:{amount:6,max:100}},nearAfter={...after,Food:{amount:5,max:100}};
const partial=planSampledCivilization(near,nearAfter,[{id:'Food',delta:-1},{id:'Wood',delta:2}],2,'human');
assert.equal(partial.processed,1);assert.equal(partial.amounts.Food,4);
assert.equal(planSampledCivilization(before,after,[{id:'Food',delta:-1},{id:'Wood',delta:2}],2,'human',[{id:'Food',minimum:100}]).ok,false);
g=fixture();phase=0;mode='throw';const oldRandom=Math.random;assert.throws(()=>advance(20),/native failed/);assert.equal(Math.random,oldRandom);
console.log('Civilization: live adapter batch accounting, native boundary, state/operation/random fallback, eligibility and exception safety passed');

g=fixture();phase=0;g.race.detritivore=1;g.race.parasite=1;g.race.spongy=1;
assert.equal(civilizationEligibility(g),'special-race:detritivore');
assert.equal(advance(20).reason,'special-race:detritivore');
g.race.gnawer=1;assert.equal(civilizationEligibility(g),'special-race:detritivore,gnawer');
console.log('Trait-specific fallback diagnostics retain existing safety guard');

g=fixture();g.power=['city:apartment','spc_moon:moon_base','prtl_ruins:arcology','eden_asphodel:rectory'];g.space={};g.portal={};g.eden={};
assert.equal(civilizationEligibility(g),null);
g.space.moon_base={count:1,on:0};assert.equal(civilizationEligibility(g),'advanced-structures');
delete g.space.moon_base;g.power.push('malformed');assert.equal(civilizationEligibility(g),'invalid-power-priority');
console.log('Inactive catalog power entries no longer reject ordinary terrestrial saves');
