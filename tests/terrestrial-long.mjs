import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const load=p=>readFileSync(new URL('../engine/'+p,import.meta.url),'utf8');
const terrain=mod(load('pe-terrestrial.js')),market=mod(load('pe-terrestrial-market.js'));
const solver=mod(load('pe-resource-solver.js')),offline=mod(load('pe-offline.js').replace('./pe-resource-solver.js',solver));
const {planOrdinaryLongRegime}=await import(mod(load('pe-terrestrial-long.js').replace('./pe-terrestrial.js',terrain).replace('./pe-terrestrial-market.js',market).replace('./pe-offline.js',offline)));
const native=execFileSync('git',['show','HEAD:src/main.js'],{cwd:new URL('../upstream/',import.meta.url),encoding:'utf8',maxBuffer:4*1024*1024});
const start=native.indexOf('        if (global.city.calendar.day > 0){',native.indexOf('function longLoop(){'));
const end=native.indexOf("\n        if (!global.race['cataclysm'] && !global.race['orbit_decayed'] && !global.race['lone_survivor'] && !global.race['vax'])",start);
assert.ok(start>0&&end>start);
const body=native.slice(start,end).replace('            setWeather();','            return true;').replaceAll('global.','g.').replaceAll('Math.rand(','random(').replace('traits.darkness.vars()[0]','darkness()');
const calendarDay=new Function('g','{orbitLength,random,darkness}',body+'\nreturn false;');
let seed=1643,scheduleSeed=1643;
const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
function randomAt(domain,day,index){
    let h=2166136261;
    for(const c of domain+'|'+day+'|'+index+'|'+scheduleSeed)h=Math.imul(h^c.charCodeAt(0),16777619);
    h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16;
    return (h>>>0)/4294967296;
}
const opts={calendarDay,randomAt,context:{ordinaryFungalMechanics:true,frozenInputs:true,noMarketDependencies:true}};
function fixture(){
    return {race:{species:'sporgar',seeded:false,mutation:0,deterioration:0,gene_fortify:0,pet:{type:'cat',event:rnd(40),pet:rnd(81)-40}},
        city:{biome:'grassland',ptrait:[],sun:0,hot:0,cold:0,calendar:{day:1+rnd(120),year:2,orbit:120,season:1,temp:rnd(3),weather:rnd(3),wind:rnd(2),moon:rnd(28)}},
        stats:{days:200+ rnd(1000),tdays:0},civic:{homeless:0,govern:{rev:0,fr:0},garrison:{fatigue:rnd(40),protest:rnd(40),m_use:rnd(20),wounded:0}},
        tech:{currency:2,mercs:1,high_tech:2},resource:{Copper:{display:true,value:25,trade:0},Food:{display:true,value:5,trade:0},Alloy:{display:false}},
        event:{t:1+rnd(200),l:false},m_event:{t:1+rnd(200),l:false}};
}
const weatherKey=c=>{
    const season=c.season===0&&c.year>0?5:c.season===3?-5:0;
    let weather=0;if(c.weather===0&&c.temp>0)weather=c.wind===1?-5:-2;
    else if(c.weather===2&&(c.wind===0&&c.temp<2||c.wind===1&&c.temp===2))weather=2;
    return [season,weather].join(',');
};
const war=a=>a.fatigue+a.protest>2?-Math.round(Math.log2(a.fatigue+a.protest)):0;
const petKey=p=>[p.event>0,Math.sign(p.pet)].join(',');
function reference(g,ticks,phase){
    const c=structuredClone(g),key=weatherKey(c.city.calendar),w=war(c.civic.garrison),p=petKey(c.race.pet);
    const major=Math.floor(randomAt('major',g.stats.days,0)*g.event.t)+1,minor=Math.floor(randomAt('minor',g.stats.days,0)*g.m_event.t)+1;
    let days=0;
    for(let i=1;i<=Math.floor((phase+ticks)/20);i++){
        const next=structuredClone(c),day=g.stats.days+i;
        let j=0;
        calendarDay(next,{orbitLength:()=>next.city.calendar.orbit,random:(min,max)=>Math.floor(randomAt('weather',day,j++)*(max-min))+min,darkness:()=>0});
        const army=next.civic.garrison,pet=next.race.pet;
        army.fatigue=Math.max(0,army.fatigue-1);army.protest=Math.max(0,army.protest-1);
        pet.event=Math.max(0,pet.event-1);pet.pet=pet.pet>0?pet.pet-1:pet.pet<0?pet.pet+1:0;
        if(weatherKey(next.city.calendar)!==key||war(army)!==w||petKey(pet)!==p||i===major||i===minor)
            return {days,state:c,processed:20-phase+days*20-1};
        if(army.m_use>0&&Math.floor(randomAt('mercenary',day,0)*4)===0)army.m_use--;
        Object.assign(c,next);days++;
    }
    return {days,state:c,processed:ticks};
}
for(let i=0;i<2000;i++){
    const g=fixture(),ticks=1+rnd(3000),phase=rnd(20),before=JSON.stringify(g);
    // Set actual season consistent with the day to avoid an artificial
    // invalid start, and retain a reproducible keyed random schedule.
    g.city.calendar.season=Math.floor((g.city.calendar.day-1)/30);
    scheduleSeed=seed;const snapshot=JSON.stringify(g),p=planOrdinaryLongRegime(g,{...opts,ticks,phase});
    assert.ok(p.ok,p.reason);const expected=reference(g,ticks,phase);
    assert.equal(p.processed,expected.processed);assert.equal(p.days,expected.days);
    assert.deepEqual(p.calendar,expected.state.city.calendar);
    assert.deepEqual(p.pet,expected.state.race.pet);
    assert.deepEqual(p.army,Object.fromEntries(['fatigue','protest','m_use'].map(k=>[k,expected.state.civic.garrison[k]])));
    assert.equal(p.statsDays,expected.state.stats.days);
    assert.equal(JSON.stringify(g),snapshot);
    if(p.processed>0){
        const split=rnd(p.processed+1);
        if(split>0){
            const a=planOrdinaryLongRegime(g,{...opts,ticks:split,phase});
            const next=structuredClone(g);Object.assign(next.city,{calendar:a.calendar,sun:a.sun,hot:a.hot,cold:a.cold});
            next.stats.days=a.statsDays;Object.assign(next.civic.garrison,a.army);next.race.pet=a.pet;
            next.event.t=a.schedules.major.countdown;next.m_event.t=a.schedules.minor.countdown;
            for(const [id,value] of Object.entries(a.marketValues))next.resource[id].value=value;
            const remaining=p.processed-split;
            if(remaining>0){
                const b=planOrdinaryLongRegime(next,{...opts,ticks:remaining,phase:(phase+split)%20,schedules:a.schedules});
                assert.ok(b.ok,b.reason);assert.equal(b.processed,remaining);
                assert.deepEqual(b.calendar,p.calendar);assert.deepEqual(b.army,p.army);assert.deepEqual(b.pet,p.pet);
                assert.deepEqual(b.marketValues,p.marketValues);assert.deepEqual(b.schedules,p.schedules);
            }
        }
    }
}
const g=fixture();g.event.t=1;g.m_event.t=1;
const p=planOrdinaryLongRegime(g,{...opts,ticks:1000,phase:0});
assert.equal(p.processed,19);assert.deepEqual(p.events.filter(x=>x.domain.endsWith('-event')).map(x=>x.domain),['major-event','minor-event']);
assert.equal(p.liveEligible,false);
console.log('Terrestrial long horizon: 2000 native-calendar paths, military and pet countdowns, split-prefix preservation, simultaneous major/minor boundary passed');
