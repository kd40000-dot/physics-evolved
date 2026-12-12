/* SPDX-License-Identifier: MPL-2.0 */
// Convert previously sampled countdowns into the decisions for exactly
// one native long tick. No RNG or event effects are executed here.
// The caller must own the phase and the actual native dispatch.
export function resolveTerrestrialEventBoundary(g,{phase,long=20,schedules}={}){
    const fail=reason=>({ok:false,reason});
    if(g?.race?.species!=='sporgar'||g.race.seeded||long!==20||phase!==long-1||!schedules)
        return fail('invalid-event-boundary');
    const decisions={};
    for(const [id,event] of [['major',g.event],['minor',g.m_event]]){
        const s=schedules[id],t=event?.t;
        if(!Number.isSafeInteger(t)||t<0||s?.countdown!==t||
            !Number.isSafeInteger(s.check)||s.check<1||s.check>Math.max(1,t))
            return fail('stale-event-schedule:'+id);
        decisions[id]=s.check===1;
    }
    return {ok:true,decisions};
}
// Native event code owns countdown reset (including astrology), pool
// selection, effects and messages. Advance only the surviving schedule.
// Re-sample a triggered stream on the next projection, never reuse it.
export function continueTerrestrialEventSchedules(g,{before,decisions,schedules}={}){
    if(!before||!decisions||!schedules)return {ok:false,reason:'invalid-event-continuation'};
    const next={};
    for(const [id,event] of [['major',g.event],['minor',g.m_event]]){
        const old=schedules[id],t=event?.t;
        if(!Number.isSafeInteger(t)||t<0||old?.countdown!==before[id]||
            typeof decisions[id]!=='boolean'||decisions[id]!==(old.check===1))
            return {ok:false,reason:'invalid-event-continuation:'+id};
        if(!decisions[id]){
            if(t!==old.countdown-1||old.check<=1)return {ok:false,reason:'changed-surviving-countdown:'+id};
            next[id]={countdown:t,check:old.check-1};
        }
    }
    // A native long tick may draw market RNG; discard market offsets here
    // rather than falsely claiming equivalence of the unobserved draws.
    return {ok:true,schedules:next};
}
