/* SPDX-License-Identifier: MPL-2.0 */
// Detached coupled fungal resource window. Not a complete civilization
// simulator: caller must certify frozen external state and all omitted ops.
import { advanceConstantFloat, advanceOrderedFloat } from './pe-resource-solver.js';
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
