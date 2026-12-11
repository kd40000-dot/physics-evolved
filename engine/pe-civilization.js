/* SPDX-License-Identifier: MPL-2.0 */
// Opt-in approximate civilization fast-forward. Native mid/long ticks and
// their preceding fast tick remain intact. Never infer rates from rounded UI.
import { compileIndependentResourceStep } from './pe-resource-solver.js';
import { planIndustryInterval } from './pe-industry.js';

let capture=null;
export function recordOfflineOperation(id,delta,notrack){
    if(!capture)return;
    if(notrack||!Number.isFinite(delta)||capture.ops.length>=4096){capture.invalid=true;return;}
    capture.ops.push({id,delta});
}
// Capture the native full-throughput threshold at each foundry check.
export function recordOfflineFoundry(costs,speed,factor,workers,volume){
    if(!capture||workers===0)return;
    if(!Number.isFinite(workers)||workers<0||volume!==workers||
       !Number.isFinite(speed)||speed<=0||!Number.isFinite(factor)||factor<=0){capture.blocker='partial-foundry';return;}
    for(const cost of costs){
        const minimum=Math.ceil(workers)*cost.a*speed*factor/140;
        if(!Number.isFinite(minimum)||minimum<0){capture.blocker='invalid-foundry-cost';return;}
        capture.guards.push({id:cost.r,minimum});
    }
}
export function recordOfflineFuel(id,amount,unitCost,period,requested){
    if(!capture||requested===0)return;
    const minimum=unitCost*period*requested;
    if(!Number.isFinite(minimum)||minimum<=0||!Number.isFinite(requested)||requested<0||
       Math.floor(amount/(unitCost*period))<requested){capture.blocker='partial-smelter-fuel';return;}
    capture.guards.push({id,minimum});
}
const amountState=g=>Object.fromEntries(Object.entries(g.resource).map(([id,v])=>[id,{amount:v.amount,max:v.max}]));
function signature(g){
    const resources=new Set(Object.values(g.resource));
    return JSON.stringify(g,function(k,v){
        if((this===g.settings&&k==='peTime')||(k==='amount'&&resources.has(this)))return undefined;
        return v;
    });
}
const close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
export function civilizationEligibility(g){
    if(!g?.settings?.expose||g.settings.peExperimentalOffline!==true)return 'disabled';
    if(!g.race?.species||g.race.species==='protoplasm')return 'evolution';
    const pop=g.resource?.[g.race.species],food=g.resource?.Food;
    if(!pop||!Number.isFinite(pop.max)||pop.max<=0||pop.amount!==pop.max||g.civic?.homeless>0)return 'population-change';
    if(!food||!Number.isFinite(food.amount)||food.amount<=0)return 'food-depleted';
    if(!g.settings.showResearch)return 'research-unlock';
    const race=g.race;
    const blockedTraits=['fasting','anthropophagite','carnivore','detritivore','unfathomable','ravenous','decay','calm','emfield','cataclysm','orbit_decayed','warlord','artifical','gnawer','soul_eater','psychic','truepath'].filter(k=>race[k]);
    if(blockedTraits.length)return 'special-race:'+blockedTraits.join(',');
    if(race.universe==='evil'||g.city?.firestorm>0||g.resource.Asphodel_Powder?.display)return 'special-environment';
    if(g.civic?.garrison&&g.civic.garrison.workers<g.civic.garrison.max)return 'military-training';
    if(g.city?.banquet?.on||g.city?.captive_housing||g.arpa?.sequence?.on)return 'dynamic-building';
    // Terrestrial power is allowed only with an unchanged native allocation.
    // Advanced structures and dynamic load balancing remain unsupported.
    // Native power priority is a catalog of all possible structures, not
    // an inventory. Absent entries have no on-count and no demand.
    if(!Array.isArray(g.power)||g.power.some(id=>typeof id!=='string'||! /^(city|spc_[a-z0-9_]+|int_[a-z0-9_]+|gxy_[a-z0-9_]+|prtl_[a-z0-9_]+|tau_[a-z0-9_]+|eden_[a-z0-9_]+):[a-z0-9_]+$/.test(id)))return 'invalid-power-priority';
    if(['space','interstellar','galaxy','portal','tauceti','eden'].some(k=>Object.values(g[k]||{}).some(v=>v&&typeof v==='object'&&(v.count>0||v.on>0))))return 'advanced-structures';
    if(g.power?.length&&g.settings.lowPowerBalance)return 'dynamic-power-balance';
    return null;
}
export function planSampledCivilization(before,after,ops,ticks,species,guards=[]){
    const fail=reason=>({ok:false,reason,processed:0});
    if(!Number.isSafeInteger(ticks)||ticks<1||ticks>2||!Array.isArray(ops)||!ops.length)return fail('invalid-sample');
    if(Object.keys(before).length!==Object.keys(after).length||
       Object.keys(before).some(id=>!Object.hasOwn(after,id)||!Object.is(before[id].max,after[id].max))||
       ops.some(o=>o.id===species)||before[species]?.amount!==after[species]?.amount)return fail('population-or-schema-change');
    try{
        const check=compileIndependentResourceStep(before,ops).advance(1);
        if(check.processed!==1||Object.keys(after).some(id=>!close(check.amounts[id],after[id].amount)))return fail('native-sample-mismatch');
        const consumed=Object.create(null);
        for(const o of ops)if(o.delta<0)consumed[o.id]=(consumed[o.id]||0)-o.delta;
        // Declining stocks are allowed; the solver and stock guards stop
        // before any uncertified depletion or industrial throughput change.
        for(const id of Object.keys(consumed)){
            if(before[id].amount<consumed[id]*4)return fail('low-input');
        }
        const plan=planIndustryInterval({frozenInputs:true,completeOperations:true,fixedPower:true,supply:0,loads:[],expectedActive:{},resources:after,operations:ops,
            guards:[...Object.entries(consumed).map(([id,v])=>({id,minimum:v*3})),...guards]},ticks);
        if(!plan.ok||plan.processed<1)return fail(plan.reason||'material-boundary');
        if(!(plan.amounts.Food>0))return fail('food-boundary');
        return plan;
    }catch(error){return fail(String(error.message||error));}
}

// Consume one native sample exactly once. A rejected sample is returned as
// one completed tick, NEVER replayed a second time. No fallback after writes.
export function createCivilizationAdapter({getGlobal,getPhase,setPhase,getRatios,run,hasCallbacks=()=>false,ready=()=>true,diagnosticsActive=()=>false,getIndustrialState=()=>null}){
    return available=>{
        const g=getGlobal(),phase=getPhase(),{mid,long}=getRatios();
        // A reason-only result asks the caller to execute one native tick.
        // Count pre-sample eligibility failures as well as sampled failures.
        if(!g?.settings?.expose||g.settings.peExperimentalOffline!==true)return {reason:'experimental-disabled'};
        if(!g.race?.species||g.race.species==='protoplasm')return null;
        if(!ready())return {reason:'engine-not-ready'};
        if(diagnosticsActive())return {reason:'diagnostics-active'};
        if(!Number.isSafeInteger(available)||available<3)return {reason:'final-ticks'};
        if(!Number.isSafeInteger(phase)||phase<0||mid!==4||long!==20)return {reason:'unsupported-cadence'};
        if(hasCallbacks())return {reason:'pending-callbacks'};
        const toBoundary=Math.min(mid-phase%mid,long-phase%long);
        // Keep the entire boundary tick and the final visible tick native.
        const skip=Math.min(2,toBoundary-2,available-2);
        if(skip<1)return {reason:'periodic-boundary'};
        const why=civilizationEligibility(g);
        if(why)return {reason:why};
        let before,stamp,industryStamp;
        try{before=amountState(g);stamp=signature(g);industryStamp=JSON.stringify(getIndustrialState());}catch{return {reason:'snapshot-failed'};}
        const sample={ops:[],guards:[],invalid:false,randomCalls:0,blocker:null};
        capture=sample;
        const random=Math.random;
        Math.random=function(){sample.randomCalls++;return random.call(Math);};
        let profile;
        try{profile=run(1,true,false,true);}
        finally{capture=null;Math.random=random;}
        const native=reason=>({ticks:1,mode:'native',quiet:true,nativeCalls:1,analyticalTicks:0,profile,reason});
        if(getGlobal()!==g||getPhase()!==phase+1||!ready()||hasCallbacks())return native('state-or-callback-change');
        if(sample.blocker)return native(sample.blocker);
        if(sample.invalid||sample.randomCalls)return native('untracked-or-random-operation');
        let after;
        try{
            if(signature(g)!==stamp)return native('non-resource-state-change');
            if(JSON.stringify(getIndustrialState())!==industryStamp)return native('industrial-state-change');
            if(civilizationEligibility(g))return native('eligibility-change');
            after=amountState(g);
        }catch{return native('snapshot-failed');}
        const plan=planSampledCivilization(before,after,sample.ops,skip,g.race.species,sample.guards);
        if(!plan.ok)return native(plan.reason);
        // Only amount fields are committed. The sampled native tick has
        // already established rate accounting and all other state; the
        // next native tick refreshes buffers, rates and callbacks normally.
        for(const [id,value] of Object.entries(plan.amounts))if(!Object.is(g.resource[id].amount,value))g.resource[id].amount=value;
        setPhase(phase+1+plan.processed);
        return {ticks:1+plan.processed,mode:'civilization',quiet:true,nativeCalls:1,analyticalTicks:plan.processed,profile};
    };
}
