/* SPDX-License-Identifier: MPL-2.0 */
// Source-derived timers, detached. Native completion side effects remain
// authoritative. Pinned main.js 10534-10612 and 11674-11683.
export function planTerrestrialTimers(g,ticks,phase,{mid=4,long=20,frozenInputs=false}={}){
    const fail=reason=>({ok:false,processed:0,reason});
    const int=Number.isSafeInteger;
    if(!frozenInputs||![ticks,phase,mid,long].every(int)||ticks<1||phase<0||
        mid<1||long<mid||long%mid||phase>=long||!int(phase+ticks)||
        !g?.race?.species||g.race.species==='protoplasm'||g.race.truepath||!g.civic?.foreign)
        return fail('unsupported-timers');
    const timers=[],foreign={};
    const due=(id,remaining,cadence)=>{
        if(remaining>0){
            const tick=cadence-phase%cadence+(remaining-1)*cadence;
            if(!int(tick))throw RangeError('timer-overflow');
            timers.push({id,tick});
        }
    };
    try{
        for(let i=0;i<3;i++){
            const id='gov'+i,f=g.civic.foreign[id];
            if(!f||![f.trn,f.sab].every(v=>int(v)&&v>=0))return fail('invalid-espionage-timer');
            foreign[id]={trn:f.trn,sab:f.sab};
            // Native order: training before sabotage per government.
            due(id+'.trn',f.trn,mid);due(id+'.sab',f.sab,mid);
        }
        let pet=null;
        if(g.race.pet){
            const {event,pet:mood}=g.race.pet;
            if(!int(event)||event<0||!int(mood))return fail('invalid-pet-timer');
            pet={event,pet:mood};
            // Expiry changes the production multiplier via morale.
            due('pet.event',event,long);due('pet.pet',Math.abs(mood),long);
        }
        const horizon=timers.reduce((n,t)=>Math.min(n,t.tick-1),ticks);
        const midCalls=Math.floor((phase+horizon)/mid)-Math.floor(phase/mid);
        const longCalls=Math.floor((phase+horizon)/long);
        for(const v of Object.values(foreign)){
            v.trn=Math.max(0,v.trn-midCalls);v.sab=Math.max(0,v.sab-midCalls);
        }
        if(pet){pet.event=Math.max(0,pet.event-longCalls);pet.pet=Math.sign(pet.pet)*Math.max(0,Math.abs(pet.pet)-longCalls)||0;}
        return {ok:true,processed:horizon,safeTicks:horizon,reason:horizon<ticks?'timer-event':null,
            events:timers.filter(t=>t.tick===horizon+1),foreign,pet,midCalls,longCalls,completeState:false};
    }catch(error){return fail(String(error.message||error));}
}
