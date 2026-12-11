import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../engine/pe-terrestrial-timers.js',import.meta.url),'utf8');
const {planTerrestrialTimers}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
let seed=4391;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
for(let i=0;i<10000;i++){
    const g={race:{species:'sporgar',pet:{event:rnd(40),pet:rnd(81)-40}},civic:{foreign:Object.fromEntries([0,1,2].map(j=>['gov'+j,{trn:rnd(80),sab:rnd(80)}]))}};
    const phase=rnd(20),ticks=1+rnd(1000),before=JSON.stringify(g);
    const p=planTerrestrialTimers(g,ticks,phase,{frozenInputs:true});
    const s=structuredClone(g);let n=0,midCalls=0,longCalls=0,events=[];
    for(;n<ticks;n++){
        const mid=(phase+n+1)%4===0,long=(phase+n+1)%20===0;
        if(mid)for(const [id,f] of Object.entries(s.civic.foreign)){
            if(f.trn===1)events.push(id+'.trn');
            if(f.sab===1)events.push(id+'.sab');
        }
        if(long){if(s.race.pet.event===1)events.push('pet.event');if(Math.abs(s.race.pet.pet)===1)events.push('pet.pet');}
        if(events.length)break;
        if(mid){midCalls++;for(const f of Object.values(s.civic.foreign)){if(f.trn>0)f.trn--;if(f.sab>0)f.sab--;}}
        if(long){longCalls++;if(s.race.pet.event>0)s.race.pet.event--;if(s.race.pet.pet>0)s.race.pet.pet--;else if(s.race.pet.pet<0)s.race.pet.pet++;}
    }
    assert.equal(p.ok,true);assert.equal(p.processed,n);assert.deepEqual(p.foreign,s.civic.foreign);
    assert.deepEqual(p.pet,s.race.pet);assert.equal(p.midCalls,midCalls);assert.equal(p.longCalls,longCalls);
    if(n<ticks)assert.deepEqual(p.events.map(x=>x.id),events);
    assert.equal(JSON.stringify(g),before);
}
const g={race:{species:'sporgar',pet:{event:0,pet:0}},civic:{foreign:{gov0:{trn:0,sab:0},gov1:{trn:0,sab:0},gov2:{trn:0,sab:600}}}};
const p=planTerrestrialTimers(g,115200,15,{frozenInputs:true});
assert.equal(p.processed,2396);assert.deepEqual(p.events,[{id:'gov2.sab',tick:2397}]);assert.equal(p.foreign.gov2.sab,1);
assert.equal(planTerrestrialTimers(g,10,0).ok,false);
console.log('Terrestrial timers: 10000 reference cases, ordered simultaneous boundaries and immutable state passed');
