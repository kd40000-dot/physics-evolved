/* SPDX-License-Identifier: MPL-2.0 */
import { compileIndependentResourceStep } from './pe-resource-solver.js';

// Exact ordinary-resource portion of native checkCosts. Special costs,
// requirements, action effects and queue cleanup stay under native control.
export function ordinaryCostAffordable(resource,cost){
    return !(cost>Number(resource.amount)||(resource.max>=0&&cost>resource.max));
}

// Queue candidates must be resolved from native rules, not displayed ETA:
// 'eligible' means requirements, caps, timeCheck and housekeeping certified;
// 'blocked' means ineligible throughout this interval, not merely unaffordable.
// Unknown, dynamic and special actions force native handling.
export function planQueueInterval(input,ticks,eventLimit=ticks){
    const fail=reason=>({ok:false,safeTicks:0,reason});
    if(input?.frozenInputs!==true||input?.completeOperations!==true||
       input?.staticQueueRules!==true||!Number.isSafeInteger(ticks)||ticks<1||
       !Number.isSafeInteger(eventLimit)||eventLimit<1||
       !Number.isSafeInteger(input.phase)||input.phase<0||
       !Number.isSafeInteger(input.cadence)||input.cadence<1||
       !input.resources||!Array.isArray(input.operations)||!Array.isArray(input.queues))return fail('unsupported-queue');
    const {resources,operations,queues,phase,cadence}=input;
    const limit=Math.min(ticks,eventLimit);
    const candidates=[];
    for(const q of queues){
        if(!q||!['research','construction'].includes(q.kind)||typeof q.paused!=='boolean'||
           typeof q.any!=='boolean'||!Array.isArray(q.entries))return fail('invalid-queue');
        if(q.paused)continue;
        for(let i=0;i<q.entries.length;i++){
            const item=q.entries[i];
            if(!item||!['eligible','blocked'].includes(item.status))return fail('dynamic-queue-action');
            if(item.status==='blocked')continue;
            if(typeof item.id!=='string'||!item.id||!Array.isArray(item.costs)||
               item.costs.some(cost=>!cost||!Object.hasOwn(resources,cost.id)||!Number.isFinite(cost.amount)||cost.amount<0))
                return fail('unsupported-cost');
            // Native costs are resolved per resource; reject duplicate entries.
            if(new Set(item.costs.map(x=>x.id)).size!==item.costs.length)return fail('duplicate-cost');
            if(item.costs.some(x=>resources[x.id].max>=0&&x.amount>resources[x.id].max))return fail('capacity-rule-disagreement');
            candidates.push({kind:q.kind,index:i,...item});
            if(!q.any)break;
        }
    }
    const first=cadence-phase%cadence;
    try{
        const solver=compileIndependentResourceStep(resources,operations);
        const end=solver.advance(limit);
        const prefix=end.processed;
        if(!prefix)return fail('resource-boundary-native');
        const result=(safeTicks,event=null)=>({ok:true,safeTicks,event,boundary:event?'queue-event':prefix<limit?'resource-boundary':limit<ticks?'external-boundary':'interval-end'});
        if(first>prefix||!candidates.length)return result(prefix);
        const last=Math.floor((prefix-first)/cadence);
        const cache=new Map();
        function amounts(i){
            const tick=first+i*cadence;
            if(!cache.has(i)){
                const p=solver.advance(tick);
                if(p.processed!==tick)throw Error('resource-prefix-disagreement');
                cache.set(i,p.amounts);
            }
            return cache.get(i);
        }
        // Each fixed resource step is monotone. Affordability at check
        // instants is a contiguous interval for each resource. Intersect
        // these intervals: a growing resource and a declining resource can
        // overlap briefly even if the full queue is unaffordable at both ends.
        let winner=null;
        for(const candidate of candidates){
            let lo=0,hi=last;
            for(const cost of candidate.costs){
                if(cost.amount===0)continue;
                const met=i=>amounts(i)[cost.id]>=cost.amount;
                const start=met(0),finish=met(last);
                if(!start&&!finish){lo=1;hi=0;break;}
                if(!start){
                    let a=0,b=last;
                    while(b-a>1){const m=a+Math.floor((b-a)/2);if(met(m))b=m;else a=m;}
                    lo=Math.max(lo,b);
                }else if(!finish){
                    let a=0,b=last;
                    while(b-a>1){const m=a+Math.floor((b-a)/2);if(met(m))a=m;else b=m;}
                    hi=Math.min(hi,a);
                }
                if(lo>hi)break;
            }
            if(lo>hi)continue;
            const tick=first+lo*cadence;
            const e={tick,kind:candidate.kind,id:candidate.id,index:candidate.index};
            // Research is processed before construction at a shared mid-loop.
            if(!winner||tick<winner.tick||(tick===winner.tick&&
               (e.kind==='research'&&winner.kind!=='research'||e.kind===winner.kind&&e.index<winner.index)))winner=e;
        }
        // Never skip the actual event tick. Native midLoop rechecks costs,
        // consumes resources, mutates queues, and runs all action callbacks.
        return winner?result(winner.tick-1,winner):result(prefix);
    }catch(error){return fail(String(error.message||error));}
}

// Generic countdown adapter for certified integer timers. It predicts the
// next due tick but leaves the completion transition to its owning subsystem.
export function nextTimedEvent(timers,limit){
    if(!Array.isArray(timers)||!Number.isSafeInteger(limit)||limit<1)return null;
    let event=null;
    for(const t of timers){
        if(!t||typeof t.id!=='string'||!Number.isSafeInteger(t.remaining)||t.remaining<1||
           !Number.isSafeInteger(t.cadence)||t.cadence<1||!Number.isSafeInteger(t.phase)||t.phase<0)return null;
        const tick=t.cadence-t.phase%t.cadence+(t.remaining-1)*t.cadence;
        if(!Number.isSafeInteger(tick))return null;
        if(tick<=limit&&(!event||tick<event.tick))event={id:t.id,tick};
    }
    return {event,safeTicks:event?event.tick-1:limit};
}
