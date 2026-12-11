/* SPDX-License-Identifier: MPL-2.0 */
// Offline progression is a separate policy layer, not a faster live clock.
// Only a subsystem adapter with explicit coverage can consume an interval.
// Native fallback is mandatory until all affected state has an offline model.
import { compileIndependentResourceStep } from './pe-resource-solver.js';

export const OFFLINE_POLICY = Object.freeze({
    version: 7,
    resourceModel: 'fixed-ordered-operations',
    storage: 'native-per-tick',
    depletion: 'stop-before-failed-consumption',
    population: 'isolated-citizen-growth-and-detached-event-planner',
    calendar: 'isolated-day-transition-and-detached-interval-planner',
    industry: 'shared-foundry-and-fuel-checks-detached-fixed-industry-planner',
    queues: 'native-execution-detached-affordability-event-planner',
    military: 'native',
    randomEvents: 'native'
});

// Pure resource subsystem. Rates are requested deltas per native tick, not
// display diffs (which are rounded and hide dependent resource operations).
// The caller must bound the interval by the next rate-changing event.
export function planResourceInterval(resources, operations, ticks, eventLimit=ticks){
    if(!Number.isSafeInteger(ticks)||ticks<1||!Number.isSafeInteger(eventLimit)||eventLimit<1)
        return {ok:false,reason:'invalid-interval',processed:0};
    const limit=Math.min(ticks,eventLimit);
    try{
        const result=compileIndependentResourceStep(resources,operations).advance(limit);
        return {...result,ok:result.processed>0,requested:ticks,limit,
            boundary:result.processed<limit?'resource-boundary':limit<ticks?'event-boundary':'interval-end'};
    }catch(error){return {ok:false,reason:String(error.message||error),processed:0};}
}

// First production adapter: the audited RNA-only evolution state. No
// population, queues, industry, or random events are approximated here.
// Use the original native bookkeeping for the batch's final dispatcher call.
export function predictOfflineRna(resource,delta,ticks){
    if(!Number.isFinite(delta)||delta<0||!Number.isSafeInteger(ticks)||ticks<2)return null;
    const plan=planResourceInterval({RNA:{amount:resource.amount,max:resource.max}},[{id:'RNA',delta}],ticks);
    return plan.ok&&plan.processed===ticks?plan.amounts.RNA:null;
}

// An adapter's plan is pure and must cover every affected subsystem, or
// return zero/one to request native replay. Never retry after execution:
// a thrown execution may have mutated state, so the clock stops on error.
export function createOfflineProgression({run,planEvolution=()=>1,advanceCivilization=()=>null}){
    return {
        advance(available){
            if(!Number.isSafeInteger(available)||available<1)throw new RangeError('Invalid offline budget');
            const civilization=advanceCivilization(available);
            if(civilization?.ticks)return civilization;
            const proposed=planEvolution(available);
            const ticks=Number.isSafeInteger(proposed)&&proposed>1&&proposed<=available?proposed:1;
            const mode=ticks>1?'evolution':'native';
            const quiet=ticks<available;
            const profile=run(ticks,quiet,ticks>1,true);
            return {ticks,mode,quiet,nativeCalls:1,analyticalTicks:ticks-1,profile,...(mode==='native'&&civilization?.reason?{reason:civilization.reason}:{})};
        }
    };
}

// Alpha 16.2: detached analytical window coordinator. A certificate describes
// a prefix that can be advanced without an unmodelled transition. Each
// provider owns the correctness of its source-derived rates/event horizon.
// Missing coverage is never interpreted as an inactive subsystem.
export const ANALYTICAL_DOMAINS=Object.freeze([
    'population','calendar','industry','queues','military','randomEvents',
    'otherMechanics','bookkeeping'
]);

// This is a planning-only API, not a live adapter. All inputs/providers must
// be detached and side-effect-free (including RNG); retain any sampled event
// in the caller's local model, never resample it when shortening a window.
// Returns resource amounts at ONE common certified prefix. Other state
// projections and event execution must be implemented before live commits.
export function planAnalyticalWindow({available,resources,operations,certificates}={}){
    const fail=(reason,details={})=>({ok:false,processed:0,reason,...details});
    if(!Number.isSafeInteger(available)||available<1)return fail('invalid-interval');
    if(!resources||!Array.isArray(operations))return fail('missing-resource-model');
    for(const domain of ANALYTICAL_DOMAINS)
        if(!certificates||!Object.hasOwn(certificates,domain)||typeof certificates[domain]!=='function')
            return fail('missing-coverage:'+domain);
    let limit=available;
    const horizons=[];
    // Evaluate every certificate against the original horizon: no ordering
    // dependence, no discarded random draws, and explicit simultaneous events.
    for(const domain of ANALYTICAL_DOMAINS){
        let result;
        try{result=certificates[domain](available);}
        catch(error){return fail('certificate-error:'+domain,{detail:String(error.message||error)});}
        if(result?.ok!==true||!Number.isSafeInteger(result.safeTicks)||
            result.safeTicks<0||result.safeTicks>available||
            (result.safeTicks<available&&(typeof result.reason!=='string'||!result.reason)))
            return fail('uncertified:'+domain,{detail:result?.reason||null});
        horizons.push({domain,safeTicks:result.safeTicks,reason:result.reason||null});
        limit=Math.min(limit,result.safeTicks);
    }
    const boundaries=()=>horizons.filter(h=>h.safeTicks===limit&&h.reason);
    if(limit===0)return fail('native-boundary',{boundaries:boundaries()});
    // The native resource primitive is a discrete map, not an ODE. Preserve
    // operation order, clipping and depletion; no extrapolated UI rates.
    const plan=planResourceInterval(resources,operations,limit);
    if(!plan.ok)return fail('resource-boundary',{detail:plan.reason||null});
    if(plan.processed<limit){
        limit=plan.processed;
        horizons.push({domain:'resources',safeTicks:limit,reason:plan.reason||'resource-boundary'});
    }
    return {ok:true,processed:limit,amounts:plan.amounts,boundaries:boundaries(),
        resourceWork:{analyticalResourceTicks:plan.analyticalResourceTicks,
            iterativeResourceSteps:plan.attemptedIterativeResourceSteps}};
}

// Source-derived detached projections. Pinned upstream main.js dispatcher,
// evolution caps and long-loop countdown events; no native state writes.
export function projectLoopCadence(phase,ticks,mid=4,long=20){
    if(![phase,ticks,mid,long].every(Number.isSafeInteger)||phase<0||ticks<0||mid<1||long<mid||long%mid!==0||phase>=long||!Number.isSafeInteger(phase+ticks))return null;
    const end=phase+ticks;
    return {phase:end%long,fastCalls:ticks,midCalls:Math.floor(end/mid)-Math.floor(phase/mid),
        longCalls:Math.floor(end/long),nextMid:mid-end%mid,nextLong:long-end%long};
}

export function sampleCountdownEvent(countdown,u){
    if(!Number.isSafeInteger(countdown)||countdown<0||!Number.isFinite(u)||u<0||u>=1)return null;
    // Native Math.rand(0,t) === 0 otherwise t--. Survival through k
    // checks telescopes to (t-k)/t, so event check is uniform 1..t.
    return countdown===0?1:Math.min(countdown,Math.floor(u*countdown)+1);
}

export function planCountdownEvent({countdown,eventCheck,phase,ticks,long=20}={}){
    const c=projectLoopCadence(phase,ticks,1,long);
    if(!c||!Number.isSafeInteger(countdown)||countdown<0||
        !Number.isSafeInteger(eventCheck)||eventCheck<1||eventCheck>Math.max(1,countdown))return {ok:false,reason:'invalid-countdown'};
    // Stop BEFORE the event tick; native order is fast, mid, callbacks, long.
    const eventTick=long-phase+(eventCheck-1)*long;
    if(!Number.isSafeInteger(eventTick))return {ok:false,reason:'event-overflow'};
    const safeTicks=Math.min(ticks,eventTick-1);
    const checks=projectLoopCadence(phase,safeTicks,1,long).longCalls;
    return {ok:true,safeTicks,countdown:countdown-checks,eventCheck:eventCheck-checks,
        eventTick:eventTick<=ticks?eventTick:null,reason:eventTick<=ticks?'countdown-event':null};
}

export function projectEvolutionCaps(g){
    if(g?.race?.species!=='protoplasm'||!g.evolution||!g.stats?.achieve)return null;
    const e=g.evolution;
    const extinction=g.stats.achieve.mass_extinction?.l??0;
    const count=k=>e[k]?e[k].count:0;
    const [membrane,cell,mitochondria]=['membrane','eukaryotic_cell','mitochondria'].map(count);
    if(![extinction,membrane,cell,mitochondria].every(x=>Number.isSafeInteger(x)&&x>=0))return null;
    const base=100+50*Math.max(0,extinction-1);
    const RNA=base+membrane*(mitochondria*5+5),DNA=base+cell*(mitochondria*10+10);
    return [RNA,DNA].every(Number.isSafeInteger)?{RNA,DNA}:null;
}

// Source-derived RNA/DNA production regimes (pinned main.js 1219-1284).
function evolutionProductionInput(g,multiplier){
    if(g?.race?.species!=='protoplasm'||!g.evolution||!g.tech||!g.stats?.feat||!g.stats?.achieve||
       !Number.isFinite(multiplier)||multiplier<0)return null;
    const e=g.evolution,r=g.race,tech=g.tech.evo;
    const count=k=>e[k]?e[k].count:0;
    const [nucleus,organelles,cell]=['nucleus','organelles','eukaryotic_cell'].map(count);
    if(![nucleus,organelles,cell].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000)||
       (tech!==undefined&&(!Number.isSafeInteger(tech)||tech<0)))return null;
    const prestige=((g.stats.feat.novice&&g.stats.achieve.apocalypse?.l>0)||g.sim)&&
        r.universe!=='bigbang'&&(!r.seeded||r.chose);
    const rank=prestige?(g.sim?5:Math.min(g.stats.achieve.apocalypse.l,g.stats.feat.novice)):0;
    if(!Number.isSafeInteger(rank)||rank<0||typeof g.resource?.DNA?.display!=='boolean')return null;
    return {nucleus,organelles,cell,hasNucleus:!!e.nucleus,hasOrganelles:!!e.organelles,
        hasCell:!!e.eukaryotic_cell,hasMitochondria:!!e.mitochondria,hasMembrane:!!e.membrane,
        hasDna:!!e.dna,tech:tech||0,rapid:!!r.rapid_mutation,rank,dnaDisplay:g.resource.DNA.display,multiplier};
}

export function projectEvolutionProduction(g,ticks,{multiplier,frozenInputs=false,maxRegimes=1024}={}){
    const fail=reason=>({ok:false,processed:0,reason});
    if(frozenInputs!==true||!Number.isSafeInteger(ticks)||ticks<1||
       !Number.isSafeInteger(maxRegimes)||maxRegimes<1||maxRegimes>10000)return fail('uncertified-input');
    const p=evolutionProductionInput(g,multiplier);
    if(!p)return fail('unsupported-evolution');
    // Exact dyadic lattice, so threshold decisions cannot be moved by
    // repeated floating-point addition versus multiplication. Non-grid
    // rates are not certified by this first production model.
    const S=1048576,B=2**45;
    const units=x=>Number.isSafeInteger(x*S)&&Math.abs(x*S)<=B?x*S:null;
    const RNA=g.resource?.RNA,DNA=g.resource?.DNA;
    const caps=projectEvolutionCaps(g);
    if(!caps||!RNA||!DNA||RNA.max!==caps.RNA||DNA.max!==caps.DNA)return fail('capacity-refresh-required');
    const capR=units(RNA.max),capD=units(DNA.max);
    let r=units(RNA.amount),d=units(DNA.amount);
    const organ=units(p.organelles*((p.rapid?2:1)+(p.tech>=2?1:0))*p.multiplier*0.25);
    const bonusR=units((p.rank/2)*0.25*p.multiplier);
    const bonusD=units(p.dnaDisplay?(p.rank/4)*0.25*p.multiplier:0);
    if([r,d,capR,capD,organ,bonusR,bonusD].some(x=>x===null)||r<0||d<0||r>capR||d>capD)return fail('non-exact-production-grid');
    const throughput=(x,y)=>p.hasNucleus&&y<capD?Math.min(p.nucleus,Math.floor(x/(2*S))):0;
    function unlock(x,y){
        if(x>=2*S&&!p.hasDna)return 'dna';
        if(x>=10*S&&!p.hasMembrane)return 'membrane';
        if(y>=4*S&&!p.hasOrganelles)return 'organelles';
        if(p.hasOrganelles&&p.organelles>=2&&!p.hasNucleus)return 'nucleus';
        if(p.hasNucleus&&p.nucleus>=1&&!p.hasCell)return 'eukaryotic_cell';
        if(p.hasCell&&p.cell>=1&&!p.hasMitochondria)return 'mitochondria';
        if(p.hasMitochondria&&!p.tech)return 'evo';
        return null;
    }
    function rates(q){
        const converted=units(q*(p.tech>=5?2:1)*p.multiplier*0.25);
        if(converted===null)return null;
        const consumed=q*S/2;
        // Temporary cap equals starting stock + cap, reduced by consumption.
        // All subsequent operations are nonnegative, so clipping is equivalent
        // to capping their sum BEFORE adding the final net to starting stock.
        return {r:-consumed+Math.min(capR,organ+bonusR),d:Math.min(capD,converted+bonusD)};
    }
    const jump=(x,delta,cap,n)=>{
        if(delta===0)return x;
        if(delta>0&&n>=Math.ceil((cap-x)/delta))return cap;
        if(delta<0&&n>=Math.ceil(x/-delta))return 0;
        return x+delta*n;
    };
    let processed=0,regimes=0,reason='interval-end',event=null;
    while(processed<ticks){
        if(regimes>=maxRegimes){reason='regime-budget';break;}
        const q=throughput(r,d),rate=rates(q);
        if(!rate){reason='non-exact-conversion-grid';break;}
        // Predicate is monotone within fixed throughput: each stock is
        // monotonic and an initially false unlock can only become true once.
        const position=n=>[jump(r,rate.r,capR,n),jump(d,rate.d,capD,n)];
        function boundary(i){
            const [x,y]=position(i);
            if(throughput(x,y)!==q)return 'throughput';
            return unlock(x+rate.r,y+rate.d);
        }
        const first=boundary(0);
        if(first){reason='unlock';event=first;break;}
        let n=ticks-processed;
        if(boundary(n-1)){
            let lo=0,hi=n-1;
            while(hi-lo>1){const mid=lo+Math.floor((hi-lo)/2);if(boundary(mid))hi=mid;else lo=mid;}
            n=hi;
        }
        [r,d]=position(n);processed+=n;regimes++;
    }
    return {ok:processed>0||reason==='unlock',processed,reason,event,
        amounts:{RNA:r/S,DNA:d/S},regimes};
}
