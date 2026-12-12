/* SPDX-License-Identifier: MPL-2.0 */
// Concrete detached ordinary civilization projection. The modeled fields
// are written only into a cloned save. Full native-state parity has not
// yet been demonstrated; this module must never debit a live clock.
import {resolveOrdinarySporgarContext} from './pe-terrestrial-context.js';
import {compileFungalEconomy} from './pe-terrestrial-economy.js';
import {planGuardedResourceWindow} from './pe-terrestrial-window.js';
import {planTerrestrialTimers} from './pe-terrestrial-timers.js';
import {certifyCapacityFixedPoint} from './pe-terrestrial-capacity.js';
import {planOrdinaryLongRegime} from './pe-terrestrial-long.js';
import {projectCityAffordability} from './pe-terrestrial-affordability.js';
import {projectTerrestrialRuntime} from './pe-terrestrial-runtime.js';

export const SPORGAR_UNMODELED=Object.freeze([
    'mid-loop-capacity-and-workforce-reconciliation',
    'long-loop-calendar-weather-market-and-events',
    'native-unlock-and-queue-effects',
    'complete-native-bookkeeping-and-external-state'
]);

export const SPORGAR_REGIME_UNMODELED=Object.freeze([
    'mid-loop-affordability-presentation-and-remaining-side-effects',
    'native-event-completion-and-production-regime-transitions',
    'native-unlock-and-queue-effects',
    'complete-native-bookkeeping-and-external-state'
]);

export function projectOrdinarySporgar(g,{ticks,phase,astroSign,summerEvent,frozenExternal=false,mid=4,long=20,midStateCertificate=null,detachedRegime=null}={}){
    const fail=(reason,extra={})=>({ok:false,processed:0,reason,completeState:false,liveEligible:false,...extra});
    if(!Number.isSafeInteger(ticks)||ticks<1||!Number.isSafeInteger(phase)||phase<0||
        mid!==4||long!==20||phase>=long||!Number.isSafeInteger(phase+ticks))return fail('invalid-cadence');
    const resolved=resolveOrdinarySporgarContext(g,{astroSign,summerEvent,frozenExternal});
    if(!resolved.ok)return fail(resolved.reason);
    const model=compileFungalEconomy(g,resolved.context);
    if(!model.ok)return fail(model.reason);
    // Optional research-only longer regime. The capacity domain has an
    // internal source-derived fixed-point certificate; unmodeled mid/long
    // presentation, unlock, queue and bookkeeping fields remain explicit.
    // Neither this option nor an external mid certificate authorizes live
    // skipping. Default remains the strictly bounded native-loop planner.
    const horizons=[];
    let longPlan=null,projectLong=null;
    if(detachedRegime!==null){
        const capacity=certifyCapacityFixedPoint(g,resolved.context);
        if(!capacity.ok)return fail(capacity.reason);
        if(!Array.isArray(g.queue?.queue)||g.queue.queue.length||!Array.isArray(g.r_queue?.queue)||g.r_queue.queue.length||
            !g.settings?.showResearch)return fail('unmodeled-queue-or-unlock');
        const context={...resolved.context,noMarketDependencies:true};
        projectLong=n=>planOrdinaryLongRegime(g,{ticks:n,phase,long,context,
            calendarDay:detachedRegime.calendarDay,randomAt:detachedRegime.randomAt,schedules:detachedRegime.schedules??{}});
        longPlan=projectLong(ticks);
        if(!longPlan.ok)return fail(longPlan.reason);
        horizons.push({domain:'long-regime',safeTicks:longPlan.safeTicks,events:longPlan.events});
    }else{
        horizons.push({domain:'long-loop',safeTicks:long-phase-1});
        const midLimit=mid-phase%mid-1;
        if(midStateCertificate===null)horizons.push({domain:'mid-loop',safeTicks:midLimit});
        else{
            const c=midStateCertificate;
            if(c?.ok!==true||!Number.isSafeInteger(c.safeTicks)||c.safeTicks<0||c.safeTicks>ticks||
                c.sourceDerived!==true||c.noOtherStateWrites!==true)return fail('uncertified-mid-loop');
            horizons.push({domain:'mid-certificate',safeTicks:c.safeTicks});
        }
    }
    const timer=planTerrestrialTimers(g,ticks,phase,{mid,long,frozenInputs:true});
    if(!timer.ok)return fail(timer.reason);
    horizons.push({domain:'timers',safeTicks:timer.safeTicks,events:timer.events});
    let limit=Math.min(ticks,...horizons.map(h=>h.safeTicks));
    if(limit<1)return fail('native-boundary',{boundaries:horizons.filter(h=>h.safeTicks===limit)});
    const resources=planGuardedResourceWindow({resources:model.resources,operations:model.operations,guards:model.guards,
        ticks:limit,frozenInputs:true,completeOperations:true});
    if(!resources.ok)return fail(resources.reason);
    if(resources.processed<limit){limit=resources.processed;horizons.push({domain:'resource-guard',safeTicks:limit,reason:resources.reason});}
    // Re-evaluate the independent timer projection on the SAME committed
    // prefix, so no subsystem progresses past a resource boundary.
    const aligned=planTerrestrialTimers(g,limit,phase,{mid,long,frozenInputs:true});
    if(!aligned.ok||aligned.processed!==limit)return fail('timer-prefix-disagreement');
    if(projectLong){
        longPlan=projectLong(limit);
        if(!longPlan.ok||longPlan.processed!==limit)return fail('long-prefix-disagreement');
        if(aligned.pet&&(!longPlan.pet||aligned.pet.event!==longPlan.pet.event||aligned.pet.pet!==longPlan.pet.pet))
            return fail('pet-prefix-disagreement');
    }
    const state=structuredClone(g);
    for(const [id,amount] of Object.entries(resources.amounts))state.resource[id].amount=amount;
    for(const [id,v] of Object.entries(aligned.foreign))Object.assign(state.civic.foreign[id],v);
    if(aligned.pet)Object.assign(state.race.pet,aligned.pet);
    if(longPlan){
        Object.assign(state.city,{calendar:longPlan.calendar,sun:longPlan.sun,hot:longPlan.hot,cold:longPlan.cold});
        state.stats.days=longPlan.statsDays;
        Object.assign(state.civic.garrison,longPlan.army);
        state.event.t=longPlan.schedules.major.countdown;state.m_event.t=longPlan.schedules.minor.countdown;
        for(const [id,value] of Object.entries(longPlan.marketValues))state.resource[id].value=value;
    }
    // Known constant derived fields, independent of how many fast ticks
    // were projected. Rate accounting is safe only when each tracked
    // resource starts with a cleared delta (the native fast-loop invariant).
    const {morale,context}=resolved, d=model.derived;
    Object.assign(state.city.morale,{current:morale.current,potential:morale.potential,cap:morale.cap,
        stress:morale.stress,tax:morale.tax,warmonger:morale.warmonger,season:morale.season,weather:morale.weather,
        entertain:morale.entertainment,unemployed:morale.unemployed});
    state.city.power_total=d.supply;
    state.city.power=d.supply-Object.entries(context.powered).reduce((sum,[id,n])=>sum+n*(id==='wardenclyffe'?2:1),0);
    if(state.city.sawmill)state.city.sawmill.psaw=d.psaw;
    if(state.city.rock_quarry)state.city.rock_quarry.cnvay=d.quarryCnvay;
    if(state.city.cement_plant&&d.cementCnvay!==undefined)state.city.cement_plant.cnvay=d.cementCnvay;
    if(state.city.mine){state.city.mine.cpow=d.cpow;state.city.mine.ipow=d.ipow;}
    if(state.city.coal_mine&&d.coalCpow!==undefined)state.city.coal_mine.cpow=d.coalCpow;
    if(state.city.metal_refinery&&d.aluminium){
        state.city.metal_refinery.cnvay=d.aluminium.cnvay;
        if(state.city.rock_quarry)state.city.rock_quarry.almcvy=d.aluminium.cnvay;
        if(d.aluminium.pwr!==null)state.city.metal_refinery.pwr=d.aluminium.pwr;
    }
    const net={};
    for(const {id,delta} of model.operations)net[id]=(net[id]??0)+delta;
    for(const [id,delta] of Object.entries(net)){
        const before=g.resource[id],r=state.resource[id];
        if(before.delta===0&&(before.rate>0||before.rate===0&&before.max===-1)){
            r.diff=+(delta/.25).toFixed(2);r.delta=0;
        }
    }
    // The native affordability scan runs at mid cadence, not every fast
    // tick. Resolve stock at the LAST mid boundary of this exact prefix.
    // The optional native cost snapshot is research-only until the runtime
    // independently certifies every cost dependency and presentation effect.
    const affordability=detachedRegime?.affordability;
    const lastMid=limit-(phase+limit)%mid;
    if(affordability&&lastMid>0){
        const prefix=lastMid===limit?resources:planGuardedResourceWindow({
            resources:model.resources,operations:model.operations,guards:model.guards,
            ticks:lastMid,frozenInputs:true,completeOperations:true});
        if(!prefix.ok||prefix.processed!==lastMid)return fail('affordability-prefix-disagreement');
        const atMid=Object.fromEntries(Object.entries(state.resource).map(([id,r])=>[id,
            {...r,amount:Object.hasOwn(prefix.amounts,id)?prefix.amounts[id]:r.amount}]));
        const eta=projectCityAffordability({...affordability,resources:atMid});
        if(!eta.ok)return fail(eta.reason);
        for(const [id,fields] of Object.entries(eta.fields)){
            if(!state.city[id])return fail('unknown-affordability-building:'+id);
            Object.assign(state.city[id],fields);
        }
    }
    let runtimeProjection=null;
    if(detachedRegime?.runtime){
        const prior=limit===1?{ok:true,processed:0,amounts:{}}:planGuardedResourceWindow({
            resources:model.resources,operations:model.operations,guards:model.guards,
            ticks:limit-1,frozenInputs:true,completeOperations:true});
        if(!prior.ok||prior.processed!==limit-1)return fail('runtime-prefix-disagreement');
        runtimeProjection=projectTerrestrialRuntime({runtime:detachedRegime.runtime,
            resources:g.resource,preLastAmounts:prior.amounts,operations:model.operations,
            days:longPlan.days,moraleCap:morale.cap});
        if(!runtimeProjection.ok)return fail(runtimeProjection.reason);
    }
    // Return phase separately. A future clock transaction must own phase,
    // persistence and elapsed debit together with native final dispatch.
    return {ok:true,processed:limit,phase:(phase+limit)%long,projectedState:state,
        boundaries:horizons.filter(h=>h.safeTicks===limit),resourceWork:{probes:resources.projectionProbes,guardChecks:resources.guardChecks},
        ...(longPlan?{schedules:longPlan.schedules,projectedDays:longPlan.days,approximateRandom:true}:{}),
        ...(runtimeProjection?{projectedRuntime:runtimeProjection.runtime,completeRuntime:false}:{}),
        completeState:false,liveEligible:false,missingCoverage:[...(longPlan?SPORGAR_REGIME_UNMODELED:SPORGAR_UNMODELED)]};
}
