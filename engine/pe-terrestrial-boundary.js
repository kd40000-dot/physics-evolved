/* SPDX-License-Identifier: MPL-2.0 */
// Detached handoff of the random choices at an ordinary native long-loop
// boundary. The prefix has conditioned on these choices, so calling the
// native random trigger again would bias the simulation. Native effects,
// not this planner, must own the resulting state changes.
import {planMarketInterval,MARKET_BASE} from './pe-terrestrial-market.js';
const count=x=>Number.isSafeInteger(x)&&x>=0;
const unit=x=>Number.isFinite(x)&&x>=0&&x<1;
const clone=x=>JSON.parse(JSON.stringify(x));
export function prepareNativeLongBoundary(g,{phase,context,calendarDay,randomAt,schedules}={}){
    const fail=reason=>({ok:false,reason,liveEligible:false});
    if(phase!==19||context?.ordinaryFungalMechanics!==true||context?.frozenInputs!==true||
        context?.noMarketDependencies!==true||typeof calendarDay!=='function'||typeof randomAt!=='function'||
        !schedules||g?.race?.species!=='sporgar'||g.race.seeded||!count(g.stats?.days)||
        !count(g.stats.days+1)||!g.city?.calendar||!g.civic?.garrison)
        return fail('uncertified-native-long-boundary');
    try{
        const day=g.stats.days+1,decisions={major:null,minor:null,market:{},weather:[],mercenary:null};
        const draw=(domain,i,kind)=>{const u=randomAt(domain,i,kind);if(!unit(u))throw Error('invalid-boundary-random:'+domain);return u;};
        const nextSchedules={};
        for(const [id,event] of [['major',g.event],['minor',g.m_event]]){
            const s=schedules[id];
            if(!event||!count(event.t)||s?.countdown!==event.t||!count(s.check)||s.check<1||
                s.check>Math.max(1,event.t))return fail('invalid-boundary-schedule:'+id);
            decisions[id]={countdown:event.t,trigger:s.check===1};
            // Actual native reset and event effects own the next countdown.
            // Keep a still-pending schedule only if the native counter
            // subsequently equals its expected decrement.
            nextSchedules[id]=s.check===1?null:{countdown:s.countdown-1,check:s.check-1};
        }
        const calendar=clone({city:g.city,race:g.race,stats:{days:g.stats.days}});
        let index=0;
        calendarDay(calendar,{orbitLength:()=>calendar.city.calendar.orbit,darkness:()=>0,
            random:(min,max)=>{
                if(!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min>max)throw Error('invalid-weather-bounds');
                const value=Math.floor(draw('weather',day,index++)*(max-min))+min;
                decisions.weather.push({min,max,value});return value;
            }});
        const market=planMarketInterval(g,1,{randomAt:(id,i,kind)=>draw('market:'+id,i,kind),
            offsets:schedules.market??{},frozenInputs:true,noMarketDependencies:true});
        if(!market.ok)return fail(market.reason);
        const changed=new Set(market.changes.map(c=>c.id));
        if(g.tech.currency>=2){
            for(const id of Object.keys(MARKET_BASE)){
                if(!g.resource[id]?.display)continue;
                const prev=schedules.market?.[id]??{index:0,remaining:0};
                const trigger=changed.has(id);
                decisions.market[id]={trigger,...(trigger?{variance:Math.floor(draw('market:'+id,prev.index,'variance')*200)}:{})};
            }
        }
        nextSchedules.market=market.nextOffsets;
        if(g.civic.garrison.m_use>0){
            const max=g.tech.mercs>=2?3:4;
            decisions.mercenary={max,roll:Math.floor(draw('mercenary',day,0)*max)};
        }
        return {ok:true,day,decisions,nextSchedules,expected:{calendar:calendar.city.calendar,sun:calendar.city.sun,
            hot:calendar.city.hot,cold:calendar.city.cold,statsDays:calendar.stats.days,market:market.values},liveEligible:false};
    }catch(error){return fail(String(error.message||error));}
}
// Only keep schedules that are still valid after the real native action.
// An event may modify prices, expose resources, reset countdowns or change
// the eligible race. A caller must first re-certify the new context.
// Do not silently consume or invent random draws when the call sequence
// differs. This audit is designed for native-fragment/browser validation.
export function auditNativeLongBoundary(plan,g,{consumedWeather,consumedMarket,consumedMajor,consumedMinor,consumedMercenary}={}){
    const fail=reason=>({ok:false,reason});
    if(!plan?.ok||!g?.city||!g.stats||!g.resource)return fail('invalid-boundary-audit');
    const d=plan.decisions,e=plan.expected;
    if(consumedWeather!==d.weather.length||consumedMajor!==true||consumedMinor!==true||
        consumedMercenary!==Boolean(d.mercenary)||!Array.isArray(consumedMarket)||
        consumedMarket.join('|')!==Object.keys(d.market).join('|'))return fail('boundary-draw-sequence');
    // These are pre-event predictions. An event effect can legitimately
    // change them; caller must explicitly re-certify in that case.
    const differences=[];
    for(const k of Object.keys(e.calendar))if(!Object.is(e.calendar[k],g.city.calendar?.[k]))differences.push('calendar.'+k);
    for(const k of ['sun','hot','cold'])if(!Object.is(e[k],g.city[k]))differences.push('city.'+k);
    if(g.stats.days!==e.statsDays)differences.push('stats.days');
    for(const [id,value] of Object.entries(e.market))if(!Object.is(value,g.resource[id]?.value))differences.push('market.'+id);
    const schedules={market:plan.nextSchedules.market};
    for(const [id,event] of [['major',g.event],['minor',g.m_event]]){
        const s=plan.nextSchedules[id];
        if(s&&event?.t===s.countdown)schedules[id]=s;
        else if(s)differences.push(id+'-countdown');
    }
    if(differences.length)return {ok:false,reason:'boundary-state-change',differences};
    return {ok:true,schedules};
}

// A strict draw adapter for the native reference harness. This is not a
// global Math.random override: callers bind only the audited call sites.
// Refuse a changed bound, order or extra draw instead of silently resampling.
export function createNativeLongBoundaryDraws(plan){
    if(!plan?.ok)throw Error('invalid-boundary-plan');
    const d=plan.decisions,marketIds=Object.keys(d.market),consumedMarket=[];
    let weatherIndex=0,marketIndex=0,pendingVariance=null,major=false,minor=false,mercenary=false;
    const expect=(condition,reason)=>{if(!condition)throw Error('boundary-draw:'+reason);};
    return {
        weather(min,max){
            const q=d.weather[weatherIndex];
            expect(q&&q.min===min&&q.max===max,'weather');
            weatherIndex++;return q.value;
        },
        market(min,max){
            expect(min===0,'market-min');
            if(pendingVariance!==null){
                expect(max===200,'market-variance');
                const value=d.market[pendingVariance].variance;
                consumedMarket.push(pendingVariance);pendingVariance=null;marketIndex++;
                return value;
            }
            const id=marketIds[marketIndex],q=d.market[id];
            expect(q&&max===4,'market-trigger');
            if(q.trigger){pendingVariance=id;return 0;}
            consumedMarket.push(id);marketIndex++;return 1;
        },
        mercenary(min,max){
            expect(!mercenary&&d.mercenary&&min===0&&max===d.mercenary.max,'mercenary');
            mercenary=true;return d.mercenary.roll;
        },
        event(id,countdown){
            expect(id==='major'||id==='minor','event-id');
            expect(d[id].countdown===countdown,'event-countdown');
            if(id==='major'){expect(!major&&!minor,'major-order');major=true;}
            else{expect(major&&!minor,'minor-order');minor=true;}
            return d[id].trigger;
        },
        audit(g){
            expect(pendingVariance===null,'unconsumed-variance');
            return auditNativeLongBoundary(plan,g,{consumedWeather:weatherIndex,consumedMarket,
                consumedMajor:major,consumedMinor:minor,consumedMercenary:mercenary});
        }
    };
}
