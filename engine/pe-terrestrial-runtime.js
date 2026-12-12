/* SPDX-License-Identifier: MPL-2.0 */
// Detached runtime subset for a warmed, fixed-regime ordinary civilization.
// Native fastLoop resets each temp_max from pre-tick stock, then modRes
// lowers it for every tracked consumption, in original binary64 order.
// kplv is the native long-loop 60-day cyclic telemetry counter.
// Does not certify DOM, message logs, persistence, callbacks or other caches.
export function projectTerrestrialRuntime({runtime,resources,preLastAmounts,operations,days,moraleCap}={}){
    const fail=reason=>({ok:false,reason});
    if(!runtime||runtime.firstRun!==false||runtime.callbacks!==false||
        runtime.geneSequence!==false||runtime.quantumLevel!==0||runtime.acceleratedTime!==0||
        !Number.isSafeInteger(runtime.kplv)||runtime.kplv<1||runtime.kplv>60||
        !Number.isSafeInteger(days)||days<0||!Number.isFinite(moraleCap)||
        !resources||!preLastAmounts||!Array.isArray(operations)||!runtime.buffers)
        return fail('uncertified-runtime');
    const next=structuredClone(runtime);
    next.kplv=((runtime.kplv-1-days%60+60)%60)+1;
    next.moraleCap=moraleCap;
    for(const id of Object.keys(next.buffers)){
        const r=resources[id];
        const amount=Object.hasOwn(preLastAmounts,id)?preLastAmounts[id]:r?.amount;
        if(!r||!Number.isFinite(r.max)||!Number.isFinite(amount))return fail('invalid-runtime-buffer:'+id);
        next.buffers[id]=r.max>0?r.max+amount:r.max;
        if(!Number.isFinite(next.buffers[id]))return fail('runtime-buffer-overflow:'+id);
    }
    for(const {id,delta} of operations){
        if(!Object.hasOwn(next.buffers,id)||!Number.isFinite(delta))return fail('missing-runtime-buffer:'+id);
        if(delta<0&&next.buffers[id]>=0)next.buffers[id]=Math.max(0,next.buffers[id]+delta);
    }
    return {ok:true,runtime:next,completeRuntime:false};
}
