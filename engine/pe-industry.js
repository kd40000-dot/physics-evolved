/* SPDX-License-Identifier: MPL-2.0 */
import { compileIndependentResourceStep } from './pe-resource-solver.js';

// Exact native foundry material check, preserving operation order and rounding.
// Costs and workforce are evaluated by the native caller, not cached here.
export function foundryVolume(resources,costs,speed,costFactor,workers){
    let volume=Math.floor(resources[costs[0].r].amount/(costs[0].a*speed*costFactor/140));
    for(let i=1;i<costs.length;i++){
        let temp=Math.floor(resources[costs[i].r].amount/(costs[i].a*speed*costFactor/140));
        if(temp<volume)volume=temp;
    }
    if(workers<volume)volume=workers;
    return volume;
}
export function fuelOperable(amount,unitCost,timeMultiplier){
    return Math.max(0,Math.floor(amount/(unitCost*timeMultiplier)));
}

// Only constant power demands with externally certified requirements and
// no load balancing, variable-power structures or fuel side effects.
export function planFixedPower(supply,loads){
    if(!Number.isFinite(supply)||supply<0||!Array.isArray(loads))return null;
    const active=Object.create(null);let remaining=supply;
    for(const l of loads){
        if(!l||typeof l.id!=='string'||!l.id||Object.hasOwn(active,l.id)||
           !Number.isSafeInteger(l.requested)||l.requested<0||
           !Number.isFinite(l.demand)||l.demand<0||typeof l.eligible!=='boolean')return null;
        let n=l.eligible?l.requested:0;
        if(l.demand>0&&n*l.demand>remaining){
            n=Math.min(n,Math.max(0,Math.floor(remaining/l.demand)));
            // Correct floating-point division at an exact power boundary.
            if(n*l.demand>remaining)n--;
            if(n<l.requested&&(n+1)*l.demand<=remaining)n++;
        }
        remaining-=n*l.demand;
        active[l.id]=n;
    }
    return {active:{...active},remaining,used:supply-remaining};
}

// Ordered recipes with fixed full throughput. The adapter supplies the
// resolved native deltas in exact operation order, including upstream
// generation and fuel/recipe inputs, plus minimum stock guards.
// This is NOT a general factory simulator: no speculative rate inference,
// partial recipes, variable power, or unstated side effects.
export function planIndustryInterval(input,ticks,eventLimit=ticks){
    const fail=reason=>({ok:false,processed:0,reason});
    if(input?.frozenInputs!==true||input?.completeOperations!==true||
       input?.fixedPower!==true||!Number.isSafeInteger(ticks)||ticks<1||
       !Number.isSafeInteger(eventLimit)||eventLimit<1||
       !input.resources||!Array.isArray(input.operations)||!Array.isArray(input.guards))return fail('unsupported-industry');
    const {resources,operations,guards}=input;
    const limit=Math.min(ticks,eventLimit);
    const power=planFixedPower(input.supply,input.loads);
    if(!power)return fail('unsupported-power');
    // Requested operation rates are certified for exactly this allocation.
    if(!input.expectedActive||Object.keys(power.active).length!==Object.keys(input.expectedActive).length||
       Object.entries(power.active).some(([id,n])=>!Object.hasOwn(input.expectedActive,id)||input.expectedActive[id]!==n))return fail('power-boundary');
    const consumed=Object.create(null);
    for(const op of operations){
        if(!op||!Object.hasOwn(resources,op.id)||!Number.isFinite(op.delta))return fail('invalid-operation');
        if(op.delta<0)consumed[op.id]=(consumed[op.id]||0)-op.delta;
    }
    for(const g of guards){
        if(!g||!Object.hasOwn(resources,g.id)||!Number.isFinite(g.minimum)||g.minimum<0)return fail('invalid-stock-guard');
    }
    try{
        const solver=compileIndependentResourceStep(resources,operations);
        // Fixed native resource steps are monotone maps for each resource.
        // Thus start/end extrema bound every intermediate tick start.
        // Subtract ALL per-tick consumption (even later consumption) to
        // conservatively bound stock at every recipe/fuel check. We ignore
        // same-tick generation here rather than overestimate availability.
        function check(n){
            const result=solver.advance(n);
            if(result.processed!==n)return null;
            for(const g of guards){
                const lower=Math.min(resources[g.id].amount,result.amounts[g.id])-(consumed[g.id]||0);
                if(lower<g.minimum)return null;
            }
            return result;
        }
        // Search longest certified prefix; conservative bounds can stop
        // earlier than native shortages, but must never cross one.
        let result=check(limit),processed=limit;
        if(!result){
            let lo=0,hi=limit;
            while(hi-lo>1){
                const mid=lo+Math.floor((hi-lo)/2),trial=check(mid);
                if(trial){lo=mid;result=trial;}else hi=mid;
            }
            processed=lo;
        }
        if(!processed||!result)return fail('material-boundary-native');
        return {...result,ok:true,processed,power,boundary:processed<limit?'material-boundary':limit<ticks?'external-boundary':'interval-end'};
    }catch(error){return fail(String(error.message||error));}
}
