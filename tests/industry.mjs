import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const asModule=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const solver=asModule(readFileSync(new URL('../engine/pe-resource-solver.js',import.meta.url),'utf8'));
const src=readFileSync(new URL('../upstream/src/pe-industry.js',import.meta.url),'utf8').replace('./pe-resource-solver.js',solver);
const {foundryVolume,fuelOperable,planFixedPower,planIndustryInterval}=await import(asModule(src));
const upstream=execFileSync('git',['-C','upstream','show','HEAD:src/main.js'],{encoding:'utf8'});
const start=upstream.indexOf('                let volume = Math.floor(global.resource[crafting_costs[craft][0].r].amount / (crafting_costs[craft][0].a * speed * craft_costs / 140));');
const end=upstream.indexOf('                for (let i=0; i<crafting_costs[craft].length; i++){',start);
assert.ok(start>0&&end>start);
const native=new Function('global','crafting_costs','craft','speed','craft_costs','num',upstream.slice(start,end)+'return volume;');
let seed=12345;function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
for(let i=0;i<10000;i++){
    const resources={Wood:{amount:rand()*100},Iron:{amount:rand()*100},Stone:{amount:rand()*100}};
    const costs=Object.keys(resources).slice(0,1+Math.floor(rand()*3)).map(r=>({r,a:1+rand()*200}));
    const speed=i%2+1,factor=.5+rand(),workers=rand()*50;
    assert.equal(foundryVolume(resources,costs,speed,factor,workers),native({resource:resources},{X:costs},'X',speed,factor,workers));
    const a=rand()*100,c=rand()*10+.001,t=.25;
    assert.equal(fuelOperable(a,c,t),Math.max(0,Math.floor(a/(c*t))));
}
for(let i=0;i<2000;i++){
    const supply=rand()*100,loads=Array.from({length:5},(_,j)=>({id:String(j),requested:Math.floor(rand()*15),demand:rand()*10,eligible:rand()>.2}));
    let remaining=supply;const active={};
    for(const l of loads){let n=l.eligible?l.requested:0;let power=n*l.demand;while(power>remaining&&power>0){n--;power=n*l.demand;}remaining-=power;active[l.id]=n;}
    const p=planFixedPower(supply,loads);assert.deepEqual(p.active,active);assert.equal(p.remaining,remaining);
}
const input={frozenInputs:true,completeOperations:true,fixedPower:true,supply:10,loads:[{id:'smelter',requested:2,demand:4,eligible:true},{id:'factory',requested:2,demand:2,eligible:true}],expectedActive:{smelter:2,factory:1},resources:{Coal:{amount:100,max:100},Iron:{amount:100,max:100},Steel:{amount:0,max:100},Parts:{amount:0,max:100}},operations:[{id:'Coal',delta:-2},{id:'Iron',delta:-3},{id:'Steel',delta:2},{id:'Steel',delta:-1},{id:'Parts',delta:1}],guards:[{id:'Coal',minimum:2},{id:'Iron',minimum:3}]};
const before=structuredClone(input);
let p=planIndustryInterval(input,100);
assert.equal(p.ok,true);assert.equal(p.processed,31);assert.equal(p.boundary,'material-boundary');
assert.deepEqual(p.amounts,{Coal:38,Iron:7,Steel:31,Parts:31});
assert.deepEqual(input,before);
p=planIndustryInterval(input,100,10);assert.equal(p.processed,10);assert.equal(p.boundary,'external-boundary');
assert.equal(planIndustryInterval({...input,expectedActive:{smelter:2,factory:2}},100).reason,'power-boundary');
assert.equal(planIndustryInterval({...input,frozenInputs:false},100).ok,false);
assert.equal(planIndustryInterval({...input,guards:[{id:'Coal',minimum:100}]},100).ok,false);
const stable={...input,operations:[{id:'Coal',delta:2},{id:'Coal',delta:-2},{id:'Iron',delta:3},{id:'Iron',delta:-3},{id:'Parts',delta:1}],guards:input.guards};
p=planIndustryInterval(stable,115200);assert.equal(p.processed,115200);assert.equal(p.amounts.Parts,100);
console.log('Industry: 10,000 native foundry and fuel checks, 2,000 fixed-power comparisons, ordered recipes and material boundaries passed');
