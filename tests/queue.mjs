import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const asModule=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const solver=asModule(readFileSync(new URL('../engine/pe-resource-solver.js',import.meta.url),'utf8'));
const src=readFileSync(new URL('../upstream/src/pe-queue.js',import.meta.url),'utf8').replace('./pe-resource-solver.js',solver);
const {ordinaryCostAffordable,planQueueInterval,nextTimedEvent}=await import(asModule(src));
const item=(id,costs,status='eligible')=>({id,costs:Object.entries(costs).map(([id,amount])=>({id,amount})),status});
const queue=(kind,entries,any=false,paused=false)=>({kind,entries,any,paused});
const input={frozenInputs:true,completeOperations:true,staticQueueRules:true,phase:0,cadence:4,resources:{Wood:{amount:0,max:100},Iron:{amount:50,max:100}},operations:[{id:'Wood',delta:2},{id:'Iron',delta:-1}],queues:[queue('construction',[item('mill',{Wood:20,Iron:30})])]};
const before=structuredClone(input);
let p=planQueueInterval(input,30);
assert.equal(p.event.tick,12);assert.equal(p.safeTicks,11);assert.deepEqual(input,before);
p=planQueueInterval({...input,phase:2},30);assert.equal(p.event.tick,10);
p=planQueueInterval(input,30,8);assert.equal(p.event,null);assert.equal(p.safeTicks,8);
const entries=[item('slow',{Wood:40}),item('fast',{Wood:8})];
p=planQueueInterval({...input,queues:[queue('construction',entries)]},30);assert.equal(p.event.id,'slow');assert.equal(p.event.tick,20);
p=planQueueInterval({...input,queues:[queue('construction',entries,true)]},30);assert.equal(p.event.id,'fast');assert.equal(p.event.tick,4);
p=planQueueInterval({...input,queues:[queue('construction',[item('locked',{},'blocked'),item('mill',{Wood:8})])]},30);assert.equal(p.event.tick,4);
p=planQueueInterval({...input,queues:[queue('construction',[item('mill',{Wood:8})]),queue('research',[item('tech',{Wood:8})])]},30);assert.equal(p.event.kind,'research');
p=planQueueInterval({...input,queues:[queue('construction',entries,false,true)]},30);assert.equal(p.event,null);
assert.equal(planQueueInterval({...input,queues:[queue('construction',[item('custom',{},'unknown')])]},30).ok,false);
assert.equal(planQueueInterval({...input,queues:[queue('construction',[item('cap',{Wood:101})])]},30).ok,false);
assert.equal(planQueueInterval({...input,staticQueueRules:false},30).ok,false);
assert.equal(planQueueInterval({...input,queues:[]},80).safeTicks,50);
assert.deepEqual(nextTimedEvent([{id:'repair',remaining:3,cadence:4,phase:2},{id:'training',remaining:2,cadence:20,phase:0}],50),{event:{id:'repair',tick:10},safeTicks:9});
assert.deepEqual(nextTimedEvent([],100),{event:null,safeTicks:100});
assert.equal(nextTimedEvent([{id:'bad',remaining:0,cadence:1,phase:0}],10),null);
let seed=17;function rand(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;}
for(let k=0;k<2000;k++){
    const resources={Wood:{amount:rand(101),max:100},Iron:{amount:rand(101),max:100}};
    const operations=[{id:'Wood',delta:rand(6)-2},{id:'Iron',delta:rand(6)-2}];
    const phase=rand(4),costs={Wood:rand(101),Iron:rand(101)},limit=1+rand(80);
    const q={...input,resources,operations,phase,queues:[queue('construction',[item('test',costs)])]};
    // Independent integer reference: one native buffer reset per tick,
    // execute ordered operations, stop before failed consumption, clamp.
    let amounts=Object.fromEntries(Object.entries(resources).map(([id,v])=>[id,v.amount])),safe=0,event=null;
    for(let n=1;n<=limit;n++){
        const next={...amounts},buffer=Object.fromEntries(Object.keys(amounts).map(id=>[id,100+amounts[id]]));
        let failed=false;
        for(const {id,delta} of operations){
            let a=next[id]+delta;
            if(a>buffer[id])a=buffer[id];else if(a<0){failed=true;break;}
            next[id]=a;if(delta<0)buffer[id]=Math.max(0,buffer[id]+delta);
        }
        if(failed)break;
        amounts=Object.fromEntries(Object.entries(next).map(([id,v])=>[id,Math.min(v,100)]));
        if((phase+n)%4===0&&Object.entries(costs).every(([id,c])=>c<=amounts[id])){event=n;break;}
        safe=n;
    }
    const got=planQueueInterval(q,limit);
    assert.equal(got.safeTicks,safe);
    assert.equal(got.event?.tick??null,event);
    const cost=rand(150),resource={amount:rand(150),max:rand(3)?rand(150):-1};
    assert.equal(ordinaryCostAffordable(resource,cost),!(cost>Number(resource.amount)||(resource.max>=0&&cost>resource.max)));
}
console.log('Queue: 2,000 reference replays and affordability checks; cadence, transient affordability, priority, caps, pause, timers and fallback passed');
