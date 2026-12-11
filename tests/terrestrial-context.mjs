import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const load=p=>readFileSync(new URL('../engine/'+p,import.meta.url),'utf8');
const terrain=mod(load('pe-terrestrial.js')),industry=mod(load('pe-terrestrial-industry.js'));
const {resolveOrdinarySporgarContext}=await import(mod(load('pe-terrestrial-context.js').replace('./pe-terrestrial.js',terrain).replace('./pe-terrestrial-industry.js',industry)));
const {compileFungalEconomy}=await import(mod(load('pe-terrestrial-economy.js').replace('./pe-terrestrial.js',terrain).replace('./pe-terrestrial-industry.js',industry)));
const native=p=>execFileSync('git',['show','HEAD:src/'+p],{cwd:new URL('../upstream/',import.meta.url),encoding:'utf8',maxBuffer:4*1024*1024});
const jobsSource=native('jobs.js'),resourcesSource=native('resources.js'),main=native('main.js'),civicsSource=native('civics.js');
const jobStart=jobsSource.indexOf('export const job_desc = {'),jobEnd=jobsSource.indexOf('// Sets up jobs in civics tab',jobStart);
const jobNames=[...jobsSource.slice(jobStart,jobEnd).matchAll(/^    (\w+)(?:: function\(|\()/gm)].map(x=>x[1]);
assert.equal(jobNames.length,29);
const craftStart=resourcesSource.indexOf('export const craftingRatio = (function(){'),craftEnd=resourcesSource.indexOf('export function initResourceTabs',craftStart);
assert.ok(craftStart>=0&&craftEnd>craftStart);
const craftSource=resourcesSource.slice(craftStart,craftEnd).replace('export const','const');
const govStart=civicsSource.indexOf('    democracy(){'),govEnd=civicsSource.indexOf('    oligarchy(){',govStart);
const govSource=civicsSource.slice(govStart,govEnd);
const stressStart=main.indexOf("        // Detect labor anomalies"),stressEnd=main.indexOf("        if (global.tech['broadcast']",stressStart);
assert.ok(stressStart>=0&&stressEnd>stressStart);
const moraleSource=main.slice(stressStart,stressEnd);
const env={astroSign:'sagittarius',summerEvent:false,frozenExternal:true};
function fixture(){
    const ids=['Food','Lumber','Stone','Money','Knowledge','Furs','Copper','Iron','Aluminium','Cement','Coal','Oil','Steel','Plywood','Brick','Wrought_Iron','Sheet_Metal','sporgar'];
    const resource=Object.fromEntries(ids.map(id=>[id,{amount:1000,max:10000,display:true}]));
    for(const id of ['Plywood','Brick','Wrought_Iron','Sheet_Metal'])resource[id].max=-1;
    const assignments={unemployed:2,lumberjack:12,quarry_worker:10,miner:8,coal_miner:8,craftsman:4,cement_worker:3,entertainer:6,professor:8,scientist:6,banker:1};
    const stress={miner:4,coal_miner:4,entertainer:10,professor:6,banker:6,priest:3,crew:4};
    const civic=Object.fromEntries(jobNames.map(k=>[k,{workers:assignments[k]||0,assigned:assignments[k]||0,max:50,display:k in assignments,impact:1,stress:stress[k]||5}]));
    const pop=Object.values(assignments).reduce((a,b)=>a+b,0);resource.sporgar={amount:pop,max:pop,display:true};
    Object.assign(civic,{homeless:0,d_job:'unemployed',garrison:{workers:8,max:8,wounded:0,crew:0,protest:0,fatigue:0},taxes:{tax_rate:20},govern:{type:'democracy'},foreign:{gov0:{},gov1:{},gov2:{}}});
    const city={calendar:{year:3,season:1,weather:0,temp:2,wind:1},biome:'grassland',ptrait:[],geology:{},morale:{},compost:{count:24,on:24},coal_power:{count:3,on:3},wardenclyffe:{count:4,on:4},apartment:{count:2,on:2},
        cement_plant:{count:4,on:0},smelter:{count:4,cap:4,Wood:2,Coal:2,Iron:3,Steel:1,Oil:0,Star:0,Inferno:0,Iridium:0},sawmill:{count:8,on:0},lumber_yard:{count:8},rock_quarry:{count:8,on:0},metal_refinery:{count:3,on:0},mine:{count:8,on:0},coal_mine:{count:8,on:0},oil_well:{count:1},library:{count:8},amphitheatre:{count:6},foundry:{count:4,Plywood:1,Brick:1,Wrought_Iron:1,Sheet_Metal:1}};
    const tech={currency:1,compost:4,primitive:3,cement:3,smelting:2,axe:4,saw:2,hammer:3,explosives:2,alumina:1,pickaxe:3,banking:2,foundry:5,military:3,theatre:3,high_tech:3,oil:1};
    return {race:{species:'sporgar',maintype:'fungi',universe:'standard',gods:'none',old_gods:'none',detritivore:1,parasite:1,spongy:1,infectious:1,pet:{type:'dog',event:0,pet:0}},resource,civic,city,tech,genes:{},blood:{},prestige:{Plasmid:{count:0}},stats:{achieve:{},feat:{}},power:['city:wardenclyffe','city:apartment','spc_moon:moon_base'],settings:{lowPowerBalance:false},space:{},portal:{},tauceti:{},interstellar:{},eden:{},galaxy:{}};
}
let g=fixture();let prior=JSON.stringify(g),p=resolveOrdinarySporgarContext(g,env);
assert.ok(p.ok,p.reason);assert.equal(JSON.stringify(g),prior);assert.equal(p.completeState,false);
assert.equal(p.context.coalFuel,.35);assert.deepEqual(p.context.powered,{wardenclyffe:4,apartment:2});
assert.equal(p.context.armyHunting,8*3*.95);
assert.equal(p.context.detritivorePercent,80);assert.equal(p.context.refinery,18);
assert.equal(p.context.smelterCoalCost,.25);
assert.equal(p.context.craftRatio.Plywood,1+4*.05+8*.02);
const compiled=compileFungalEconomy(g,p.context);assert.ok(compiled.ok,compiled.reason);
assert.equal(compiled.completeState,false);
let seed=18791;const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
for(let i=0;i<2000;i++){
    const g=fixture();g.tech.foundry=1+rand(5);g.tech.high_tech=rand(4);g.tech.theatre=rand(4);
    g.city.foundry.count=4+rand(40);g.city.sawmill.count=rand(40);
    g.city.calendar={year:rand(20),season:rand(4),weather:rand(3),temp:rand(3),wind:rand(3)};
    g.civic.taxes.tax_rate=rand(60);g.civic.garrison.protest=rand(15);g.civic.garrison.fatigue=rand(15);
    const astroSign=['sagittarius','gemini','leo','aries'][rand(4)];
    const p=resolveOrdinarySporgarContext(g,{...env,astroSign});assert.ok(p.ok,p.reason);
    const clone=structuredClone(g);
    const effects=new Function('global','govActive','return ({'+govSource+'}).democracy();')(clone,()=>0);
    const moraleReference=new Function('global','job_desc','total','stress','morale','workerScale','astroSign','astroVal','govEffect','traits','planetTraits',moraleSource+'\nreturn {stress,entertainment};');
    const beforeStress=-clone.civic.garrison.max/2;
    const expected=moraleReference(clone,Object.fromEntries(jobNames.map(k=>[k,true])),0,beforeStress,100,x=>x,astroSign,()=>[5],{democracy:()=>effects},{},{});
    assert.equal(p.morale.entertainment,expected.entertainment);
    assert.equal(p.morale.stress,+expected.stress.toFixed(1));
    const nativeCraft=new Function('global','loc','highPopAdjust','p_on','support_on','faithBonus','plasmidBonus','calc_mastery',craftSource+'\nreturn craftingRatio;')(g,x=>x,x=>x,{},{},()=>0,()=>0,()=>0);
    nativeCraft('','',true);
    for(const id of ['Plywood','Brick','Wrought_Iron','Sheet_Metal'])assert.equal(p.context.craftRatio[id],nativeCraft(id,'auto').multiplier);
}
for(const mutate of [g=>g.race.ravenous=1,g=>g.tech.science=6,g=>g.city.farm={count:1},g=>g.city.apartment.on=20,g=>g.resource.sporgar.amount--,g=>g.civic.miner.assigned++,g=>g.genes.crafty=1]){
    const g=fixture();mutate(g);assert.equal(resolveOrdinarySporgarContext(g,env).ok,false);
}
assert.equal(resolveOrdinarySporgarContext(fixture(),{...env,summerEvent:true}).ok,false);
console.log('Saved-state factor resolver: 2000 native morale and crafting comparisons, power allocation, fail-closed eligibility and joint production passed');

const contextURL=mod(load('pe-terrestrial-context.js').replace('./pe-terrestrial.js',terrain).replace('./pe-terrestrial-industry.js',industry));
const economyURL=mod(load('pe-terrestrial-economy.js').replace('./pe-terrestrial.js',terrain).replace('./pe-terrestrial-industry.js',industry));
const solverURL=mod(load('pe-resource-solver.js'));
const windowURL=mod(load('pe-terrestrial-window.js').replace('./pe-terrestrial.js',terrain).replace('./pe-resource-solver.js',solverURL));
const timerURL=mod(load('pe-terrestrial-timers.js'));
const {projectOrdinarySporgar}=await import(mod(load('pe-terrestrial-projection.js')
    .replace('./pe-terrestrial-context.js',contextURL).replace('./pe-terrestrial-economy.js',economyURL)
    .replace('./pe-terrestrial-window.js',windowURL).replace('./pe-terrestrial-timers.js',timerURL)));
function projectionFixture(){
    const g=fixture();
    for(const f of Object.values(g.civic.foreign))Object.assign(f,{trn:0,sab:0});
    for(const r of Object.values(g.resource))Object.assign(r,{delta:0,rate:1,diff:0});
    return g;
}
{
    const g=projectionFixture(),before=JSON.stringify(g);
    const p=projectOrdinarySporgar(g,{...env,ticks:115200,phase:0});
    assert.ok(p.ok,p.reason);assert.equal(p.processed,3);assert.equal(p.phase,3);
    assert.equal(p.completeState,false);assert.equal(p.liveEligible,false);assert.equal(JSON.stringify(g),before);
    assert.ok(p.missingCoverage.includes('mid-loop-capacity-and-workforce-reconciliation'));
    assert.equal(projectOrdinarySporgar(g,{...env,ticks:100,phase:3}).reason,'native-boundary');
    assert.equal(projectOrdinarySporgar(g,{...env,ticks:100,phase:0,midStateCertificate:{ok:true,safeTicks:100}}).reason,'uncertified-mid-loop');
}
for(let i=0;i<1000;i++){
    const g=projectionFixture(),phase=rand(20),ticks=1+rand(100),cert={ok:true,safeTicks:ticks,sourceDerived:true,noOtherStateWrites:true};
    g.civic.foreign.gov0.trn=1+rand(10);g.civic.foreign.gov2.sab=1+rand(10);
    const before=JSON.stringify(g),m=compileFungalEconomy(g,resolveOrdinarySporgarContext(g,env).context);
    assert.ok(m.ok,m.reason);
    const p=projectOrdinarySporgar(g,{...env,ticks,phase,midStateCertificate:cert});
    const expected=Math.min(ticks,20-phase-1,4-phase%4+(g.civic.foreign.gov0.trn-1)*4-1,4-phase%4+(g.civic.foreign.gov2.sab-1)*4-1);
    assert.equal(p.processed,expected);assert.equal(p.ok,expected>0);
    if(p.ok){
        let stock=Object.fromEntries(Object.entries(m.resources).map(([id,r])=>[id,r.amount]));
        for(let n=0;n<expected;n++){
            const tmp=Object.fromEntries(Object.entries(m.resources).map(([id,r])=>[id,r.max>0?r.max+stock[id]:r.max]));
            for(const {id,delta} of m.operations){let v=stock[id]+delta;if(tmp[id]>=0&&v>tmp[id])v=tmp[id];stock[id]=v;if(delta<0&&tmp[id]>=0)tmp[id]=Math.max(0,tmp[id]+delta);}
            for(const [id,r] of Object.entries(m.resources))if(r.max>=0)stock[id]=Math.min(stock[id],r.max);
        }
        assert.deepEqual(Object.fromEntries(Object.keys(stock).map(id=>[id,p.projectedState.resource[id].amount])),stock);
        const midCount=Math.floor((phase+expected)/4)-Math.floor(phase/4);
        assert.equal(p.projectedState.civic.foreign.gov0.trn,g.civic.foreign.gov0.trn-midCount);
        assert.equal(p.projectedState.civic.foreign.gov2.sab,g.civic.foreign.gov2.sab-midCount);
        assert.equal(p.phase,(phase+expected)%20);assert.equal(p.liveEligible,false);
    }
    assert.equal(JSON.stringify(g),before);
}
console.log('Detached civilization state projection: 1000 coupled stock and timer horizons, native periodic boundaries, immutability and explicit non-live coverage passed');
