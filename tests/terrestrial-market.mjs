import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const src=readFileSync(new URL('../engine/pe-terrestrial-market.js',import.meta.url),'utf8');
const {MARKET_BASE,marketTransition,planMarketInterval}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const native=p=>execFileSync('git',['show','HEAD:src/'+p],{cwd:new URL('../upstream/',import.meta.url),encoding:'utf8',maxBuffer:4*1024*1024});
const main=native('main.js'),rs=native('resources.js');
const a=rs.indexOf('export const resource_values = {'),b=rs.indexOf('};',a);
const resource_values=new Function(rs.slice(a,b+2).replace('export ','')+'\nreturn resource_values;')();
assert.deepEqual(MARKET_BASE,resource_values);
const start=main.indexOf('        // Market price fluctuation'),end=main.indexOf("        if (global.race['blood_thirst'])",start);
const nativeMarket=main.slice(start,end).replaceAll('Math.rand','rand');
const runNative=new Function('global','resource_values','govActive','rand',nativeMarket);
let seed=4551;const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
function randomAt(id,index,kind){
    let h=2166136261;
    for(const c of id+'|'+index+'|'+kind+'|'+seed)h=Math.imul(h^c.charCodeAt(0),16777619);
    h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16;
    return (h>>>0)/4294967296;
}
function fixture(){
    const resource=Object.fromEntries(Object.entries(resource_values).map(([id,v])=>[id,{display:rng()<.4,value:v,trade:0}]));
    resource.Alloy.display=false;resource.Titanium.display=false;
    return {resource,race:{species:'sporgar'},tech:{currency:2,high_tech:rng()<.5?1:2}};
}
function nativeReference(g,days){
    const state=structuredClone(g),schedule={};
    for(const [id,r] of Object.entries(state.resource))if(r.display){
        let at=0,index=0;const dayMap=new Map();
        while(at<days){
            at+=Math.max(1,Math.floor(Math.log1p(-randomAt(id,index,'wait'))/Math.log(.75))+1);
            if(at<=days)dayMap.set(at,Math.floor(randomAt(id,index++,'variance')*200));
        }
        schedule[id]=dayMap;
    }
    const ids=Object.keys(resource_values).filter(id=>state.resource[id].display);
    for(let d=1;d<=days;d++){
        let index=0,variance=null;
        runNative(state,resource_values,()=>0,(min,max)=>{
            assert.equal(min,0);
            if(max===4){const id=ids[index++];variance=schedule[id].get(d);return variance===undefined?1:0;}
            assert.equal(max,200);assert.ok(variance!==undefined);return variance;
        });
    }
    return Object.fromEntries(ids.map(id=>[id,state.resource[id].value]));
}
const options={randomAt,frozenInputs:true,noMarketDependencies:true};
for(let i=0;i<500;i++){
    const g=fixture(),days=1+Math.floor(rng()*100),split=Math.floor(rng()*(days+1)),before=JSON.stringify(g);
    const plan=planMarketInterval(g,days,options);assert.ok(plan.ok,plan.reason);
    assert.deepEqual(plan.values,nativeReference(g,days));
    const a=planMarketInterval(g,split,options),next=structuredClone(g);
    for(const [id,value] of Object.entries(a.values))next.resource[id].value=value;
    const b=planMarketInterval(next,days-split,{...options,offsets:a.nextOffsets});
    assert.deepEqual(b.values,plan.values);
    // If split hits the very end, the pending schedule is unchanged.
    assert.deepEqual(b.nextOffsets,plan.nextOffsets);
    assert.equal(JSON.stringify(g),before);
}
for(const base of [0,5,50,100]){
    for(let roll=0;roll<200;roll++){
        for(const v of [0,base/2,base,base*3]){
            const g={tech:{currency:2},race:{},resource:Object.fromEntries(Object.keys(resource_values).map(id=>[id,{display:id==='Food',value:v}]))};
            // Substitute the test base, preserving native arithmetic and bounds.
            runNative(g,{Food:base},()=>0,(min,max)=>max===4?0:roll);
            assert.equal(marketTransition(v,base,roll),g.resource.Food.value);
        }
    }
}
const n=100000;
let total=0,first=0;
for(let i=0;i<n;i++){const u=rng(),k=Math.max(1,Math.floor(Math.log1p(-u)/Math.log(.75))+1);total+=k;if(k===1)first++;}
assert.ok(Math.abs(total/n-4)<.05);assert.ok(Math.abs(first/n-.25)<.01);
const g=fixture();assert.equal(planMarketInterval(g,100,{...options,noMarketDependencies:false}).ok,false);
g.resource.Food.trade=1;assert.equal(planMarketInterval(g,100,options).ok,false);
console.log('Market: 500 complete native-fragment paths and split-prefix equivalence, 3200 exact price boundaries, 100000 geometric samples passed');
