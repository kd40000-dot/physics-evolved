/* SPDX-License-Identifier: MPL-2.0 */
// Detached event planner. A caller must certify frozen food and reproduction
// inputs, ordinary nutrition, and no competing population/worker mutations.
// Native citizen growth is appended from the pinned source by patch_engine.py.
export function birthProbability(lower,upper){
    if(!Number.isFinite(lower)||!Number.isFinite(upper)||upper<0)return null;
    // Math.rand(0, upper) = floor(U * upper), even for fractional upper.
    return upper===0?(lower>=0?1:0):Math.max(0,Math.min(1,(Math.floor(lower)+1)/upper));
}
function firstEvent(p,random){
    if(p===0)return Infinity;
    if(p===1)return 1;
    const u=random();
    if(!Number.isFinite(u)||u<0||u>=1)throw RangeError('Invalid random sample');
    return Math.max(1,Math.floor(Math.log1p(-u)/Math.log1p(-p))+1);
}
export function planPopulationInterval(input,ticks,{random,eventLimit=ticks}={}){
    const fail=reason=>({ok:false,processed:0,reason});
    const {population,housing,homeless,food,foodMax,generated,consume,threshold=1.25,birthLower,birthUpper,growthAllowed}=input||{};
    if(input?.ordinaryNutrition!==true||input?.frozenInputs!==true||
       ![population,housing,homeless,ticks,eventLimit].every(Number.isSafeInteger)||
       population<0||housing<population||homeless<0||ticks<1||eventLimit<1||
       ![food,foodMax,generated,consume,threshold].every(Number.isFinite)||
       food<0||foodMax<food||generated<0||consume<0||threshold<=0||
       typeof growthAllowed!=='boolean'||typeof random!=='function')return fail('unsupported-population');
    const limit=Math.min(ticks,eventLimit);
    const delta=(generated-consume)*0.25;
    if(!Number.isFinite(delta))return fail('invalid-food-rate');
    let processed=limit,event='interval-end',births=0,deaths=0,rehoused=0;
    try{
        // A positive stock followed by a failed consumption requires a new
        // interval; do not model starvation using stale production inputs.
        if(delta<0&&food>0){
            const safe=Math.floor(food/-delta);
            if(safe<1)return fail('food-boundary-native');
            if(safe<processed){processed=safe;event='food-boundary';}
        }
        const starving=food===0&&delta<0;
        if(starving){
            if(homeless>0)return fail('starvation-with-homeless');
            const death=firstEvent(population>0&&generated<consume/threshold?0.1:0,random);
            if(death<=processed){processed=death;deaths=1;event='starvation';}
        }else if(homeless>0){
            // Housing allocation precedes reproduction, even at full housing.
            if(housing>population){processed=1;rehoused=Math.min(homeless,housing-population);event='rehousing';}
        }else if(growthAllowed&&population<housing){
            const probability=birthProbability(birthLower,birthUpper);
            if(probability===null)return fail('invalid-birth-rate');
            // Birth requires strictly positive food AFTER consumption.
            const positiveTicks=delta<0?Math.max(0,Math.ceil(food/-delta)-1):
                (foodMax>0&&(food>0||delta>0)?processed:0);
            const birth=firstEvent(positiveTicks>0?probability:0,random);
            if(birth<=Math.min(processed,positiveTicks)){processed=birth;births=1;event='birth';}
        }
        if(event==='interval-end'&&limit<ticks)event='external-boundary';
        const finalFood=Math.max(0,Math.min(foodMax,food+delta*processed));
        if(!Number.isFinite(finalFood))return fail('food-overflow');
        return {ok:true,processed,event,population:population+births-deaths+rehoused,
            homeless:homeless-rehoused,food:finalFood,births,deaths,rehoused,
            // Workforce and rates must be recomputed at population events.
            workerDelta:births+rehoused,requiresWorkforceReconciliation:deaths>0,
            approximateRandom:true};
    }catch(error){return fail(String(error.message||error));}
}
