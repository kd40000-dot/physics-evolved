/* SPDX-License-Identifier: MPL-2.0 */
import { compileResourceStep, compileIndependentResourceStep, planTrackedOperation } from './pe-resource-solver.js';
// One synchronous native fast tick at a time; no persistence or state writes.
let active=null;
const retired=new Set(['RNA','DNA','protoplasm']);
export function recordResourceOperation(id,delta,notrack){
    if(!active)return;
    if(active.ops.length>=4096){active.unsupported='operation-limit';return;}
    if(notrack||!Number.isFinite(delta)){active.unsupported='untracked-or-nonfinite';return;}
    active.ops.push({id,delta});
}
// Compare the pure candidate against the actual native operation on the
// live state before allowing the equivalent candidate values to be applied.
// Native execution happens exactly once, including all accounting and effects.
export function verifyTrackedOperation(g,buffers,id,delta,notrack,native){
    const e=active?.experiment;
    if(!e||!active.production||active.production.end!==undefined||!g.settings?.expose)return native();
    const r=g.resource?.[id],b=buffers?.[id];
    const plan=!notrack&&!(id==='Food'&&g.race?.fasting)?planTrackedOperation(id,r,b?.temp_max,delta):null;
    if(!plan){e.fallback++;return native();}
    if(active.replace){
        // Same write order as upstream modRes; no rate caching or deferred writes.
        r.amount=plan.amount;
        r.delta=plan.delta;
        if(plan.mana)r.gen_d=plan.gen_d;
        else if(delta<0&&b.temp_max>=0)b.temp_max=plan.buffer;
        e.replaced++;
        return plan.success;
    }
    const result=native();
    e.checked++;
    const same=Object.is(r.amount,plan.amount)&&Object.is(r.delta,plan.delta)&&Object.is(b.temp_max,plan.buffer)&&Object.is(r.gen_d,plan.gen_d)&&result===plan.success;
    if(!same){
        e.mismatched++;e.enabled=false;active.experiment=null;
        if(e.examples.length<4)e.examples.push({id,requested:delta,predicted:plan,actual:{amount:r.amount,delta:r.delta,buffer:b.temp_max,gen_d:r.gen_d,success:result}});
        return result;
    }
    // Candidate is bit-for-bit equal; avoid redundant writes to reactive state.
    e.applied++;
    return plan.success;
}
const amounts=g=>Object.fromEntries(Object.entries(g.resource||{}).map(([id,r])=>[id,{amount:r?.amount,max:r?.max}]));
const diagnosticValue=v=>Number.isFinite(v)?v:String(v);
const horizons=[4,20,60,240];
const freshReport=()=>({experimental:{enabled:false,mode:'verify',checked:0,applied:0,replaced:0,fallback:0,mismatched:0,reasons:{},examples:[]},timing:{native:{ticks:0,ms:0},replacement:{ticks:0,ms:0}},events:{windows:0,ticks:0,matched:0,mismatched:0,unsupported:0,reasons:{},examples:[],multiplierChanges:0,changes:[],rateChanges:0,unexpectedRateChanges:0},sampled:0,matched:0,mismatched:0,unsupported:0,partial:0,reasons:{},examples:[],production:{sampled:0,matched:0,mismatched:0,unsupported:0,partial:0,operations:0,reasons:{},missingBuffers:{},examples:[]},predictions:Object.fromEntries(horizons.map(n=>[n,{ticks:n,matched:0,mismatched:0,unsupported:0,reasons:{},examples:[],efficiency:{evaluated:0,analyticalTicks:0,iterativeSteps:0,resourceTicks:0,analyticalResourceTicks:0,iterativeResourceSteps:0,attemptedIterativeResourceSteps:0,independentDisagreements:0,blockers:{}},operationChanges:{},changeExamples:[]}]))});
const sameSchema=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(id=>Object.hasOwn(b,id)&&Object.is(a[id].max,b[id].max));
const equalAmount=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(b));
const sameOps=(a,b)=>a.length===b.length&&a.every((op,i)=>op.id===b[i].id&&equalAmount(op.delta,b[i].delta));
export function createResourceTrace(){
    let remaining=0,report=freshReport(),windows=new Map(),eventWindow=null,previousContext=null,previousOps=null;
    function reason(key,example){
        report.reasons[key]=(report.reasons[key]||0)+1;
        if(example&&report.examples.length<8)report.examples.push(example);
    }
    // Each horizon uses independent non-overlapping windows. Only the
    // first tick's ordered operations and initial state feed the solver.
    // Later traces are observed solely to explain divergence. Native
    // mid/long events between ticks remain part of the observed outcome.
    function observe(trace,after,phase,midRatio,longRatio){
        for(const n of horizons){
            const result=report.predictions[n];
            let w=windows.get(n);
            if(!w){
                w={before:trace.before,ops:trace.ops.slice(),count:0,phase,rateChangeAt:null,interTickChangeAt:null,invalid:null,previous:null,midBoundaries:0,longBoundaries:0};
                windows.set(n,w);
            }
            w.count++;
            if(w.previous&&(!sameSchema(w.previous,trace.before)||Object.keys(w.previous).some(id=>!equalAmount(w.previous[id].amount,trace.before[id]?.amount))))w.interTickChangeAt??=w.count;
            if(!sameOps(w.ops,trace.ops)&&w.rateChangeAt===null){
                w.rateChangeAt=w.count;
                const changed=new Set([...w.ops.map(o=>o.id),...trace.ops.map(o=>o.id)]);
                w.operationChanges=[];
                for(const id of changed){
                    const initial=w.ops.filter(o=>o.id===id),observed=trace.ops.filter(o=>o.id===id);
                    if(!sameOps(initial,observed)){
                        result.operationChanges[id]=(result.operationChanges[id]||0)+1;
                        if(w.operationChanges.length<12)w.operationChanges.push({id,initial:initial.map(o=>o.delta).slice(0,32),observed:observed.map(o=>o.delta).slice(0,32)});
                    }
                }
            }
            if(trace.unsupported)w.invalid??=trace.unsupported;
            if(!sameSchema(w.before,trace.before)||!sameSchema(w.before,after))w.invalid??='resource-schema-or-cap-change';
            // Boundaries are counted only when their effects are inside the
            // prediction window, i.e. after the preceding fast tick.
            if(w.count>1&&Number.isInteger(phase)){
                if(midRatio>0&&(phase-1)%midRatio===0)w.midBoundaries++;
                if(longRatio>0&&(phase-1)%longRatio===0)w.longBoundaries++;
            }
            w.previous=after;
            if(w.count<n)continue;
            windows.delete(n);
            let outcome='unsupported',reason=w.invalid,example={startPhase:w.phase,rateChangeAt:w.rateChangeAt,interTickChangeAt:w.interTickChangeAt,midBoundaries:w.midBoundaries,longBoundaries:w.longBoundaries,operationChanges:(w.operationChanges||[]).map(o=>o.id)};
            try{
                if(reason)throw Error(reason);
                const predicted=compileResourceStep(w.before,w.ops).advance(n);
                const independent=compileIndependentResourceStep(w.before,w.ops).advance(n);
                const e=result.efficiency;e.evaluated++;
                e.analyticalTicks+=predicted.analyticalTicks;e.iterativeSteps+=predicted.nativeSteps;
                for(const k of ['resourceTicks','analyticalResourceTicks','iterativeResourceSteps','attemptedIterativeResourceSteps'])e[k]+=independent[k];
                for(const b of independent.blockers)e.blockers[b.id]=(e.blockers[b.id]||0)+b.iterativeSteps;
                const differs=independent.processed!==predicted.processed||Object.keys(w.before).some(id=>!equalAmount(independent.amounts[id],predicted.amounts[id]));
                if(differs)e.independentDisagreements++;
                example.independent={processed:independent.processed,reason:independent.reason,analyticalResourceTicks:independent.analyticalResourceTicks,iterativeResourceSteps:independent.iterativeResourceSteps};
                if(predicted.processed!==n)throw Error(predicted.reason||'incomplete-prediction');
                const mismatch=Object.keys(after).filter(id=>!equalAmount(predicted.amounts[id],after[id].amount));
                outcome=mismatch.length?'mismatched':'matched';
                if(mismatch.length){
                    reason=w.rateChangeAt?'operation-sequence-changed':w.interTickChangeAt?'inter-tick-resource-change':'amount-mismatch';
                    example.resources=mismatch.slice(0,10).map(id=>({id,native:diagnosticValue(after[id].amount),predicted:diagnosticValue(predicted.amounts[id])}));
                }
                example.analyticalTicks=predicted.analyticalTicks;example.nativeSteps=predicted.nativeSteps;
            }catch(e){reason=String(e.message||e);}
            result[outcome]++;
            if(reason){result.reasons[reason]=(result.reasons[reason]||0)+1;}
            if(w.operationChanges?.length&&result.changeExamples.length<2)result.changeExamples.push({startPhase:w.phase,rateChangeAt:w.rateChangeAt,outcome,operations:w.operationChanges});
            if(outcome!=='matched'&&result.examples.length<4)result.examples.push({...example,reason});
        }
    }
    // Prospective fixed-rate windows end BEFORE the next periodic event.
    // No later operation sequence is fed to a prediction. Differences within
    // a window remain mismatches, even if a later resource cap masks them.
    function observeEvent(trace,after){
        const e=report.events,phase=trace.phase,mid=trace.midRatio,long=trace.longRatio;
        if(!Number.isInteger(phase)||phase<1||!(mid>0)||!(long>0))return;
        const boundaryBefore=phase===1||(phase-1)%mid===0||(phase-1)%long===0;
        const context=trace.production?.context;
        if(previousOps&&!sameOps(previousOps,trace.ops)){
            e.rateChanges++;
            if(!boundaryBefore)e.unexpectedRateChanges++;
        }
        if(context&&previousContext&&!Object.is(context.multiplier,previousContext.multiplier)){
            e.multiplierChanges++;
            if(e.changes.length<8)e.changes.push({phase,boundaryBefore,before:previousContext,after:context});
        }
        previousOps=trace.ops.slice();previousContext=context||null;
        if(!eventWindow)eventWindow={before:trace.before,ops:trace.ops.slice(),ticks:0,invalid:null,phase,changed:false,previous:null};
        const w=eventWindow;w.ticks++;
        if(!sameOps(w.ops,trace.ops))w.changed=true;
        if(trace.unsupported||!sameSchema(w.before,trace.before)||!sameSchema(w.before,after))w.invalid=trace.unsupported||'schema-or-cap-change';
        if(w.previous&&Object.keys(w.previous).some(id=>!equalAmount(w.previous[id].amount,trace.before[id]?.amount)))w.invalid='inter-tick-change';
        w.previous=after;
        if(phase%mid!==0&&phase%long!==0&&remaining>0)return;
        eventWindow=null;e.windows++;e.ticks+=w.ticks;
        let outcome='unsupported',why=w.invalid;
        try{
            if(why)throw Error(why);
            const predicted=compileIndependentResourceStep(w.before,w.ops).advance(w.ticks);
            if(predicted.processed!==w.ticks)throw Error(predicted.reason||'incomplete');
            const bad=Object.keys(after).filter(id=>!equalAmount(predicted.amounts[id],after[id].amount));
            // Changed operations invalidate a fixed-rate claim even if endpoint matches.
            outcome=bad.length||w.changed?'mismatched':'matched';
            if(outcome==='mismatched')why=w.changed?'within-window-rate-change':'amount-mismatch';
            if(outcome==='mismatched'&&e.examples.length<4)e.examples.push({phase:w.phase,ticks:w.ticks,reason:why,resources:bad.slice(0,6)});
        }catch(err){why=String(err.message||err);}
        e[outcome]++;
        if(why)e.reasons[why]=(e.reasons[why]||0)+1;
    }
    // The audited income/crafting interval is contiguous, but not assumed
    // pure: native functions can read/change resources or other state.
    // Compare using the interval's actual temporary buffers, not reset caps.
    function observeProduction(trace){
        if(!trace.production)return;
        const p=report.production;p.sampled++;
        const segment=trace.production;
        const ops=trace.ops.slice(segment.start,segment.end);
        p.operations+=ops.length;
        let reason=null;
        if(segment.end===undefined||!segment.after)reason='incomplete-segment';
        else if(trace.unsupported)reason=trace.unsupported;
        else if(!sameSchema(segment.before,segment.after))reason='resource-schema-or-cap-change';
        const reject=(why,details)=>{p.unsupported++;p.reasons[why]=(p.reasons[why]||0)+1;if(details&&p.examples.length<4)p.examples.push({reason:why,resources:details});};
        if(reason){reject(reason);return;}
        const operated=new Set(ops.map(o=>o.id));
        const invalid=Object.entries(segment.before).filter(([id,r])=>!Number.isFinite(r.amount)||!Number.isFinite(r.max)||!Number.isFinite(segment.buffers?.[id]));
        const details=invalid.slice(0,30).map(([id,r])=>({id,amount:diagnosticValue(r.amount),capacity:diagnosticValue(r.max),buffer:diagnosticValue(segment.buffers?.[id]),operated:operated.has(id),nativeAfter:diagnosticValue(segment.after[id].amount)}));
        for(const [id] of invalid)p.missingBuffers[id]=(p.missingBuffers[id]||0)+1;
        if(invalid.some(([id,r])=>operated.has(id)||!Object.is(r.amount,segment.after[id].amount))){reject('invalid-active-segment-buffer',details);return;}
        const excluded=new Set(invalid.map(([id])=>id));
        const a=Object.fromEntries(Object.entries(segment.before).filter(([id])=>!excluded.has(id)).map(([id,r])=>[id,r.amount]));
        if(!Object.keys(a).length){reject('no-comparable-segment-resources',details);return;}
        const cap={...segment.buffers};
        for(const {id,delta} of ops){
            if(!Object.hasOwn(a,id)){reason='unknown-operation';break;}
            let next=a[id]+delta;
            if(cap[id]>=0&&next>cap[id])next=cap[id];
            else if(next<0)next=0;
            a[id]=next;
            if(delta<0&&cap[id]>=0)cap[id]=Math.max(0,cap[id]+delta);
        }
        if(reason){p.unsupported++;p.reasons[reason]=(p.reasons[reason]||0)+1;return;}
        const mismatch=Object.keys(a).filter(id=>!equalAmount(a[id],segment.after[id].amount));
        if(mismatch.length){
            p.mismatched++;
            if(p.examples.length<4)p.examples.push({resources:mismatch.slice(0,10).map(id=>({id,native:diagnosticValue(segment.after[id].amount),predicted:diagnosticValue(a[id])})),operations:ops.length});
        }else if(invalid.some(([id,r])=>!retired.has(id)||!Number.isFinite(r.amount)||!Number.isFinite(r.max)||segment.buffers?.[id]!==undefined)){p.partial++;reject('partial-match-inactive-invalid-buffer',details);}else p.matched++;
    }
    return {
        isSampling(){return remaining>0;},
        experimentalEnabled(){return report.experimental.enabled;},
        startExperimental(count=480,replace=false){this.start(count);report.experimental.enabled=true;report.experimental.mode=replace?'replacement':'verify';},
        markProduction(g,getBuffers,context){if(active)active.production={before:amounts(g),buffers:getBuffers(),start:active.ops.length,context:context?.()};},
        markProductionEnd(g){if(active?.production){active.production.end=active.ops.length;active.production.after=amounts(g);}},
        start(count=100){remaining=Math.max(0,Math.min(2000,Math.floor(Number(count)||0)));active=null;report=freshReport();windows.clear();eventWindow=null;previousContext=null;previousOps=null;},
        stop(){remaining=0;active=null;windows.clear();eventWindow=null;previousContext=null;previousOps=null;report.experimental.enabled=false;},
        snapshot(){return structuredClone({...report,remaining});},
        begin(g,phase=null,midRatio=0,longRatio=0){
            if(!remaining)return;
            active={before:amounts(g),ops:[],replace:report.experimental.enabled&&report.experimental.mode==='replacement'&&!!g.settings?.expose&&report.sampled%2===1,experiment:report.experimental.enabled?report.experimental:null,phase,midRatio,longRatio,unsupported:g.race?.fasting?'fasting':null};
        },
        startTiming(){if(active)active.started=performance.now();},
        end(g){
            if(!active)return;
            const trace=active;active=null;remaining--;report.sampled++;
            if(trace.started!==undefined){const bucket=report.timing[trace.replace?'replacement':'native'];bucket.ticks++;bucket.ms+=performance.now()-trace.started;}if(!remaining)report.experimental.enabled=false;
            const after=amounts(g);
            observeProduction(trace);
            observe(trace,after,trace.phase,trace.midRatio,trace.longRatio);
            observeEvent(trace,after);
            try{
                if(trace.unsupported)throw Error(trace.unsupported);
                if(Object.keys(after).length!==Object.keys(trace.before).length||Object.keys(after).some(id=>!Object.hasOwn(trace.before,id)||!Object.is(after[id].max,trace.before[id].max)))throw Error('resource-schema-or-cap-change');
                const invalid=Object.entries(trace.before).filter(([id,r])=>!Number.isFinite(r.max)||!Number.isFinite(r.amount)||r.amount<0||(r.max>=0&&r.amount>r.max));
                const invalidIds=new Set(invalid.map(([id])=>id));
                const operated=new Set(trace.ops.map(op=>op.id));
                const blocked=invalid.filter(([id,r])=>operated.has(id)||!Object.is(after[id].amount,r.amount));
                const resourceDetails=invalid.slice(0,20).map(([id,r])=>({id,amount:diagnosticValue(r.amount),capacity:diagnosticValue(r.max),nativeAfter:diagnosticValue(after[id].amount),operated:operated.has(id)}));
                if(blocked.length){report.unsupported++;reason('invalid-active-resource',{resources:resourceDetails});return;}
                const comparable=Object.fromEntries(Object.entries(trace.before).filter(([id])=>!invalidIds.has(id)));
                if(!Object.keys(comparable).length){report.unsupported++;reason('no-comparable-resources',{resources:resourceDetails});return;}
                const predicted=compileResourceStep(comparable,trace.ops).advance(1);
                if(predicted.processed!==1)throw Error('depletion-or-unsupported');
                const mismatch=Object.keys(comparable).filter(id=>!Number.isFinite(after[id].amount)||Math.abs(after[id].amount-predicted.amounts[id])>1e-8*Math.max(1,Math.abs(after[id].amount)));
                if(mismatch.length){
                    report.mismatched++;
                    reason('amount-mismatch',{resources:mismatch.slice(0,10).map(id=>({id,native:after[id].amount,predicted:predicted.amounts[id]})),operations:trace.ops.length});
                }else if(invalid.length){report.unsupported++;report.partial++;reason('partial-match-inactive-invalid-resource',{resources:resourceDetails,compared:Object.keys(comparable).length});}
                else report.matched++;
            }catch(e){report.unsupported++;reason(String(e.message||e));}
        }
    };
}
