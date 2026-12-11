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
