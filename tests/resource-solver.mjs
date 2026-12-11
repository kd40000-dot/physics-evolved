import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../engine/pe-resource-solver.js',import.meta.url),'utf8');
const {compileResourceStep,predictLinearRna,compileIndependentResourceStep,planTrackedOperation}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
// Independent tick reference for the upstream modRes/resetResBuffer subset.
// Fixed recipe operation order; no inference from displayed net rates.
function reference(resources,ops,ticks){
    const a=Object.fromEntries(Object.entries(resources).map(([id,r])=>[id,r.amount]));
    for(let n=0;n<ticks;n++){
        const next={...a};
        const temp=Object.fromEntries(Object.entries(resources).map(([id,r])=>[id,r.max>0?r.max+a[id]:r.max]));
        for(const {id,delta} of ops){
            let v=next[id]+delta;
            if(temp[id]>=0&&v>temp[id])v=temp[id];
            else if(v<0)return {amounts:a,processed:n};
            next[id]=v;
            if(delta<0&&temp[id]>=0)temp[id]=Math.max(0,temp[id]+delta);
        }
        for(const id of Object.keys(a))a[id]=resources[id].max>=0?Math.min(next[id],resources[id].max):next[id];
    }
    return {amounts:a,processed:ticks};
}
function compare(r,ops,ticks){
    const actual=compileResourceStep(r,ops).advance(ticks,{maxNativeSteps:ticks});
    const expected=reference(r,ops,ticks);
    const independent=compileIndependentResourceStep(r,ops).advance(ticks,{maxNativeSteps:ticks});
    assert.equal(independent.processed,expected.processed);
    for(const id of Object.keys(r))assert.ok(Math.abs(independent.amounts[id]-expected.amounts[id])<1e-7*Math.max(1,Math.abs(expected.amounts[id])),JSON.stringify({r,ops,ticks,independent,expected,id}));
    assert.equal(actual.processed,expected.processed);
    for(const id of Object.keys(r))assert.ok(Math.abs(actual.amounts[id]-expected.amounts[id])<1e-7*Math.max(1,Math.abs(expected.amounts[id])),JSON.stringify({r,ops,ticks,actual,expected,id}));
    return actual;
}
const r={Wood:{amount:50,max:100},Brick:{amount:0,max:-1}};
const ops=[{id:'Wood',delta:3},{id:'Wood',delta:-2},{id:'Brick',delta:1}];
assert.equal(compare(r,ops,100).amounts.Brick,100);
assert.equal(r.Wood.amount,50);
assert.equal(compare({Food:{amount:4,max:10}},[{id:'Food',delta:-2}],5).processed,2);
assert.equal(compare({Food:{amount:10,max:10}},[{id:'Food',delta:2}],10000).processed,10000);
assert.equal(compare({Food:{amount:0,max:0}},[{id:'Food',delta:2}],100).amounts.Food,0);
assert.equal(compare({A:{amount:10,max:100}},[{id:'A',delta:-3},{id:'A',delta:3}],100).amounts.A,10);
let seed=123456;
function rand(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;}
for(let k=0;k<2000;k++){
    const cap=rand(30),cap2=rand(30);
    const resources={A:{amount:rand(cap+1),max:cap},B:{amount:rand(cap2+1),max:cap2},C:{amount:rand(20),max:-1}};
    const operations=Array.from({length:1+rand(8)},()=>({id:['A','B','C'][rand(3)],delta:rand(15)-7}));
    compare(resources,operations,1+rand(100));
}
assert.equal(compare({Genes:{amount:4,max:-2}},[{id:'Genes',delta:2}],100).amounts.Genes,204);
assert.equal(compare({Genes:{amount:4,max:-2}},[{id:'Genes',delta:-2}],5).processed,2);
assert.throws(()=>compileResourceStep({Bad:{amount:0,max:undefined}},[]),/Invalid capacity: Bad/);
const fast=compileResourceStep({A:{amount:0,max:-1}},[{id:'A',delta:0.25}]).advance(115200);
assert.equal(fast.amounts.A,28800);assert.equal(fast.analyticalTicks,115200);assert.equal(fast.nativeSteps,0);
assert.throws(()=>compileResourceStep({A:{amount:0,max:1}},[{id:'B',delta:1}]));
console.log('Fixed-operation solver: native buffer reference, 2000 deterministic cases, depletion and eight-hour analytical batch passed');

assert.equal(predictLinearRna({amount:5,max:100},.25,4),6);
assert.equal(predictLinearRna({amount:99.5,max:100},.25,4),100);
assert.equal(predictLinearRna({amount:5,max:100},-1,4),null);
assert.equal(predictLinearRna({amount:105,max:100},1,4),null);
assert.equal(predictLinearRna({amount:5,max:100},1,1),null);

const split=compileIndependentResourceStep({Full:{amount:10,max:10},Growing:{amount:0,max:-1}},[{id:'Full',delta:1},{id:'Growing',delta:1}]).advance(240);
assert.equal(split.amounts.Growing,240);assert.equal(split.analyticalResourceTicks,479);assert.equal(split.iterativeResourceSteps,1);
const stopped=compileIndependentResourceStep({Food:{amount:4,max:10},Growing:{amount:0,max:-1}},[{id:'Food',delta:-2},{id:'Growing',delta:1}]).advance(10);
assert.equal(stopped.processed,2);assert.equal(stopped.amounts.Growing,2);

assert.deepEqual(planTrackedOperation('Wood',{amount:5,delta:0},10,-7),{amount:0,delta:-7,buffer:3,gen_d:undefined,success:false,mana:false});
assert.equal(planTrackedOperation('Mana',{amount:5,delta:1,gen_d:2},10,3).gen_d,5);
assert.equal(planTrackedOperation('Wood',{amount:5,delta:0},undefined,1),null);

const {advanceConstantFloat}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
let fseed=999;const frnd=()=>{fseed=(Math.imul(fseed,1664525)+1013904223)>>>0;return fseed/4294967296;};
function exactFloat(input){
    const p=advanceConstantFloat(input);
    let x=input.amount,n=0;
    for(;n<input.ticks;n++){
        const y=x+input.delta;
        if(y<0||!Number.isFinite(y)&&input.max<0)break;
        x=input.max>=0?Math.min(y,input.max):y;
    }
    assert.equal(p.ok,true);assert.equal(p.processed,n);assert.equal(p.amount,x);
    return p;
}
for(let i=0;i<30000;i++){
    const scale=2**(Math.floor(frnd()*2050)-1050);
    const amount=frnd()*scale,delta=(frnd()-.5)*scale*(frnd()<.5?1:1e-5),max=frnd()<.5?-1:amount+frnd()*scale;
    const ticks=1+Math.floor(frnd()*500);
    if([amount,delta,max].every(Number.isFinite))exactFloat({amount,delta,max,ticks});
}
for(const amount of [0,Number.MIN_VALUE,2**-1022,1,1+2**-52,2-2**-52,2,2**52,2**53,Number.MAX_VALUE]){
    for(const delta of [0,Number.MIN_VALUE,-Number.MIN_VALUE,2**-53,-(2**-53),3*2**-53,-3*2**-53,0.1,-0.1,1,-1,Number.MAX_VALUE]){
        exactFloat({amount,delta,max:-1,ticks:300});
    }
}
const decimal=exactFloat({amount:1,max:-1,delta:0.1,ticks:115200});
assert.ok(decimal.probes<100);assert.equal(decimal.amount,11521.000000024382);
assert.equal(advanceConstantFloat({amount:0,max:10,delta:1,ticks:-1}).ok,false);
console.log('Exact binary64 constant addition: 30000 randomized cases, exponent/tie/subnormal edges and 115200 decimal ticks passed; probes:',decimal.probes);

const {advanceOrderedFloat}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
function exactOrdered(g){
    const p=advanceOrderedFloat({...g,maxProbes:100000});
    let x=g.amount,n=0;
    for(;n<g.ticks;n++){
        let v=x,temp=g.max>0?g.max+x:g.max,fail=false;
        for(const d of g.deltas){
            let next=v+d;
            if(temp>=0&&next>temp)next=temp;
            else if(next<0){fail=true;break;}
            v=next;if(d<0&&temp>=0)temp=Math.max(0,temp+d);
        }
        if(fail)break;
        v=g.max>=0?Math.min(v,g.max):v;
        if(!Number.isFinite(v))break;x=v;
    }
    assert.equal(p.ok,true);assert.equal(p.processed,n);assert.equal(p.amount,x);
    return p;
}
for(let i=0;i<20000;i++){
    const scale=2**(Math.floor(frnd()*2050)-1050);
    const amount=frnd()*scale,max=frnd()<.2?-1:amount+frnd()*scale;
    const deltas=Array.from({length:1+Math.floor(frnd()*6)},()=> (frnd()-.5)*scale*(frnd()<.7?1e-4:1));
    const ticks=1+Math.floor(frnd()*300);
    if([amount,max,...deltas].every(Number.isFinite))exactOrdered({amount,max,deltas,ticks});
}
for(const input of [
    {amount:100,max:1000000,deltas:[-5,5.123456789]},
    {amount:20000,max:30000,deltas:[-5,7.4725]},
    {amount:20000,max:30000,deltas:[-5,4.987654321]},
    {amount:1,max:-1,deltas:[.1,.2,-.05]},
    {amount:2**52,max:-1,deltas:[.5,1.5]}]){
    const p=exactOrdered({...input,ticks:115200});assert.equal(p.processed,115200);assert.ok(p.probes<300);
}
assert.equal(exactOrdered({amount:20,max:100,deltas:[-7,1],ticks:115200}).processed,3);
const bounded=advanceOrderedFloat({amount:1,max:10,deltas:[0.1,0.2],ticks:100,maxProbes:1});
assert.ok(bounded.processed<=1);assert.equal(bounded.reason,'probe-budget');
console.log('Certified ordered float map: 20000 exact random comparisons, multi-operation eight-hour leaps, depletion and budget passed');

const {compileExactIndependentResourceStep}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
for(let i=0;i<2000;i++){
    const resources={A:{amount:frnd()*100,max:100},B:{amount:frnd()*100,max:100},C:{amount:frnd()*10,max:-1},D:{amount:0,max:0}};
    const ops=Array.from({length:1+Math.floor(frnd()*8)},()=>({id:['A','B','C','D'][Math.floor(frnd()*4)],delta:(frnd()-.5)*8}));
    const ticks=1+Math.floor(frnd()*250),expected=reference(resources,ops,ticks);
    const p=compileExactIndependentResourceStep(resources,ops).advance(ticks,{maxProbes:100000});
    assert.equal(p.processed,expected.processed);assert.deepEqual(p.amounts,expected.amounts);
    assert.equal(p.analyticalResourceTicks+p.iterativeResourceSteps,p.processed*Object.keys(resources).length);
}
const exactAligned=compileExactIndependentResourceStep({Food:{amount:4,max:10},Growing:{amount:1,max:-1}},
    [{id:'Food',delta:-2},{id:'Growing',delta:0.1}]).advance(115200);
assert.equal(exactAligned.processed,2);assert.deepEqual(exactAligned.amounts,{Food:0,Growing:1+0.1+0.1});
console.log('Exact independent common-prefix resource map: 2000 multi-resource parity cases and synchronized depletion passed');
