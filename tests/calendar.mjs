import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const source=readFileSync(new URL('../upstream/src/pe-calendar.js',import.meta.url),'utf8');
const {advanceCalendarDay,planCalendarInterval}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const upstream=execFileSync('git',['-C','upstream','show','HEAD:src/main.js'],{encoding:'utf8'});
const start=upstream.indexOf('        if (global.city.calendar.day > 0){',upstream.indexOf('function longLoop(){'));
const end=upstream.indexOf("\n        if (!global.race['cataclysm'] && !global.race['orbit_decayed'] && !global.race['lone_survivor'] && !global.race['vax'])",start);
assert.ok(start>0&&end>start);
const original=new Function('global','orbitLength','Math','traits','setWeather',upstream.slice(start,end));
function rng(seed){return (a,b)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+Math.floor(seed/4294967296*(b-a));};}
function fixture(biome,ptrait,race={}){
    return {city:{biome,ptrait,calendar:{orbit:101,day:98,year:3,season:3,moon:27,temp:1,weather:2,wind:0},sun:5,cold:0,hot:0},race:{species:'human',...race},stats:{days:500}};
}
function nativeDay(g,random){original(g,()=>g.city.calendar.orbit,Object.assign(Object.create(Math),{rand:random}),{darkness:{vars:()=>[2]}},()=>{});}
for(const biome of ['grassland','oceanic','swamp','tundra','taiga','desert','ashland','volcanic','hellscape','eden']){
    for(const ptr of [[],['elliptical','retrograde','stormy'],['permafrost']]){
        for(const race of [{},{rainbow:true,darkness:true},{cataclysm:true},{orbit_decayed:true}]){
            const g=fixture(biome,ptr,race),native=structuredClone(g),extracted=structuredClone(g);
            const a=rng(12345),b=rng(12345);
            for(let day=0;day<250;day++){
                nativeDay(native,a);
                assert.equal(advanceCalendarDay(extracted,{orbitLength:()=>extracted.city.calendar.orbit,random:b,darkness:()=>2}),true);
                assert.deepEqual(extracted,native);
            }
            const before=structuredClone(g);
            const plan=planCalendarInterval(g,250,{random:rng(12345),darkness:()=>2});
            assert.equal(plan.ok,true);
            assert.deepEqual(plan.calendar,native.city.calendar);
            assert.equal(plan.statsDays,native.stats.days);
            for(const k of ['sun','cold','hot'])assert.equal(plan[k],native.city[k]);
            assert.equal(plan.rainbowActive,native.race.rainbow_active);
            assert.deepEqual(g,before);
            assert.equal(plan.method,race.cataclysm||race.orbit_decayed?'fixed-environment':'daily-weather');
        }
    }
}
const fixed=fixture('desert',['retrograde'],{cataclysm:true});
const p=planCalendarInterval(fixed,5760);
assert.equal(p.ok,true);assert.equal(p.statsDays,6260);assert.equal(p.calendar.year,60);assert.equal(p.calendar.day,101);
assert.equal(p.calendar.moon,7);assert.equal(p.calendar.weather,-1);
const ordinary=fixture('grassland',[]);
assert.equal(planCalendarInterval(ordinary,100).ok,false);
assert.equal(planCalendarInterval(fixture('grassland',['kamikaze']),100,{random:rng(1)}).ok,false);
ordinary.city.calendar.day=0;
assert.equal(planCalendarInterval(ordinary,100).days,0);
assert.equal(advanceCalendarDay(ordinary,{orbitLength:()=>101,random:()=>{throw Error('must not roll');}}),false);
assert.equal(planCalendarInterval(fixed,-1).ok,false);
console.log('Calendar extraction parity: 30,000 daily transitions, isolated weather plans, fixed-environment bulk advancement, lunar and orbital boundaries passed');
