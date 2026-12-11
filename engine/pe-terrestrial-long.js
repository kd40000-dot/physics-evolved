/* SPDX-License-Identifier: MPL-2.0 */
// Restricted ordinary long-loop domains. The caller supplies the extracted
// native calendar transition and an isolated deterministic random address
// function. This is a statistical projection, NOT replay of Math.random.
// State is returned as detached field projections, never committed here.
import {ordinaryWeatherMorale} from './pe-terrestrial.js';
import {planMarketInterval} from './pe-terrestrial-market.js';
import {sampleCountdownEvent} from './pe-offline.js';
const count=x=>Number.isSafeInteger(x)&&x>=0;
const unit=x=>Number.isFinite(x)&&x>=0&&x<1;
const warmonger=(a,b)=>a+b>2?-Math.round(Math.log2(a+b)):0;
function mood(p){return p?1+(p.event>0?1:0)+Math.sign(p.pet)*(p.type==='cat'?2:1):0;}
export function planOrdinaryLongRegime(g,{ticks,phase,long=20,context,calendarDay,randomAt,schedules={},maxDays=100000}={}){
    const fail=reason=>({ok:false,processed:0,reason,completeState:false,liveEligible:false});
    if(context?.ordinaryFungalMechanics!==true||context?.frozenInputs!==true||
        !count(ticks)||ticks<1||!count(phase)||long!==20||phase>=long||!count(phase+ticks)||
        !count(maxDays)||typeof calendarDay!=='function'||typeof randomAt!=='function'||
        g?.race?.species!=='sporgar'||g.race.seeded||!g.city?.calendar||!g.stats||!g.civic?.garrison)
        return fail('uncertified-long-regime');
    const {city,race,stats,civic}=g,cal=city.calendar,army=civic.garrison;
    if(!count(stats.days)||!count(stats.tdays)||!count(cal.day)||cal.day<1||
        !count(cal.year)||!count(cal.orbit)||cal.orbit<6||cal.day>cal.orbit||
        ![city.sun,city.hot,city.cold,cal.moon,army.fatigue,army.protest,army.m_use??0].every(count)||
        cal.moon>27||army.wounded||race.deterioration||race.mutation||race.gene_fortify||
        civic.homeless||!Array.isArray(city.ptrait)||city.ptrait.length||city.firestorm||
        stats.matrix>0||stats.retire>0||civic.govern?.rev||civic.govern?.fr)
        return fail('unsupported-long-state');
    const n=Math.floor((phase+ticks)/long);
    if(n>maxDays)return fail('long-work-budget');
    if(!count(stats.days+n)||!count(stats.days+stats.tdays+n))return fail('calendar-overflow');
    const beforeWeather=ordinaryWeatherMorale(cal);
    if(!beforeWeather)return fail('invalid-weather');
    const originalPet=race.pet?{...race.pet}:null;
    if(originalPet&&(!count(originalPet.event)||!Number.isSafeInteger(originalPet.pet)||!['cat','dog'].includes(originalPet.type)))return fail('invalid-pet');
    const beforeMood=mood(originalPet),beforeWar=warmonger(army.fatigue,army.protest);
    const eventSchedule={};
    try{
        for(const [id,event] of [['major',g.event],['minor',g.m_event]]){
            if(!event||!count(event.t))return fail('invalid-event-countdown:'+id);
            const old=schedules[id];
            const valid=old?.countdown===event.t&&count(old.check)&&old.check>=1&&old.check<=Math.max(1,event.t);
            const check=valid?old.check:sampleCountdownEvent(event.t,randomAt(id,stats.days,0));
            if(check===null)return fail('invalid-event-random:'+id);
            eventSchedule[id]={countdown:event.t,check};
        }
        let state={city:{calendar:{...cal},biome:city.biome,ptrait:[...city.ptrait],sun:city.sun,hot:city.hot,cold:city.cold},
            race:{...race},stats:{days:stats.days}};
        let fatigue=army.fatigue,protest=army.protest,merc=army.m_use??0,pet=originalPet,completed=0,events=[];
        const draw=(domain,day,i)=>{const u=randomAt(domain,day,i);if(!unit(u))throw Error('invalid-long-random');return u;};
        // Most days need only one cheap weather check. We stop BEFORE any
        // change to a production factor, native event, or side-effect boundary.
        for(let d=1;d<=n;d++){
            const day=stats.days+d;
            const candidate={city:{...state.city,calendar:{...state.city.calendar}},race:{...state.race},stats:{...state.stats}};
            let drawIndex=0;
            calendarDay(candidate,{orbitLength:()=>candidate.city.calendar.orbit,random:(min,max)=>Math.floor(draw('weather',day,drawIndex++)*(max-min))+min,darkness:()=>0});
            const f=Math.max(0,fatigue-1),p=Math.max(0,protest-1);
            const nextPet=pet?{...pet,event:Math.max(0,pet.event-1),pet:Math.sign(pet.pet)*Math.max(0,Math.abs(pet.pet)-1)||0}:null;
            const weather=ordinaryWeatherMorale(candidate.city.calendar);
            if(!weather||weather.season!==beforeWeather.season||weather.weather!==beforeWeather.weather)
                events.push({domain:'weather-morale',day,calendar:{...candidate.city.calendar}});
            if(warmonger(f,p)!==beforeWar)events.push({domain:'military-morale',day});
            if(mood(nextPet)!==beforeMood)events.push({domain:'pet-morale',day});
            if(candidate.stats.days>10000000)events.push({domain:'deterioration',day});
            if((candidate.stats.days+stats.tdays)%100000===99999)events.push({domain:'backup-warning',day});
            // Major before minor in native order. Effects and seeded event
            // pool selection remain native; no sampled event is executed here.
            for(const id of ['major','minor'])if(eventSchedule[id].check===d)events.push({domain:id+'-event',day});
            if(events.length)break;
            if(merc>0){const bound=g.tech.mercs>=2?3:4;if(Math.floor(draw('mercenary',day,0)*bound)===0)merc--;}
            state=candidate;fatigue=f;protest=p;pet=nextPet;completed=d;
        }
        const market=planMarketInterval(g,completed,{randomAt:(id,index,kind)=>randomAt('market:'+id,index,kind),
            offsets:schedules.market??{},frozenInputs:true,noMarketDependencies:context.noMarketDependencies===true});
        if(!market.ok)return fail(market.reason);
        for(const id of ['major','minor']){
            eventSchedule[id]={countdown:eventSchedule[id].countdown-completed,check:eventSchedule[id].check-completed};
        }
        const safeTicks=completed===n?ticks:long-phase+completed*long-1;
        return {ok:true,processed:safeTicks,safeTicks,days:completed,events,calendar:state.city.calendar,
            sun:state.city.sun,hot:state.city.hot,cold:state.city.cold,statsDays:state.stats.days,
            army:{fatigue,protest,m_use:merc},pet,marketValues:market.values,
            schedules:{...eventSchedule,market:market.nextOffsets},approximateRandom:true,
            completeState:false,liveEligible:false};
    }catch(error){return fail(String(error.message||error));}
}
