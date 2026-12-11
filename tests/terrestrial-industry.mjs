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
    const nativeSm=run("let iron_smelter=0,iridium_smelter=0;let i;\n"+fuelSource+"\n}\nreturn {ironMultiplier:iron_smelter,activeSteel:steel_smelter};",{
        global:sg,fuel_config:{l_type:'Lumber',l_cost:s.woodCost,c_cost:s.coalCost,o_cost:1},total_fuel:total,star_forge:0,
        govActive:()=>0,fathomCheck:()=>0,production:()=>s.psychicSteel,hunger:s.hunger,global_multiplier:s.globalMultiplier,
        shrineMetal:{mult:s.shrineMultiplier},time_multiplier:.25,breakdown:{p:{Steel:{},consume:{Lumber:{},Coal:{},Oil:{},Iron:{}}}},loc:x=>x,
        modRes:(id,delta)=>{smOps.push({id,delta});if(sg.resource[id].amount!==undefined)sg.resource[id].amount=Math.max(0,sg.resource[id].amount+delta);return true;}});
    const sm=ordinarySmelter(s);
    assert.equal(sm.ironMultiplier,nativeSm.ironMultiplier);assert.equal(sm.activeSteel,nativeSm.activeSteel);compareOps(sm.operations,smOps);
}
console.log('Native industry fragments: 8000 coal generation, coal mining, cement and smelter comparisons passed');

const {ordinaryMetals,ordinaryAluminium,ordinaryFurs,ordinaryOil,ordinaryFoundryRecipe,BASIC_FOUNDRY_COSTS}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const minerSource=extract("let miner_base = workerScale(global.civic.miner.workers,'miner');","modRes('Iron', delta * time_multiplier);");
const aluminiumSource=extract("let alum_ratio = global.race['cataclysm'] ? 0.16 : 0.08;","modRes('Aluminium', delta * time_multiplier);");
const fursSource=extract("let hunting = armyRating(garrisonSize(),'hunting') / 10;","modRes('Furs', hunting * hunger * global_multiplier * q_multiplier * time_multiplier);");
const oilSource=extract("let oil_well = oil_prod * fueled_oil_wells;","modRes('Oil', delta * time_multiplier);");
const recipeSource=extract("let volume = Math.floor(global.resource[crafting_costs[craft][0].r].amount","modRes(craft, craft_ratio * volume * speed * time_multiplier / 140 * production('psychic_boost',craft));");
for(let i=0;i<2000;i++){
    const m={workers:rnd(50),trait:frac(),impact:frac(),pickaxe:rnd(10),explosives:rnd(10),mineOn:!!rnd(2),poweredCount:0,
        copperTech:!!rnd(2),copperGeology:(rnd(101)-50)/100,ironGeology:(rnd(101)-50)/100,
        copperBiome:frac(),ironBiome:frac(),psychicCopper:frac(),psychicIron:frac(),ironSmelter:frac(),
        shrine:frac(),hunger:frac(),quarantine:frac(),globalMultiplier:frac()};
    if(m.mineOn)m.poweredCount=rnd(15);
    const g={race:{},tech:{pickaxe:m.pickaxe,explosives:m.explosives,copper:m.copperTech},city:{ptrait:[],biome:'volcanic',mine:{on:m.mineOn?1:0},geology:{Copper:m.copperGeology,Iron:m.ironGeology}},
        civic:{miner:{workers:m.workers,impact:m.impact}},resource:{Copper:{display:true},Iron:{display:true}},portal:{},space:{},tauceti:{}};
    const ops=[];
    run(minerSource+'\n}',{global:g,workerScale:x=>x,racialTrait:()=>m.trait,fathomCheck:()=>0,production:(key,id)=>id==='Copper'?m.psychicCopper:m.psychicIron,
        p_on:{mine:m.poweredCount},support_on:{},e_ship:{},womling_technician:1,biomes:{volcanic:{vars:()=>[1,m.copperBiome,m.ironBiome]}},
        shrineMetal:{mult:m.shrine},hunger:m.hunger,q_multiplier:m.quarantine,qs_multiplier:1,zigVal:1,global_multiplier:m.globalMultiplier,
        iron_smelter:m.ironSmelter,syndicate:()=>1,time_multiplier:.25,breakdown:{p:{Copper:{},Iron:{}}},loc:x=>x,jobName:x=>x,modRes:(id,delta)=>ops.push({id,delta})});
    const p=ordinaryMetals(m);compareOps(p.operations,ops);assert.equal(p.cpow,g.city.mine.cpow);assert.equal(p.ipow,g.city.mine.ipow);
    const a={stoneBase:frac()*30,rockQuarry:frac(),powerMultiplier:frac(),powerSingle:1+frac(),geology:(rnd(101)-50)/100,psychic:frac(),
        shrine:frac(),hunger:frac(),quarantine:frac(),globalMultiplier:frac(),refinery:frac(),alumina:rnd(5),poweredRefineries:rnd(15)};
    const ag={race:{},city:{geology:{Aluminium:a.geology},metal_refinery:{},rock_quarry:{}},tech:{alumina:a.alumina}};
    let aluminium;
    const ar=run("let refinery=initialRefinery,power_mult=powerMultiplier,power_single=powerSingle;\n"+aluminiumSource+"\nreturn refinery;",{
        global:ag,stone_base:a.stoneBase,quarry_discharge:false,forage_base:0,zigValStone:1,rock_quarry:a.rockQuarry,tunneler:1,
        initialRefinery:a.refinery,powerMultiplier:a.powerMultiplier,powerSingle:a.powerSingle,p_on:{metal_refinery:a.poweredRefineries},
        shrineMetal:{mult:a.shrine},hunger:a.hunger,q_multiplier:a.quarantine,global_multiplier:a.globalMultiplier,production:()=>a.psychic,
        breakdown:{p:{Aluminium:{}}},loc:x=>x,stone_prod_name:'quarry',jobName:x=>x,time_multiplier:.25,modRes:(id,d)=>{aluminium=d;}});
    assert.deepEqual(ordinaryAluminium(a),{delta:aluminium,cnvay:ag.city.metal_refinery.cnvay,pwr:ag.city.metal_refinery.pwr??null,refinery:ar});
    const f={armyHunting:frac()*50,biome:frac(),psychic:frac(),hunger:frac(),globalMultiplier:frac(),quarantine:frac()};
    let fur;
    run(fursSource,{global:{city:{biome:'oceanic'}},armyRating:()=>f.armyHunting,garrisonSize:()=>1,biomes:{oceanic:{vars:()=>[1,1,f.biome]}},
        production:()=>f.psychic,hunger:f.hunger,global_multiplier:f.globalMultiplier,q_multiplier:f.quarantine,time_multiplier:.25,
        breakdown:{p:{Furs:{}}},loc:x=>x,modRes:(id,d)=>{fur=d;}});
    assert.equal(ordinaryFurs(f),fur);
    const o={wells:rnd(50),production:frac(),psychic:frac(),quarantine:frac(),hunger:frac(),globalMultiplier:frac()};
    let oil;
    run(oilSource,{global:{race:{},space:{}},oil_prod:o.production,fueled_oil_wells:o.wells,extract_prod:0,fueled_oil_extractor:0,
        production:()=>o.psychic,oil_prod_mod:o.quarantine,extract_prod_mod:1,whale_oil:0,womling_technician:1,hunger:o.hunger,
        global_multiplier:o.globalMultiplier,q_multiplier:o.quarantine,qs_multiplier:1,synd:1,zigVal:1,time_multiplier:.25,
        breakdown:{p:{Oil:{}}},loc:x=>x,modRes:(id,d)=>{oil=d;}});
    assert.equal(ordinaryOil(o),oil);
    const id=Object.keys(BASIC_FOUNDRY_COSTS)[rnd(4)],cost=BASIC_FOUNDRY_COSTS[id];
    const c={id,stock:frac()*20,workers:rnd(50),ratio:frac(),speed:1+rnd(2),costFactor:(1+rnd(100))/100,psychic:frac()};
    const craftOps=[];
    const volume=run(recipeSource+"\nreturn volume;",{global:{resource:{[cost.r]:{amount:c.stock}},race:{}},
        crafting_costs:{[id]:[cost]},craft:id,speed:c.speed,craft_costs:c.costFactor,num:c.workers,craft_ratio:c.ratio,crafting_usage:{},
        time_multiplier:.25,breakdown:{p:{[id]:{}}},jobName:x=>x,production:()=>c.psychic,modRes:(id,delta)=>craftOps.push({id,delta})});
    const recipe=ordinaryFoundryRecipe(c);assert.equal(recipe.volume,volume);compareOps(recipe.operations,craftOps);
}
console.log('Native metals, aluminium, furs, oil and basic foundry: 10000 additional exact production comparisons passed');
