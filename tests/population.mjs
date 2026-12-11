import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const src=readFileSync(new URL('../upstream/src/pe-population.js',import.meta.url),'utf8');
const {advanceCitizenGrowth,planPopulationInterval,birthProbability}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const upstream=execFileSync('git',['-C','upstream','show','HEAD:src/main.js'],{encoding:'utf8'});
const start=upstream.indexOf('        // Citizen Growth',upstream.indexOf('function fastLoop(){'));
const end=upstream.indexOf("        if (global.space['shipyard'] && global.space.shipyard['ships']){",start);
assert.ok(start>0&&end>start);
const original=new Function('global','fed','date','traits','astroSign','astroVal','jobScale','highPopAdjust','biomes','planetTraits','time_multiplier','Math',upstream.slice(start,end));
function rng(seed){return (a,b)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+Math.floor(seed/4294967296*(b-a));};}
const traits=new Proxy({}, {get:()=>({vars:()=>[2,2,2]})});
function fixture(race={},pop=20,food=100,homeless=0){
    return {race:{species:'human',...race},resource:{human:{amount:pop,max:100},Food:{amount:food,max:100}},civic:{homeless,d_job:'unemployed',unemployed:{workers:pop},meditator:{workers:2}},city:{calendar:{weather:0,wind:0},biome:'taiga',ptrait:['toxic'],hospital:{count:2},banquet:{on:1,level:2,strength:5}},tech:{reproduction:2},genes:{birth:1}};
}
let count=0;
for(const race of [{},{artifical:true},{spongy:true},{parasite:true},{parasite:true,cataclysm:true},{fast_growth:true},{spores:true},{promiscuous:2},{fasting:true},{high_pop:true},{vax:100}]){
    for(const fed of [true,false])for(const food of [0,100])for(const homeless of [0,3]){
        const a=fixture(race,20,food,homeless),b=structuredClone(a),ra=rng(17),rb=rng(17);
        const deps={fed,date:new Date(2026,1,14),traits,astroSign:'libra',astroVal:()=>[10],jobScale:n=>n*2,highPopAdjust:n=>n/2,biomes:traits,planetTraits:traits,time_multiplier:0.25};
        for(let i=0;i<200;i++){
            original(a,fed,deps.date,traits,deps.astroSign,deps.astroVal,deps.jobScale,deps.highPopAdjust,traits,traits,0.25,Object.assign(Object.create(Math),{rand:ra}));
            advanceCitizenGrowth(b,{...deps,random:rb});assert.deepEqual(a,b);count++;
        }
    }
}
const input={ordinaryNutrition:true,frozenInputs:true,population:20,housing:100,homeless:0,food:100,foodMax:100,generated:12,consume:4,threshold:1.25,birthLower:1,birthUpper:20,growthAllowed:true};
const before=structuredClone(input);
assert.equal(birthProbability(1.9,10.5),2/10.5);
assert.equal(birthProbability(0,0),1);assert.equal(birthProbability(-1,0),0);
let p=planPopulationInterval(input,100,{random:()=>0});
assert.equal(p.event,'birth');assert.equal(p.processed,1);assert.equal(p.population,21);assert.equal(p.food,100);
assert.deepEqual(input,before);
p=planPopulationInterval({...input,growthAllowed:false,food:10,generated:0,consume:4},100,{random:()=>0});
assert.equal(p.event,'food-boundary');assert.equal(p.processed,10);assert.equal(p.food,0);
p=planPopulationInterval({...input,food:0,generated:0,consume:4},100,{random:()=>0});
assert.equal(p.event,'starvation');assert.equal(p.population,19);assert.equal(p.requiresWorkforceReconciliation,true);
p=planPopulationInterval({...input,food:0,generated:3.9,consume:4},100,{random:()=>0});
assert.equal(p.deaths,0);assert.equal(p.processed,100);
p=planPopulationInterval({...input,homeless:5,housing:23},100,{random:()=>0});
assert.equal(p.event,'rehousing');assert.equal(p.population,23);assert.equal(p.homeless,2);
p=planPopulationInterval({...input,growthAllowed:false},100,{random:()=>0,eventLimit:3});
assert.equal(p.processed,3);assert.equal(p.event,'external-boundary');
assert.equal(planPopulationInterval({...input,frozenInputs:false},100,{random:()=>0}).ok,false);
assert.equal(planPopulationInterval({...input,food:0.1,generated:0,consume:4},100,{random:()=>0}).ok,false);
assert.equal(planPopulationInterval({...input,food:0,homeless:1,generated:0,consume:4},100,{random:()=>0}).ok,false);
assert.equal(planPopulationInterval({...input,food:1,generated:0,consume:4},1,{random:()=>0}).births,0);
console.log('Population: '+count+' native citizen growth transitions matched; detached birth, housing, food and starvation boundaries passed');
