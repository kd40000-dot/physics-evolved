/* SPDX-License-Identifier: MPL-2.0 */
// Source-derived untracked ordinary city timeCheck, without DOM or live state.
// Costs must be independently evaluated by the native cost adapter and
// certified invariant over the projected prefix. No governor/trash/queue.
// The formatter is the native timeFormat, including its locale-dependent Never.
export function projectCityAffordability({costs,resources,format,frozenCosts=false}={}){
    const fail=reason=>({ok:false,reason});
    if(frozenCosts!==true||!costs||!resources||typeof format!=='function')return fail('uncertified-affordability-costs');
    const fields={};
    for(const [id,entries] of Object.entries(costs)){
        if(!Array.isArray(entries))return fail('invalid-cost-list:'+id);
        let time=0,bottleneck=false;
        for(const entry of entries){
            if(!Array.isArray(entry)||entry.length!==2)return fail('invalid-cost-entry:'+id);
            if(time<0)break; // Native timeCheck stops after first impossible input.
            const [res,cost]=entry,r=resources[res];
            if(!Number.isFinite(cost)||cost<=0||!r||!Number.isFinite(r.amount)||!Number.isFinite(r.diff))
                return fail('invalid-affordability-resource:'+id+':'+res);
            if(cost>r.amount){
                if(r.diff>0){
                    const t=(cost-r.amount)/r.diff;
                    if(!Number.isFinite(t))return fail('affordability-overflow:'+id);
                    if(t>time){time=t;bottleneck=res;}
                }else{time=-9999999;bottleneck=res;}
            }
        }
        const formatted=format(time);
        if(typeof formatted!=='string')return fail('invalid-affordability-format');
        fields[id]={time:formatted,bn:bottleneck};
    }
    return {ok:true,fields};
}
