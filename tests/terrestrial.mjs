import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const source=readFileSync(new URL('../engine/pe-terrestrial.js',import.meta.url),'utf8');
const {ordinaryNutrition,ordinaryLumber,ordinaryStone,ordinaryKnowledge,ordinaryTax,compileOrdinaryTerrestrialRates}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const native=execFileSync('git',['show','HEAD:src/main.js'],{cwd:new URL('../upstream/',import.meta.url),encoding:'utf8',maxBuffer:4*1024*1024});
function block(start,end){
    const a=native.indexOf(start),b=native.indexOf(end,a);
    assert.ok(a>=0&&b>a);return native.slice(a,b+end.length);
}
const lumber=block("let lumber_base = workerScale(global.civic.lumberjack.workers,'lumberjack');","modRes('Lumber', delta * time_multiplier);");
const stone=block("let quarriers = global.race['warlord'] ? global.civic.miner.workers : global.civic.quarry_worker.workers;","modRes('Stone', delta * time_multiplier);");
const knowledge=block("let sundial_base = global.tech['primitive']","modRes('Knowledge', delta * time_multiplier);");
const tax=block("let citizens = global.resource[global.race.species].amount + global.civic.garrison.workers - global.civic.unemployed.workers;","modRes('Money', +(delta * time_multiplier).toFixed(2));");
const foodGenerated=block("let generated = food_base + (hunting * q_multiplier) + (biodome * red_synd * zigVal * virgo);","generated *= global_multiplier;");
const foodConsumed=block("consume = (global.resource[global.race.species].amount + soldiers - ((global.civic.unemployed.workers + workerScale(global.civic.hunter.workers,'hunter')) * 0.5)) * food_consume_mod;","food_consume_mod;");
function run(body,context){
    const args=Object.keys(context);
    return new Function(...args,body)(...Object.values(context));
}
let seed=20261211;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
const frac=()=>rnd(500)/100;
let checked=0;
for(let i=0;i<2000;i++){
    const hunger=rnd(2)?1:0.5,m=frac(),q=frac();
    const l={workers:rnd(50),trait:frac(),biome:frac(),impact:frac(),axe:rnd(10),psychic:frac(),sawmills:rnd(20),saw:rnd(4),lumberYards:rnd(20),poweredSawmills:0,hunger,quarantine:q,globalMultiplier:m};
    l.poweredSawmills=rnd(l.sawmills+1);
    const st={workers:rnd(50),trait:frac(),impact:frac(),hammer:rnd(10),biome:frac(),explosives:rnd(6),psychic:frac(),quarries:rnd(20),poweredQuarries:0,hunger,quarantine:q,globalMultiplier:m};
    st.poweredQuarries=rnd(st.quarries+1);
    const k={professors:rnd(40),scientists:rnd(40),professorImpact:frac(),scientistImpact:frac(),professorTrait:frac(),scientistTrait:frac(),sundialBase:rnd(2),libraryCount:rnd(40),hunger,globalMultiplier:m,geminiMultiplier:1};
    // Native science uses the same racialTrait science factor for both
    // worker categories when that trait is constant, as certified here.
    k.scientistTrait=k.professorTrait;
    const t={population:20+rnd(100),soldiers:rnd(20),unemployed:rnd(20),taxRate:rnd(50),fed:hunger===1,hunger,globalMultiplier:m,bankers:rnd(20),bankerImpact:frac(),banking:rnd(9),templeCount:rnd(10),anthropology:rnd(6),shrineMultiplier:frac()};
    const f={foodBase:frac()*40,hunting:frac()*5,globalMultiplier:m,quarantine:q,population:t.population,soldiers:t.soldiers,unemployed:t.unemployed,hunters:rnd(20),consumptionMultiplier:frac()};
    let ops=[];
    const g={race:{species:'human'},tech:{axe:l.axe,saw:l.saw,hammer:st.hammer,explosives:st.explosives,primitive:k.sundialBase?3:0,banking:t.banking,anthropology:t.anthropology},
        city:{biome:'forest',ptrait:[],powered:true,sawmill:{count:l.sawmills},lumber_yard:{count:l.lumberYards},rock_quarry:{count:st.quarries},library:{count:k.libraryCount}},
        civic:{govern:{type:'anarchy'},lumberjack:{workers:l.workers,impact:l.impact},quarry_worker:{workers:st.workers,impact:st.impact},
            professor:{workers:k.professors,impact:k.professorImpact},scientist:{workers:k.scientists,impact:k.scientistImpact},
            garrison:{workers:t.soldiers},unemployed:{workers:t.unemployed},hunter:{workers:f.hunters},banker:{workers:t.bankers,impact:t.bankerImpact},
            taxes:{tax_rate:t.taxRate},foreign:{gov0:{},gov1:{},gov2:{}}},
        stats:{achieve:{}},resource:{human:{amount:t.population},Stone:{display:true},Chrysotile:{display:false}},arpa:{},space:{},tauceti:{},portal:{}};
    const base={global:g,workerScale:x=>x,racialTrait:(x,key)=>key==='lumberjack'?l.trait:key==='miner'?st.trait:k.professorTrait,
        production:(key,id)=>id==='Lumber'?l.psychic:id==='Stone'?st.psychic:1,biomes:{forest:{vars:()=>[l.biome]},desert:{vars:()=>[st.biome]}},
        p_on:{sawmill:l.poweredSawmills,rock_quarry:st.poweredQuarries},hunger,q_multiplier:q,global_multiplier:m,time_multiplier:0.25,
        breakdown:{p:{Lumber:{},Stone:{},Chrysotile:{},Knowledge:{},Money:{}}},loc:x=>x,jobName:x=>x,structName:x=>x,
        modRes:(id,delta)=>ops.push({id,delta}),fathomCheck:()=>0,govActive:()=>0,faithTempleCount:()=>t.templeCount,
        astroSign:'none',astroVal:()=>[0],FactoryMoney:0,fed:t.fed,getShrineBonus:()=>({mult:t.shrineMultiplier}),gene_sequence:false};
    run(lumber,base);
    assert.deepEqual(ordinaryLumber(l),{delta:ops.pop().delta,psaw:g.city.sawmill.psaw});
    g.city.biome='desert';
    run(stone,base);
    assert.deepEqual(ordinaryStone(st),{delta:ops.pop().delta,cnvay:g.city.rock_quarry.cnvay});
    // Native anthropology >=3 adds a professor temple bonus. This first
    // narrow knowledge kernel excludes it; resolve it only in later work.
    g.tech.anthropology=0;run(knowledge,base);
    assert.equal(ordinaryKnowledge(k),ops.pop().delta);
    g.tech.anthropology=t.anthropology;run(tax,base);
    assert.equal(ordinaryTax(t).delta,ops.pop().delta);
    const food=run(foodGenerated+'\nlet consume=0;\n'+foodConsumed+'\nreturn {generated,consume,delta:(generated-consume)*0.25};',
        {...base,food_base:f.foodBase,hunting:f.hunting,biodome:0,red_synd:1,zigVal:1,virgo:1,soldiers:f.soldiers,food_consume_mod:f.consumptionMultiplier});
    assert.deepEqual(ordinaryNutrition(f),food);
    const partial=compileOrdinaryTerrestrialRates({frozenInputs:true,ordinaryMechanics:true,food:f,lumber:l,stone:st,knowledge:k,tax:t});
    assert.equal(partial.ok,true);assert.equal(partial.completeOperations,false);
    checked+=5;
}
assert.equal(compileOrdinaryTerrestrialRates({frozenInputs:true}).ok,false);
console.log('Pinned native terrestrial rate kernels:',checked,'exact operation comparisons passed; partial coverage only');
