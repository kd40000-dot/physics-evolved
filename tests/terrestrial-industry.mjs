import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const source=readFileSync(new URL('../engine/pe-terrestrial-industry.js',import.meta.url),'utf8');
const {coalGeneration,ordinarySmelter,ordinaryCoal,ordinaryCement}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const native=execFileSync('git',['show','HEAD:src/main.js'],{cwd:new URL('../upstream/',import.meta.url),encoding:'utf8',maxBuffer:4*1024*1024});
function extract(start,end){
    const a=native.indexOf(start),b=native.indexOf(end,a);
    assert.ok(a>=0&&b>a);return native.slice(a,b+end.length);
}
function run(body,context){return new Function(...Object.keys(context),body)(...Object.values(context));}
const coalSource=extract("let coal_base = workerScale(global.race['warlord'] ? global.civic.miner.workers : global.civic.coal_miner.workers,'coal_miner');","modRes('Coal', delta * time_multiplier);");
const cementSource=extract("let unit_price = global.race['high_pop'] ? 3 / traits.high_pop.vars()[0] : 3;","modRes('Cement', delta * time_multiplier);");
const fuelSource=extract("let consume_wood = global.city.smelter.Wood * fuel_config.l_cost;","modRes('Steel', delta * time_multiplier);");
// Native steel block sits inside an open if; close it in the extraction.
const powerSource=extract("let watts = c_action[generator.s].powered();","power_generated[title] = -(power);");
let seed=1347;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
const frac=()=>rnd(500)/100;
function compareOps(a,b){
    assert.equal(a.length,b.length);
    for(let i=0;i<a.length;i++){assert.equal(a[i].id,b[i].id);assert.ok(a[i].delta===b[i].delta);}
}
for(let i=0;i<2000;i++){
    const c={workers:rnd(50),trait:frac(),pickaxe:rnd(10),explosives:rnd(10),geology:(rnd(101)-50)/100,impact:frac(),psychic:frac(),
        poweredCount:rnd(25),requestedOn:true,hunger:frac(),quarantine:frac(),globalMultiplier:frac()};
    if(rnd(2)){c.requestedOn=false;c.poweredCount=0;}
    const g={race:{},tech:{pickaxe:c.pickaxe,explosives:c.explosives},city:{geology:{Coal:c.geology},coal_mine:{on:c.requestedOn?1:0}},
        civic:{coal_miner:{workers:c.workers,impact:c.impact}},portal:{},interstellar:{}};
    const ops=[];
    run(coalSource,{global:g,workerScale:x=>x,racialTrait:()=>c.trait,fathomCheck:()=>0,production:()=>c.psychic,
        p_on:{coal_mine:c.poweredCount},hunger:c.hunger,q_multiplier:c.quarantine,global_multiplier:c.globalMultiplier,
        time_multiplier:.25,breakdown:{p:{Coal:{}}},loc:x=>x,jobName:x=>x,modRes:(id,delta)=>ops.push({id,delta})});
    assert.deepEqual(ordinaryCoal(c),{delta:ops[0].delta,cpow:g.city.coal_mine.cpow});
    const v={workers:rnd(60),stone:rnd(400)/8,cementTech:rnd(10),impact:frac(),trait:frac(),psychic:frac(),poweredCount:rnd(15),
        hunger:frac(),quarantine:frac(),globalMultiplier:frac(),lamentis:!!rnd(2)};
    const h={race:{},tech:{cement:v.cementTech},city:{biome:'grassland',powered:true,cement_plant:{}},civic:{cement_worker:{workers:v.workers,impact:v.impact},govern:{type:'democracy'}},
        stats:{achieve:v.lamentis?{lamentis:{l:3}}:{}},resource:{Stone:{amount:v.stone}}};
    const made=[];
    run(cementSource,{global:h,workerScale:x=>x,racialTrait:()=>v.trait,production:()=>v.psychic,govActive:()=>0,p_on:{cement_plant:v.poweredCount},
        hunger:v.hunger,q_multiplier:v.quarantine,global_multiplier:v.globalMultiplier,time_multiplier:.25,
        breakdown:{p:{Cement:{},consume:{Stone:{}}}},loc:x=>x,modRes:(id,delta)=>made.push({id,delta})});
    const cv=ordinaryCement(v);
    assert.equal(cv.cnvay,h.city.cement_plant.cnvay);compareOps(cv.operations,made);
    const p={stock:rnd(10000)/100,requested:rnd(50),unitFuel:frac(),watts:rnd(10)};
    let remaining=p.stock;
    const powerOps=[];
    const power=run("let max_power=0,power_grid=0;\n"+powerSource+"\nreturn {active:p_on[generator.s],supply:-power,amount:remaining()};",{
        global:{city:{coal_power:{on:p.requested}}},c_action:{coal_power:{powered:()=>-p.watts,p_fuel:()=>({r:'Coal',a:p.unitFuel})}},
        generator:{r:'city',s:'coal_power'},region:'city',title:'coal',p_on:{},time_multiplier:.25,
        breakdown:{p:{consume:{Coal:{}}}},power_generated:{},remaining:()=>remaining,
        modRes:(id,delta)=>{powerOps.push({id,delta});remaining+=delta;if(remaining<0){remaining=0;return false;}return true;}});
    const predicted=coalGeneration(p);
    assert.equal(predicted.active,power.active);assert.equal(predicted.amount,power.amount);assert.ok(predicted.supply===power.supply);compareOps(predicted.operations,powerOps);
    const s={wood:rnd(1600)/8,coal:rnd(1600)/8,ironStock:rnd(1600)/8,woodUnits:rnd(20),coalUnits:rnd(20),
        woodCost:1+rnd(5),coalCost:1+rnd(5),smelting:2+rnd(8),steelVisible:true,steelenLevel:rnd(5),lamentis:!!rnd(2),
        psychicSteel:frac(),hunger:frac(),globalMultiplier:frac(),shrineMultiplier:frac()};
    const total=s.woodUnits+s.coalUnits;s.steelUnits=rnd(total+1);s.ironUnits=total-s.steelUnits;
    const sg={race:{},tech:{smelting:s.smelting},city:{smelter:{Wood:s.woodUnits,Coal:s.coalUnits,Oil:0,Iron:s.ironUnits,Steel:s.steelUnits,Iridium:0,Inferno:0}},
        resource:{Lumber:{amount:s.wood},Coal:{amount:s.coal},Iron:{amount:s.ironStock},Oil:{amount:0},Steel:{display:true}},
        stats:{achieve:{steelen:{l:s.steelenLevel},...(s.lamentis?{lamentis:{l:2}}:{})}}};
    const smOps=[];
    const nativeSm=run("let iron_smelter=0,steel_smelter=0,iridium_smelter=0;let i;\n"+fuelSource+"\n}\nreturn {ironMultiplier:iron_smelter,activeSteel:steel_smelter};",{
        global:sg,fuel_config:{l_type:'Lumber',l_cost:s.woodCost,c_cost:s.coalCost,o_cost:1},total_fuel:total,star_forge:0,
        govActive:()=>0,fathomCheck:()=>0,production:()=>s.psychicSteel,hunger:s.hunger,global_multiplier:s.globalMultiplier,
        shrineMetal:{mult:s.shrineMultiplier},time_multiplier:.25,breakdown:{p:{Steel:{},consume:{Lumber:{},Coal:{},Oil:{},Iron:{}}}},loc:x=>x,
        modRes:(id,delta)=>{smOps.push({id,delta});if(sg.resource[id].amount!==undefined)sg.resource[id].amount=Math.max(0,sg.resource[id].amount+delta);return true;}});
    const sm=ordinarySmelter(s);
    assert.equal(sm.ironMultiplier,nativeSm.ironMultiplier);assert.equal(sm.activeSteel,nativeSm.activeSteel);compareOps(sm.operations,smOps);
}
console.log('Native industry fragments: 8000 coal generation, coal mining, cement and smelter comparisons passed');
