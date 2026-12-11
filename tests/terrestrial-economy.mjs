import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const load=p=>readFileSync(new URL('../engine/'+p,import.meta.url),'utf8');
const terrain=mod(load('pe-terrestrial.js')),industry=mod(load('pe-terrestrial-industry.js')),solver=mod(load('pe-resource-solver.js'));
const {compileFungalEconomy,fullVolumeMinimum}=await import(mod(load('pe-terrestrial-economy.js').replace('./pe-terrestrial.js',terrain).replace('./pe-terrestrial-industry.js',industry)));
const {planGuardedResourceWindow}=await import(mod(load('pe-terrestrial-window.js').replace('./pe-resource-solver.js',solver).replace('./pe-terrestrial.js',terrain)));
function fixture(){
    // Synthetic example: no private save values copied.
    const ids=['Food','Lumber','Stone','Money','Knowledge','Furs','Copper','Iron','Aluminium','Cement','Coal','Oil','Steel','Plywood','Brick','Wrought_Iron','Sheet_Metal','sporgar'];
    const resource=Object.fromEntries(ids.map(id=>[id,{amount:1000,max:10000,display:true}]));
    for(const id of ['Plywood','Brick','Wrought_Iron','Sheet_Metal'])resource[id].max=-1;
    resource.sporgar={amount:80,max:80,display:true};
    const workers={hunter:0,professor:8,scientist:6,cement_worker:3,lumberjack:12,quarry_worker:10,miner:8,coal_miner:8,banker:0};
    const civic=Object.fromEntries(Object.entries(workers).map(([k,v])=>[k,{workers:v,impact:1}]));
    Object.assign(civic,{homeless:0,unemployed:{workers:1},garrison:{workers:8,max:8},taxes:{tax_rate:20}});
    const city={calendar:{weather:1,wind:1},compost:{count:20,on:20},coal_power:{count:3,on:3},cement_plant:{count:4,on:0},smelter:{count:4,cap:4,Wood:2,Coal:2,Iron:3,Steel:1,Oil:0,Star:0,Inferno:0,Iridium:0},sawmill:{count:8,on:0},lumber_yard:{count:8},rock_quarry:{count:8,on:0},metal_refinery:{count:3,on:0},mine:{count:8,on:0},coal_mine:{count:8,on:0},oil_well:{count:1},library:{count:8},foundry:{count:4,Plywood:1,Brick:1,Wrought_Iron:1,Sheet_Metal:1},geology:{}};
    const tech={compost:4,primitive:3,cement:3,smelting:2,axe:4,saw:2,hammer:3,explosives:2,alumina:1,pickaxe:3,banking:2,foundry:5};
    const g={race:{species:'sporgar',detritivore:1,parasite:1,spongy:1},resource,civic,city,tech};
    const craftWorkers={Plywood:1,Brick:1,Wrought_Iron:1,Sheet_Metal:1};
    const c={frozenInputs:true,ordinaryFungalMechanics:true,powerAllocationCertified:true,workers,powered:{},traits:{scienceProfessor:1,scienceScientist:1,factory:1,lumberjack:1,quarry:1,miner:1,coal:1},
        psychic:Object.fromEntries(ids.map(id=>[id,1])),globalMultiplier:.9876,quarantine:1,armyHunting:12,coalFuel:1,coalWatts:5,detritivorePercent:100,compostBiome:1.2,parasiteSoldiers:2,
        foodConsumptionMultiplier:1,fursBiome:1,geminiMultiplier:1,smelterWoodCost:1,smelterCoalCost:1,shrineMetal:1,lumberBiome:1,stoneBiome:1,copperBiome:1,ironBiome:1,refinery:0,
        oilProduction:.5,templeCount:0,shrineTax:1,craftWorkers,craftRatio:Object.fromEntries(Object.keys(craftWorkers).map(k=>[k,1.3])),craftSpeed:1,craftCostFactor:1};
    return {g,c};
}
let {g,c}=fixture();
const saved=JSON.stringify({g,c}),model=compileFungalEconomy(g,c);
assert.equal(model.ok,true,model.reason);assert.equal(model.completeOperations,false);assert.equal(model.completeState,false);
assert.equal(JSON.stringify({g,c}),saved);
const ids=model.operations.map(o=>o.id);
assert.deepEqual(ids,['Coal','Coal','Coal','Lumber','Food','Furs','Knowledge','Stone','Cement','Lumber','Coal','Oil','Iron','Coal','Steel','Lumber','Stone','Aluminium','Copper','Iron','Coal','Oil','Money','Lumber','Plywood','Cement','Brick','Iron','Wrought_Iron','Aluminium','Sheet_Metal']);
const plan=planGuardedResourceWindow({resources:model.resources,operations:model.operations,guards:model.guards,ticks:115200,frozenInputs:true,completeOperations:true});
assert.ok(plan.ok,plan.reason);assert.ok(plan.processed>1);
function reference(resources,ops,guards,ticks){
    let a=Object.fromEntries(Object.entries(resources).map(([k,v])=>[k,v.amount])),n=0;
    for(;n<ticks;n++){
        const s={...a},temp=Object.fromEntries(Object.entries(resources).map(([k,v])=>[k,v.max>0?v.max+a[k]:v.max]));
        let fail=false;
        for(let i=0;i<=ops.length;i++){
            if(guards.some(q=>q.before===i&&s[q.id]<q.min)){fail=true;break;}
            if(i===ops.length)break;
            const {id,delta}=ops[i];let next=s[id]+delta;
            if(temp[id]>=0&&next>temp[id])next=temp[id];else if(next<0){fail=true;break;}
            s[id]=next;if(delta<0&&temp[id]>=0)temp[id]=Math.max(0,temp[id]+delta);
        }
        if(fail)break;
        a=Object.fromEntries(Object.entries(resources).map(([k,v])=>[k,v.max>=0?Math.min(s[k],v.max):s[k]]));
    }
    return {processed:n,amounts:a};
}
assert.deepEqual(model.oneTick,reference(model.resources,model.operations,model.guards,1).amounts);
const expected=reference(model.resources,model.operations,model.guards,115200);
assert.equal(plan.processed,expected.processed);assert.deepEqual(plan.amounts,expected.amounts);
let seed=14453;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
for(let i=0;i<1000;i++){
    const {g,c}=fixture();for(const id of Object.keys(g.resource))if(id!=='sporgar')g.resource[id].amount=rand()*1000;
    c.globalMultiplier=.7+rand()*.6;c.armyHunting=10+rand()*40;
    const m=compileFungalEconomy(g,c);
    if(!m.ok)continue;
    const ticks=1+Math.floor(rand()*400);
    const p=planGuardedResourceWindow({resources:m.resources,operations:m.operations,guards:m.guards,ticks,frozenInputs:true,completeOperations:true});
    const expected=reference(m.resources,m.operations,m.guards,ticks);
    assert.ok(p.ok,p.reason);assert.equal(p.processed,expected.processed);assert.deepEqual(p.amounts,expected.amounts);
}
const b=new DataView(new ArrayBuffer(8));
for(let i=0;i<10000;i++){
    const u=(.0001+rand()*1000),n=1+Math.floor(rand()*10000),min=fullVolumeMinimum(u,n);
    assert.ok(min!==null);assert.ok(Math.floor(min/u)>=n);
    b.setFloat64(0,min);b.setBigUint64(0,b.getBigUint64(0)-1n);
    assert.ok(Math.floor(b.getFloat64(0)/u)<n);
}
assert.equal(compileFungalEconomy(g,{...c,powerAllocationCertified:false}).ok,false);
assert.equal(compileFungalEconomy(g,{...c,frozenInputs:false}).ok,false);
g.resource.Lumber.amount=0;assert.equal(compileFungalEconomy(g,c).ok,false);
console.log('Source-ordered fungal production: native operation ordering, synthetic joint economy prefix, 1000 randomized cases, 10000 exact foundry thresholds passed. Partial state only.');
