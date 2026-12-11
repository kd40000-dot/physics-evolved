import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../engine/pe-clock.js',import.meta.url),'utf8');
const {CAP,developerMultiplier,newOffline,credit,consume,snapshotResources,finishReport,installTimeClock,planLinearEvolutionBatch}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
assert.equal(CAP,28800000);
assert.deepEqual([0,1,25.4,100,101,NaN].map(developerMultiplier),[1,1,25,100,100,1]);
const evo={race:{species:'protoplasm'},stats:{feat:{}},city:{},portal:{},civic:{},
    evolution:{dna:1,membrane:{count:1},organelles:{count:1}},
    tech:{},resource:{RNA:{amount:50,max:105,rate:1,delta:0},DNA:{amount:4,max:100,delta:0}}};
assert.equal(planLinearEvolutionBatch(evo,0,4,20,20),4);
assert.equal(planLinearEvolutionBatch(evo,3,4,20,20),1);
assert.equal(planLinearEvolutionBatch(evo,18,4,20,20),2);
assert.equal(planLinearEvolutionBatch(evo,0,4,20,2),2);
assert.equal(planLinearEvolutionBatch(evo,0,4,20,20,true),1);
for(const mutate of [
    g=>g.race.species='human',g=>g.evolution.nucleus={count:1},
    g=>delete g.evolution.membrane,g=>g.evolution.organelles.count=2,
    g=>g.resource.RNA.delta=3,g=>g.resource.RNA.amount=200,
    g=>g.stats.feat.novice=1,g=>g.city.firestorm=1,g=>g.civic.garrison={workers:0}
]){
    const copy=structuredClone(evo);mutate(copy);
    assert.equal(planLinearEvolutionBatch(copy,0,4,20,20),1);
}
for(const minutes of [0,5,30,120,210,480,1000]){
    const s=newOffline(null,0,5000);
    assert.equal(credit(s,minutes*60000),Math.min(CAP,minutes*60000));
    assert.equal(s.bank,Math.min(CAP,minutes*60000));
}
assert.equal(newOffline(null,11520,5000).bank,CAP);
const migrated=newOffline({version:1,bank:123456,speed:15,suspended:true},99,5000);
assert.equal(migrated.bank,123456);assert.equal(migrated.version,2);assert.equal('speed' in migrated,false);
assert.equal(credit(migrated,-5000),0);
const global={resource:{Food:{name:'Food',amount:3,display:true},Wood:{name:'Wood',amount:10,display:true}}};
migrated.session={before:snapshotResources(global),processed:0,credited:migrated.bank,away:0};
let ticks=0;while(consume(migrated,250))ticks++;
assert.equal(ticks,493);assert.equal(migrated.bank,206);assert.equal(migrated.session.processed,123250);
global.resource.Food.amount=7;global.resource.Wood.amount=6;
const report=finishReport(migrated,snapshotResources(global),123);
assert.deepEqual(report.changes.map(x=>[x.id,x.delta]),[['Food',4],['Wood',-4]]);
assert.equal(report.processed,123250);assert.equal(migrated.session,null);
assert.deepEqual(newOffline(JSON.parse(JSON.stringify(migrated)),0,5000),migrated);
const realNow=Date.now,realSet=globalThis.setTimeout,realClear=globalThis.clearTimeout,realPerf=globalThis.performance;
let mono=0;Object.defineProperty(globalThis,'performance',{configurable:true,writable:true,value:{now:()=>mono}});
let now=1000000,sequence=0,callbacks=new Map(),phase=0,count=0,saved=null;
Date.now=()=>now;
globalThis.setTimeout=fn=>{const id=++sequence;callbacks.set(id,fn);return id;};
globalThis.clearTimeout=id=>callbacks.delete(id);
globalThis.document=Object.assign(new EventTarget(),{hidden:false,documentElement:{toggleAttribute(){}}});
globalThis.window=new EventTarget();
globalThis.LZString={compressToUTF16:s=>s};
const g={settings:{pause:false,at:0,peTime:{version:1,bank:750,suspended:true}},stats:{current:now-1250},race:{},resource:{Food:{name:'Food',amount:0,display:true}}};
const worker={s:false,longRatio:20};let runCalls=0,quietCalls=0,forceRejection=false;
const run=(ticks,quiet,linear,offline=false)=>{runCalls++;if(quiet)quietCalls++;assert.equal(linear,ticks>1);count+=ticks;phase=(phase+ticks)%20;g.resource.Food.amount+=ticks;return offline?{fastCalls:1,midCalls:1,longCalls:0,fastMs:2,midMs:1,longMs:0,callbackMs:0.5}:null;};
const clock=installTimeClock(run,{getGlobal:()=>g,save:{setItem:(k,v)=>{saved=JSON.parse(v);}},webWorker:worker,atrack:{t:0},loopTimers:()=>({baseLongTimer:5000,webWorkerMainTimer:250}),getPhase:()=>phase,setPhase:p=>{phase=p;},offline:{advance(available){const ticks=forceRejection?1:Math.min(available,4-phase%4),quiet=ticks<available;return {ticks,quiet,mode:ticks>1?'evolution':'native',nativeCalls:1,analyticalTicks:ticks-1,profile:run(ticks,quiet,ticks>1,true),...(forceRejection?{reason:'food-depleted'}:{})};}}});
const step=()=>{const [id,fn]=callbacks.entries().next().value;callbacks.delete(id);fn();};
assert.equal(clock.snapshot().bank,2000);assert.equal(clock.snapshot().catchingUp,true);
while(clock.snapshot().catchingUp)step();
assert.equal(count,8);assert.equal(clock.snapshot().speed,1);assert.equal(clock.snapshot().report.processed,2000);assert.equal(clock.snapshot().bank,0);
assert.equal(saved.settings.peTime.phase,8);
assert.equal(runCalls,2);assert.equal(quietCalls,1);
assert.equal(clock.snapshot().report.nativeCalls,2);assert.equal(clock.snapshot().report.analyticalTicks,6);
assert.deepEqual(clock.snapshot().report.offlineModes,{native:0,evolution:8,civilization:0});
assert.equal(clock.snapshot().report.quietCalls,1);
assert.equal(clock.snapshot().report.profile.fastCalls,2);
assert.equal(clock.snapshot().report.profile.fastMs,4);
assert.equal(clock.snapshot().report.profile.callbackMs,1);
assert.ok(clock.snapshot().report.processingMs>=0);
clock.foreground(false);clock.foreground(false);now+=2000;assert.equal(callbacks.size,0);
clock.foreground(true);clock.foreground(true);assert.equal(clock.snapshot().bank,2000);
clock.foreground(false);now+=500;clock.foreground(true);assert.equal(clock.snapshot().bank,2500);
while(clock.snapshot().catchingUp)step();
assert.equal(count,18);assert.equal(clock.snapshot().report.processed,2500);
g.settings.pause=true;clock.setRunning(false);clock.foreground(false);now+=10000;clock.foreground(true);
assert.equal(clock.snapshot().bank,0);assert.equal(callbacks.size,0);
assert.equal(clock.setDeveloperSpeed(100),1);
g.settings.expose=true;assert.equal(clock.setDeveloperSpeed(100),100);assert.equal(clock.snapshot().speed,100);
g.settings.expose=false;assert.equal(clock.snapshot().speed,1);
g.settings.expose=true;assert.equal(clock.snapshot().speed,1);
g.settings.pause=false;clock.setRunning(true);
clock.setDeveloperSpeed(100);const before=count;mono+=250;step();assert.equal(count-before,100);
clock.foreground(false);now+=1000;clock.foreground(true);assert.equal(clock.snapshot().bank,1000);
const beforeOffline=count;while(clock.snapshot().catchingUp)step();assert.equal(count-beforeOffline,4);
clock.setDeveloperSpeed(1);mono+=250;const beforeNormal=count;step();assert.equal(count-beforeNormal,1);
forceRejection=true;
clock.foreground(false);now+=1000;clock.foreground(true);
const beforeRejected=count;while(clock.snapshot().catchingUp)step();
assert.equal(count-beforeRejected,4);
const rejected=clock.snapshot().report;
assert.equal(rejected.processed,1000);
assert.deepEqual(rejected.offlineModes,{native:4,evolution:0,civilization:0});
assert.deepEqual(rejected.offlineRejections,{'food-depleted':4});
assert.deepEqual(saved.settings.peTime.report.offlineRejections,{'food-depleted':4});
clock.shutdown();Object.defineProperty(globalThis,'performance',{configurable:true,writable:true,value:realPerf});Date.now=realNow;globalThis.setTimeout=realSet;globalThis.clearTimeout=realClear;
console.log('Offline cap, migration, guarded batch boundaries, exact elapsed debit, presentation flags, reports, lifecycle, pause and 1x return passed');
