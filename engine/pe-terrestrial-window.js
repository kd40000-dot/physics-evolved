/* SPDX-License-Identifier: MPL-2.0 */
// Detached coupled fungal resource window. Not a complete civilization
// simulator: caller must certify frozen external state and all omitted ops.
import { advanceConstantFloat, advanceOrderedFloat, compileExactIndependentResourceStep } from './pe-resource-solver.js';
import { planCompostLumberWindow, detritivoreCompost, ordinaryNutrition, fungalPopulationFactors } from './pe-terrestrial.js';

export function planFungalResourceWindow(input,ticks){
    const fail=reason=>({ok:false,processed:0,reason});
    if(input?.frozenInputs!==true||input?.soleLumberOperations!==true||
        input?.soleFoodOperation!==true||input?.populationStable!==true||
        !Number.isSafeInteger(ticks)||ticks<1||
        !Number.isSafeInteger(input.eventLimit)||input.eventLimit<1)return fail('uncertified-fungal-window');
    const {food,foodMax,nutrition,fungal,compost}=input;
    if(!Number.isFinite(food)||!Number.isFinite(foodMax)||food<=0||food>foodMax||!nutrition||!fungal||!compost)return fail('invalid-fungal-window');
    const limit=Math.min(ticks,input.eventLimit);
    const wood=projectWood({...compost,frozenInputs:true,soleLumberOperations:true},limit);
    if(!wood.ok)return fail(wood.reason);
    const factors=fungalPopulationFactors(fungal);
    if(!factors)return fail('invalid-fungal-population');
    // No other food sources/consumers in this certified subset.
    const foodRate=ordinaryNutrition({...nutrition,foodBase:wood.foodBase,soldiers:factors.consumingSoldiers});
    if(!foodRate)return fail('invalid-fungal-nutrition');
    const project=n=>advanceConstantFloat({amount:food,max:foodMax,delta:foodRate.delta,ticks:n});
    let fp=project(wood.processed);
    if(!fp.ok)return fail(fp.reason);
    let processed=fp.processed,reason=wood.reason;
    if(processed<wood.processed)reason='food-'+(fp.reason||'boundary');
    // Native growth and hunger depend on food being positive. Keep the
    // tick reaching exactly zero as an explicit boundary as well.
    if(fp.amount===0&&processed>0){
        let lo=0,hi=processed;
        while(hi-lo>1){
            const mid=lo+Math.floor((hi-lo)/2),p=project(mid);
            if(!p.ok||p.processed!==mid)return fail('food-prefix-disagreement');
            if(p.amount===0)hi=mid;else lo=mid;
        }
        processed=hi-1;fp=project(processed);reason='food-zero';
    }
    if(processed<1)return fail(reason==='interval-end'?'native-food-boundary':reason);
    const aligned=processed===wood.processed?wood:projectWood({...compost,frozenInputs:true,soleLumberOperations:true},processed);
    if(!aligned.ok||aligned.processed!==processed||fp.processed!==processed)return fail('fungal-prefix-disagreement');
    if(processed===limit&&limit<ticks)reason='external-boundary';
    return {ok:true,processed,reason,completeState:false,amounts:{Food:fp.amount,Lumber:aligned.lumber},
        activeCompost:wood.active,foodRate,consumingSoldiers:factors.consumingSoldiers,
        growthAllowed:factors.growthAllowed,extraGarrisonCapacity:factors.extraGarrisonCapacity,
        operations:[wood.operations[0],{id:'Food',delta:foodRate.delta},wood.operations[1]]};
}

// Exact ordered floating-point wood projection extends the original dyadic
// kernel to rates produced by ordinary morale and technology multipliers.
export function planCompostFloatWindow(input,ticks){
    const fail=reason=>({ok:false,processed:0,reason});
    if(input?.frozenInputs!==true||input?.soleLumberOperations!==true||
        !Number.isSafeInteger(ticks)||ticks<1)return fail('uncertified-compost');
    const {lumber,lumberMax,lumberIncome}=input;
    const c=detritivoreCompost(input);
    if(!c||!Number.isFinite(lumberMax)||!Number.isFinite(lumberIncome)||lumberMax<lumber||lumberIncome<0)return fail('invalid-compost');
    const project=n=>advanceOrderedFloat({amount:lumber,max:lumberMax,deltas:[c.woodDelta,lumberIncome],ticks:n});
    let p=project(ticks);
    if(!p.ok||p.processed<1)return fail(p.reason||'compost-native-boundary');
    let processed=p.processed,reason=p.reason||'interval-end';
    const active=x=>input.freeFuel?input.operating:Math.min(input.operating,Math.floor(x/0.125));
    if(active(p.amount)!==c.active){
        // Fixed ordered resource maps are monotone in starting stock on
        // successful ticks. First changed throughput is the next regime.
        let lo=0,hi=processed;
        while(hi-lo>1){
            const mid=lo+Math.floor((hi-lo)/2),q=project(mid);
            if(!q.ok||q.processed!==mid)return fail('compost-prefix-disagreement');
            if(active(q.amount)===c.active)lo=mid;else hi=mid;
        }
        processed=hi;p=project(processed);reason='compost-throughput';
    }
    if(!p.ok||p.processed!==processed)return fail('compost-prefix-disagreement');
    return {ok:true,processed,lumber:p.amount,active:c.active,foodBase:c.foodBase,reason,
        operations:[{id:'Lumber',delta:c.woodDelta},{id:'Lumber',delta:lumberIncome}]};
}
function projectWood(input,ticks){
    const exactGrid=planCompostLumberWindow(input,ticks);
    return exactGrid.ok?exactGrid:planCompostFloatWindow(input,ticks);
}


// A guard refers to the amount immediately BEFORE operation index 'before'
// (0 = start of tick, operations.length = before final native clamp).
// Under fixed ordered ops, both amount and temporary buffer are monotone in
// initial stock. Every intermediate amount is therefore monotone across the
// successive starts of a fixed-resource regime. Check actual native prefix
// operations at the interval endpoints, rather than subtracting every
// consumption regardless of order. Stop BEFORE the first violated guard.
// Callers MUST supply all rate dependencies and the complete ordered ops
// for the subset they wish to certify. This does not certify other state.
export function planGuardedResourceWindow({resources,operations,guards,ticks,eventLimit=ticks,frozenInputs=false,completeOperations=false}={}){
    const fail=reason=>({ok:false,processed:0,reason});
    if(!frozenInputs||!completeOperations||!resources||!Array.isArray(operations)||!Array.isArray(guards)||
        !Number.isSafeInteger(ticks)||ticks<1||!Number.isSafeInteger(eventLimit)||eventLimit<1)return fail('uncertified-guarded-resources');
    if(guards.some(g=>!g||typeof g.id!=='string'||!Object.hasOwn(resources,g.id)||
        !Number.isSafeInteger(g.before)||g.before<0||g.before>operations.length||
        (g.min===undefined&&g.max===undefined)||
        (g.min!==undefined&&(!Number.isFinite(g.min)||g.min<0))||
        (g.max!==undefined&&(!Number.isFinite(g.max)||g.max<0))||
        (g.min!==undefined&&g.max!==undefined&&g.min>g.max)||
        typeof g.reason!=='string'||!g.reason))return fail('invalid-stock-guard');
    try{
        const solver=compileExactIndependentResourceStep(resources,operations);
        const limit=Math.min(ticks,eventLimit),end=solver.advance(limit);
        if(!end.processed)return fail(end.reason||'resource-boundary');
        const byIndex=new Map();
        for(const guard of guards){if(!byIndex.has(guard.before))byIndex.set(guard.before,[]);byIndex.get(guard.before).push(guard);}
        function inspect(amounts){
            const state={...amounts},temp=Object.fromEntries(Object.entries(resources).map(([id,r])=>[id,r.max>0?r.max+amounts[id]:r.max]));
            for(let i=0;i<=operations.length;i++){
                for(const g of byIndex.get(i)||[]){
                    const x=state[g.id];
                    if((g.min!==undefined&&x<g.min)||(g.max!==undefined&&x>g.max))return g.reason;
                }
                if(i===operations.length)break;
                const {id,delta}=operations[i];let next=state[id]+delta;
                if(temp[id]>=0&&next>temp[id])next=temp[id];
                else if(next<0)return 'depletion:'+id;
                if(!Number.isFinite(next))return 'overflow:'+id;
                state[id]=next;
                if(delta<0&&temp[id]>=0)temp[id]=Math.max(0,temp[id]+delta);
            }
            return null;
        }
        const original=Object.fromEntries(Object.entries(resources).map(([id,r])=>[id,r.amount]));
        const initial=inspect(original);
        if(initial)return fail(initial);
        const cached=new Map([[0,{processed:0,amounts:original}],[end.processed,end]]);
        function at(n){
            if(!cached.has(n)){
                const p=solver.advance(n);
                if(p.processed!==n)throw Error('guard-prefix-disagreement');
                cached.set(n,p);
            }
            return cached.get(n);
        }
        let processed=end.processed,reason=end.reason|| (limit<ticks?'external-boundary':'interval-end');
        // A valid first tick and valid final tick certify all intervening
        // monotone guard values. A failed final tick locates first failure.
        if(guards.length){
            const final=inspect(at(processed-1).amounts);
            if(final){
                let lo=0,hi=processed-1;
                while(hi-lo>1){
                    const m=lo+Math.floor((hi-lo)/2);
                    if(inspect(at(m).amounts))hi=m;else lo=m;
                }
                processed=hi;reason=inspect(at(hi).amounts)||'stock-boundary';
            }
        }
        const plan=at(processed);
        return {...plan,ok:true,processed,reason,completeState:false,guardChecks:cached.size};
    }catch(error){return fail(String(error.message||error));}
}
