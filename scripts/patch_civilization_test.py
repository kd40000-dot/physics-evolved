#!/usr/bin/env python3
# CI-only browser fixture. Never called by the Android build workflow.
from pathlib import Path
import shutil
import sys

upstream = Path(sys.argv[1]) / 'src'
engine = Path(__file__).resolve().parents[1] / 'engine'
for source in engine.glob('pe-terrestrial*.js'):
    shutil.copyfile(source, upstream / source.name)

actions = upstream / 'actions.js'
s = actions.read_text()
assert s.count('function sentience(){') == 1
actions.write_text(s + '''
// Synthetic CI initialization, never present in signed application bundles.
export function peTestSentience(){
    if(global.race.species !== 'protoplasm') throw Error('fresh game required');
    global.race.species='sporgar';
    global.race.universe='standard';
    global.tech.evo_fungi=2;
    sentience();
}
// Synthetic tech grants bypass the normal research action's struct creation.
// Use the native unlock predicates and native zero-count defaults, not dummy
// objects or a patch to the production renderer.
export function peTestInitUnlockedCity(){
    const initialized=[];
    for(const [id,action] of Object.entries(actions.city)){
        if(typeof action.struct !== 'function' || !checkCityRequirements(id) ||
            !checkTechQualifications(action,id)) continue;
        const {p}=action.struct();
        if(!global[p[1]].hasOwnProperty(p[0])){
            initStruct(action);
            initialized.push(id);
        }
    }
    console.log('PE fixture: native zero-count structures '+JSON.stringify(initialized));
    // Match the exact precondition of native setAction for every eligible
    // powered building so invalid fixtures fail before saving/reloading.
    for(const [id,action] of Object.entries(actions.city)){
        if(!action.powered || !checkCityRequirements(id) ||
            !checkTechQualifications(action,id))continue;
        if(!global[action.region||'city']?.[id])
            throw Error('Missing native powered structure: '+id);
    }
}
// Evaluate costs in native order, mirroring timeCheck's exclusions.
// Called only by the synthetic test; no user save or live mutation.
export function peTestCityCosts(){
    const snapshot={};
    for(const id of Object.keys(global.city)){
        const action=actions.city[id];
        if(!action?.cost||!global.city[id])continue;
        const costs=action.doNotAdjustCost?action.cost:adjustCosts(action,false);
        snapshot[id]=[];
        for(const res of Object.keys(costs)){
            if(Object.hasOwn(global.prestige,res)||['Morale','HellArmy','Structs','Bool','Army','Troops'].includes(res))continue;
            const cost=Number(costs[res]());
            if(!(cost>0))continue;
            const key=res==='Species'?global.race.species:res;
            if(!global.resource[key]||!Number.isFinite(cost))throw Error('Unsupported fixture cost: '+id+':'+res);
            snapshot[id].push([key,cost]);
        }
    }
    return snapshot;
}
''')

# Hook the actual clock AFTER debit and report accounting, before the next
# dispatch. The test can simulate a pause/checkpoint at this exact boundary.
# This patch is used only by the isolated browser validation bundle.
clock = upstream / 'pe-clock.js'
clock_source = clock.read_text()
debit_anchor = '                    if(performance.now()>=deadline)break;'
assert clock_source.count(debit_anchor) == 1
clock.write_text(clock_source.replace(debit_anchor,
    '                    if(window.peCivilizationTest?.afterClockDebit?.())break;\n'+debit_anchor,1))

main = upstream / 'main.js'
s = main.read_text()
# Keep native cyclic dependency initialization order unchanged.
anchor = 'import { peHasCallbacks, actions, updateDesc,'
assert s.count(anchor) == 1
s = s.replace(anchor, 'import { peTestSentience, peTestInitUnlockedCity, peTestCityCosts, peHasCallbacks, actions, updateDesc,', 1)
# Use the actual clock and policy with an explicitly opted-in fixture adapter.
# Retain the production adapter for every other test and all signed builds.
clock_adapter = 'advanceCivilization: createCivilizationAdapter('
assert s.count(clock_adapter) == 1
s = s.replace(clock_adapter, 'advanceCivilization: peTestClockAdapter(createCivilizationAdapter(', 1)
adapter_end = 'power_generated}) }), advanceEvolution:'
assert s.count(adapter_end) == 1
s = s.replace(adapter_end, 'power_generated}) })), advanceEvolution:', 1)
complete = "onComplete: report => messageQueue('Offline progression: '+timeFormat(report.processed/1000)+' processed.', 'success', false, ['progress'])"
assert s.count(complete) == 1
s = s.replace(complete, 'onComplete: peTestClockComplete', 1)
# CI only: force the two event checks without replacing native event
# pools, seeded selection, reset, effects, or the surrounding dispatcher.
major = 'peMajorDecision === null ? Math.rand(0,global.event.t) === 0 : peMajorDecision'
minor = 'Math.rand(0,global.m_event.t) === 0'
assert s.count(major) == 1 and s.count(minor) == 1
s = s.replace(major, 'peTestEventDecisions === null ? (' + major + ') : peTestEventDecisions.major', 1)
s = s.replace(minor, 'peTestEventDecisions === null ? (' + minor + ') : peTestEventDecisions.minor', 1)
# Production patch already imports the detached projector for its read-only preview.
s += "\nimport { resolveTerrestrialEventBoundary, continueTerrestrialEventSchedules } from './pe-terrestrial-boundary.js';\n"
s += '''
// The fixture is derived from a fresh native game, not any user's save.
function peTestRuntime(){
    return JSON.parse(JSON.stringify({
        firstRun,callbacks:peHasCallbacks(),geneSequence:gene_sequence,quantumLevel:quantum_level,
        acceleratedTime:atrack.t,kplv,moraleCap,
        buffers:Object.fromEntries(Object.entries(tmp_vars.resource).map(([id,r])=>[id,r.temp_max])),
        p_on,support_on,int_on,gal_on,spire_on,power_generated,active_rituals
    }));
}
function peTestOtherRuntime(){
    return JSON.parse(JSON.stringify({breakdown,tmp_vars}));
}
// CI-only in-place scalar transaction. Never install a detached projection
// as a new global object: Vue and native modules retain object references.
// Reject structural edits, stale bases and unsupported runtime writes.
// No time-clock debit or persisted reserve mutation is authorized here.
function peTestSnapshot(){
    return {phase:loopTick,firstRun,callbacks:peHasCallbacks(),state:JSON.parse(JSON.stringify(global)),
        runtime:peTestRuntime(),otherRuntime:peTestOtherRuntime()};
}
function peTestScalarWrites(target,before,after,path=[],writes=[]){
    const object=x=>x!==null&&typeof x==='object';
    if(object(before)||object(after)){
        if(!object(before)||!object(after)||!object(target)||
            Array.isArray(before)!==Array.isArray(after)||
            Object.keys(before).length!==Object.keys(after).length||
            Object.keys(before).some(k=>!Object.hasOwn(after,k)||!Object.hasOwn(target,k)))
            throw Error('Unsupported structural change: '+path.join('.'));
        for(const k of Object.keys(before)){
            if(object(before[k])||object(after[k]))peTestScalarWrites(target[k],before[k],after[k],[...path,k],writes);
            else if(!Object.is(before[k],after[k])){
                if(!Object.is(target[k],before[k]))throw Error('Stale field: '+[...path,k].join('.'));
                if(typeof after[k]==='number'&&!Number.isFinite(after[k]))throw Error('Nonfinite projected field');
                writes.push({target,key:k,before:before[k],after:after[k]});
            }
        }
        return writes;
    }
    throw Error('Expected object root');
}
let pePendingProjection=null;
let peTestEventDecisions=null;
let peTestClockMode=false,peTestClockDispatch=false,peTestInterrupt=false,peTestClockLeaps=0;
function peTestClockAdapter(original){
    return available=>{
        if(!peTestClockMode)return original(available);
        // Keep the final native tick visible. Any unsupported prefix is
        // handled by the real policy, not silently counted as analytical.
        if(firstRun||available<2||peHasCallbacks())return {reason:'fixture-native-fallback'};
        const test=window.peCivilizationTest,prepared=test.prepare(available-1);
        if(!prepared.ok)return {reason:prepared.reason||'fixture-plan-rejected'};
        peTestClockDispatch=true;
        try{
            const committed=test.commit();
            if(!committed.ok)return {reason:committed.reason};
            peTestClockLeaps++;
            return {ticks:committed.processed,mode:'civilization',quiet:true,nativeCalls:0,
                analyticalTicks:committed.processed,profile:null};
        }finally{peTestClockDispatch=false;}
    };
}
function peTestClockComplete(report){
    messageQueue('Offline progression: '+timeFormat(report.processed/1000)+' processed.', 'success', false, ['progress']);
    if(peTestClockMode)global.settings.pause=true;
}
window.peCivilizationTest = {
    initialize(bank=0){
        window.peTimeClock.setRunning(false);
        peTestSentience();
        global.tech={primitive:3,compost:4,housing:3,currency:2,storage:2,axe:4,banking:2,
            mining:4,science:5,military:3,s_lodge:1,cement:3,hammer:3,armor:2,govern:1,foundry:5,
            pickaxe:3,spy:1,theatre:3,container:2,saw:2,trade:1,smelting:2,mercs:1,explosives:2,
            alumina:1,medic:1,high_tech:3,boot_camp:1,steel_container:1,oil:1};
        Object.assign(global.city,{biome:'grassland',ptrait:[],geology:{},sun:0,hot:0,cold:0});
        Object.assign(global.city.calendar,{year:2,day:31,season:1,weather:1,temp:1,wind:0,moon:0,orbit:120});
        const structures={compost:{count:25,on:25},basic_housing:{count:65},shed:{count:50},
            rock_quarry:{count:8},lumber_yard:{count:6},coal_power:{count:3,on:3},
            wardenclyffe:{count:8,on:4},apartment:{count:2,on:2},garrison:{count:3,on:3},
            cement_plant:{count:4},smelter:{count:4,cap:4,Wood:2,Coal:2,Iron:3,Steel:1},
            sawmill:{count:8},metal_refinery:{count:3},mine:{count:8},coal_mine:{count:8},
            oil_well:{count:10},library:{count:8},university:{count:10},bank:{count:4},
            amphitheatre:{count:6},foundry:{count:4,crafting:4,Plywood:1,Brick:1,Wrought_Iron:1,Sheet_Metal:1},
            storage_yard:{count:10},warehouse:{count:10}};
        for(const [id,v] of Object.entries(structures)){
            initStruct(actions.city[id]);Object.assign(global.city[id],v);
        }
        // 75 citizens, exactly filled housing; fixed full garrison.
        const workers={unemployed:9,lumberjack:12,quarry_worker:10,miner:8,coal_miner:8,craftsman:4,
            cement_worker:3,entertainer:6,professor:8,scientist:6,banker:1};
        for(const id of Object.keys(job_desc)){
            if(!global.civic[id])continue;
            const n=workers[id]||0;
            Object.assign(global.civic[id],{workers:n,assigned:n,display:id in workers});
        }
        Object.assign(global.civic,{d_job:'unemployed',homeless:0});
        Object.assign(global.civic.govern,{type:'democracy',fr:0,rev:0});
        // Native mid-loop clears workers of hidden jobs, including garrison.
        Object.assign(global.civic.garrison,{display:true,disabled:false,workers:8,max:8,wounded:0,crew:0,protest:0,fatigue:0,m_use:0});
        global.civic.taxes.tax_rate=20;
        for(const f of Object.values(global.civic.foreign))Object.assign(f,{trn:0,sab:0});
        global.race.pet={type:'dog',event:0,pet:0};
        const visible=['Food','Lumber','Stone','Money','Knowledge','Furs','Copper','Iron','Aluminium',
            'Cement','Coal','Oil','Steel','Plywood','Brick','Wrought_Iron','Sheet_Metal','sporgar'];
        for(const [id,r] of Object.entries(global.resource)){
            Object.assign(r,{amount:0,delta:0,diff:0,display:visible.includes(id)});
        }
        for(const id of visible)global.resource[id].amount=id==='sporgar'?75:id==='Steel'?40:500;
        Object.assign(global.resource.sporgar,{max:75});
        global.city.powered=true;
        global.power=['city:wardenclyffe','city:apartment'];
        global.stats.days=200;global.stats.tdays=0;global.stats.current=Date.now();
        global.event={t:999,l:false};global.m_event={t:850,l:false};
        Object.assign(global.settings,{showResearch:true,showCivic:true,showIndustry:true,showResources:true,
            showMarket:true,showStorage:true,showPowerGrid:true,showMil:true,lowPowerBalance:false,
            expose:false,pause:true,at:0,peExperimentalOffline:false,
            peTime:{version:2,bank,phase:0,session:null,report:null}});
        global.queue.queue=[];global.r_queue.queue=[];
        peTestInitUnlockedCity();
        window.peTimeClock.shutdown();
        save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
    },
    inspect(){
        return {population:global.resource.sporgar,homeless:global.civic.homeless,
            defaultJob:global.civic.d_job,garrison:global.civic.garrison,
            power:global.city.power,powerTotal:global.city.power_total,priority:global.power,
            jobs:Object.fromEntries(Object.keys(job_desc).map(id=>[id,global.civic[id]])),
            food:global.resource.Food,coal:global.resource.Coal,
            apartment:global.city.apartment,wardenclyffe:global.city.wardenclyffe};
    },
    run(ticks,verifyCosts=false,keepClock=false){
        // Synchronous native dispatch, no live reserve or real-time scheduling.
        if(keepClock)window.peTimeClock.setRunning(false);
        else window.peTimeClock.shutdown();
        webWorker.s=true;
        const costSnapshot=verifyCosts?JSON.stringify(peTestCityCosts()):null;
        try{
            for(let i=0;i<ticks;i++){
                peRunClock(1,true,false,false);
                if(verifyCosts&&JSON.stringify(peTestCityCosts())!==costSnapshot)
                    throw Error('Fixture city costs changed at tick '+(i+1));
            }
        }finally{webWorker.s=false;}
        return peTestSnapshot();
    },
    snapshot(){return peTestSnapshot();},
    preview(){
        const previous=global.settings.expose;
        global.settings.expose=true;
        try{
            const before=peTestSnapshot(),result=window.peTerrestrialPreview();
            if(JSON.stringify(peTestSnapshot())!==JSON.stringify(before))throw Error('Preview mutated engine state');
            return result;
        }finally{global.settings.expose=previous;}
    },
    startClock(interrupt=false){
        peTestClockMode=true;peTestInterrupt=interrupt;peTestClockLeaps=0;
        global.settings.pause=false;
        window.peTimeClock.setRunning(true);
    },
    afterClockDebit(){
        if(!peTestClockMode||!peTestInterrupt||!peTestClockLeaps)return false;
        peTestInterrupt=false;
        global.settings.pause=true;
        return true;
    },
    saved(){return JSON.parse(LZString.decompressFromUTF16(save.getItem('evolved')));},
    clockLeaps(){return peTestClockLeaps;},
    prepare(ticks,schedules={}){
        pePendingProjection=null;
        const before=peTestSnapshot(),plan=this.project(ticks,schedules);
        if(!plan.ok||!plan.projectedRuntime)return {ok:false,reason:plan.reason};
        pePendingProjection={before,plan};
        return {ok:true,processed:plan.processed,phase:plan.phase,schedules:plan.schedules,boundaries:plan.boundaries};
    },
    commit(){
        const pending=pePendingProjection;
        pePendingProjection=null; // single use, even on rejection
        if(!pending)return {ok:false,reason:'no-prepared-projection'};
        const {before,plan}=pending;
        if((webWorker.s&&!peTestClockDispatch)||peHasCallbacks()||JSON.stringify(peTestSnapshot())!==JSON.stringify(before))
            return {ok:false,reason:'stale-projection'};
        const writes=peTestScalarWrites(global,before.state,plan.projectedState);
        const rt=plan.projectedRuntime;
        // Only these runtime fields can change in the certified test scope.
        const allowed=new Set(['buffers','kplv','moraleCap']);
        for(const key of Object.keys(before.runtime)){
            if(!allowed.has(key)&&JSON.stringify(before.runtime[key])!==JSON.stringify(rt[key]))
                throw Error('Unsupported runtime change: '+key);
        }
        for(const [id,value] of Object.entries(rt.buffers)){
            const target=tmp_vars.resource[id];
            if(!target||!Number.isFinite(value)||target.temp_max!==before.runtime.buffers[id])
                throw Error('Invalid buffer transaction: '+id);
            if(target.temp_max!==value)writes.push({target,key:'temp_max',before:target.temp_max,after:value});
        }
        const original={phase:loopTick,kplv,moraleCap};
        const applied=[];
        try{
            for(const w of writes){applied.push(w);w.target[w.key]=w.after;}
            loopTick=plan.phase;kplv=rt.kplv;moraleCap=rt.moraleCap;
            const actual=peTestSnapshot();
            if(JSON.stringify(actual.state)!==JSON.stringify(plan.projectedState)||
                JSON.stringify(actual.runtime)!==JSON.stringify(rt)||actual.phase!==plan.phase)
                throw Error('Projected readback mismatch');
            return {ok:true,processed:plan.processed,writes:writes.length,snapshot:actual,schedules:plan.schedules};
        }catch(error){
            for(const w of applied.reverse())w.target[w.key]=w.before;
            loopTick=original.phase;kplv=original.kplv;moraleCap=original.moraleCap;
            if(JSON.stringify(peTestSnapshot())!==JSON.stringify(before))throw Error('Projection rollback mismatch');
            return {ok:false,reason:String(error.message||error)};
        }
    },
    nativeEventTick(decisions){
        if(loopTick!==19||webWorker.s||typeof decisions?.major!=='boolean'||typeof decisions?.minor!=='boolean')
            throw Error('Invalid event test dispatch');
        peTestEventDecisions=decisions;
        try{return this.run(1);}
        finally{peTestEventDecisions=null;}
    },
    scheduledEventTick(schedules){
        const resolved=resolveTerrestrialEventBoundary(global,{phase:loopTick,schedules});
        if(!resolved.ok)return resolved;
        const before={major:global.event.t,minor:global.m_event.t};
        const snapshot=this.nativeEventTick(resolved.decisions);
        const next=continueTerrestrialEventSchedules(global,{before,decisions:resolved.decisions,schedules});
        if(!next.ok)throw Error(next.reason);
        return {ok:true,snapshot,decisions:resolved.decisions,schedules:next.schedules};
    },
    project(ticks,schedules={}){
        const p=projectOrdinarySporgar(JSON.parse(JSON.stringify(global)),{
            ticks,phase:loopTick,astroSign:astrologySign(),summerEvent:Boolean(eventActive('summer')),
            frozenExternal:true,detachedRegime:{calendarDay:advanceCalendarDay,randomAt:()=>.99,schedules,
                affordability:{costs:peTestCityCosts(),format:timeFormat,frozenCosts:true},runtime:peTestRuntime()}
        });
        return p;
    }
};
'''
main.write_text(s)
