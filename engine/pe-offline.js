/* SPDX-License-Identifier: MPL-2.0 */
// Offline progression is a separate policy layer, not a faster live clock.
// Only a subsystem adapter with explicit coverage can consume an interval.
// Native fallback is mandatory until all affected state has an offline model.
import { compileIndependentResourceStep } from './pe-resource-solver.js';

export const OFFLINE_POLICY = Object.freeze({
    version: 7,
    resourceModel: 'fixed-ordered-operations',
    storage: 'native-per-tick',
    depletion: 'stop-before-failed-consumption',
    population: 'isolated-citizen-growth-and-detached-event-planner',
    calendar: 'isolated-day-transition-and-detached-interval-planner',
    industry: 'shared-foundry-and-fuel-checks-detached-fixed-industry-planner',
    queues: 'native-execution-detached-affordability-event-planner',
    military: 'native',
    randomEvents: 'native'
});

// Pure resource subsystem. Rates are requested deltas per native tick, not
// display diffs (which are rounded and hide dependent resource operations).
// The caller must bound the interval by the next rate-changing event.
export function planResourceInterval(resources, operations, ticks, eventLimit=ticks){
    if(!Number.isSafeInteger(ticks)||ticks<1||!Number.isSafeInteger(eventLimit)||eventLimit<1)
        return {ok:false,reason:'invalid-interval',processed:0};
    const limit=Math.min(ticks,eventLimit);
    try{
        const result=compileIndependentResourceStep(resources,operations).advance(limit);
        return {...result,ok:result.processed>0,requested:ticks,limit,
            boundary:result.processed<limit?'resource-boundary':limit<ticks?'event-boundary':'interval-end'};
    }catch(error){return {ok:false,reason:String(error.message||error),processed:0};}
}

// First production adapter: the audited RNA-only evolution state. No
// population, queues, industry, or random events are approximated here.
// Use the original native bookkeeping for the batch's final dispatcher call.
export function predictOfflineRna(resource,delta,ticks){
    if(!Number.isFinite(delta)||delta<0||!Number.isSafeInteger(ticks)||ticks<2)return null;
    const plan=planResourceInterval({RNA:{amount:resource.amount,max:resource.max}},[{id:'RNA',delta}],ticks);
    return plan.ok&&plan.processed===ticks?plan.amounts.RNA:null;
}

// An adapter's plan is pure and must cover every affected subsystem, or
// return zero/one to request native replay. Never retry after execution:
// a thrown execution may have mutated state, so the clock stops on error.
export function createOfflineProgression({run,planEvolution=()=>1,advanceCivilization=()=>null}){
    return {
        advance(available){
            if(!Number.isSafeInteger(available)||available<1)throw new RangeError('Invalid offline budget');
            const civilization=advanceCivilization(available);
            if(civilization?.ticks)return civilization;
            const proposed=planEvolution(available);
            const ticks=Number.isSafeInteger(proposed)&&proposed>1&&proposed<=available?proposed:1;
            const mode=ticks>1?'evolution':'native';
            const quiet=ticks<available;
            const profile=run(ticks,quiet,ticks>1,true);
            return {ticks,mode,quiet,nativeCalls:1,analyticalTicks:ticks-1,profile,...(mode==='native'&&civilization?.reason?{reason:civilization.reason}:{})};
        }
    };
}

// Alpha 16.2: detached analytical window coordinator. A certificate describes
// a prefix that can be advanced without an unmodelled transition. Each
// provider owns the correctness of its source-derived rates/event horizon.
// Missing coverage is never interpreted as an inactive subsystem.
export const ANALYTICAL_DOMAINS=Object.freeze([
    'population','calendar','industry','queues','military','randomEvents',
    'otherMechanics','bookkeeping'
]);

// This is a planning-only API, not a live adapter. All inputs/providers must
// be detached and side-effect-free (including RNG); retain any sampled event
// in the caller's local model, never resample it when shortening a window.
// Returns resource amounts at ONE common certified prefix. Other state
// projections and event execution must be implemented before live commits.
export function planAnalyticalWindow({available,resources,operations,certificates}={}){
    const fail=(reason,details={})=>({ok:false,processed:0,reason,...details});
    if(!Number.isSafeInteger(available)||available<1)return fail('invalid-interval');
    if(!resources||!Array.isArray(operations))return fail('missing-resource-model');
    for(const domain of ANALYTICAL_DOMAINS)
        if(!certificates||!Object.hasOwn(certificates,domain)||typeof certificates[domain]!=='function')
            return fail('missing-coverage:'+domain);
    let limit=available;
    const horizons=[];
    // Evaluate every certificate against the original horizon: no ordering
    // dependence, no discarded random draws, and explicit simultaneous events.
    for(const domain of ANALYTICAL_DOMAINS){
        let result;
        try{result=certificates[domain](available);}
        catch(error){return fail('certificate-error:'+domain,{detail:String(error.message||error)});}
        if(result?.ok!==true||!Number.isSafeInteger(result.safeTicks)||
            result.safeTicks<0||result.safeTicks>available||
            (result.safeTicks<available&&(typeof result.reason!=='string'||!result.reason)))
            return fail('uncertified:'+domain,{detail:result?.reason||null});
        horizons.push({domain,safeTicks:result.safeTicks,reason:result.reason||null});
        limit=Math.min(limit,result.safeTicks);
    }
    const boundaries=()=>horizons.filter(h=>h.safeTicks===limit&&h.reason);
    if(limit===0)return fail('native-boundary',{boundaries:boundaries()});
    // The native resource primitive is a discrete map, not an ODE. Preserve
    // operation order, clipping and depletion; no extrapolated UI rates.
    const plan=planResourceInterval(resources,operations,limit);
    if(!plan.ok)return fail('resource-boundary',{detail:plan.reason||null});
    if(plan.processed<limit){
        limit=plan.processed;
        horizons.push({domain:'resources',safeTicks:limit,reason:plan.reason||'resource-boundary'});
    }
    return {ok:true,processed:limit,amounts:plan.amounts,boundaries:boundaries(),
        resourceWork:{analyticalResourceTicks:plan.analyticalResourceTicks,
            iterativeResourceSteps:plan.attemptedIterativeResourceSteps}};
}
