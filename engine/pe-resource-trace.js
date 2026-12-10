/* SPDX-License-Identifier: MPL-2.0 */
import { compileResourceStep } from './pe-resource-solver.js';
// One synchronous native fast tick at a time; no persistence or state writes.
let active=null;
export function recordResourceOperation(id,delta,notrack){
    if(!active)return;
    if(active.ops.length>=4096){active.unsupported='operation-limit';return;}
    if(notrack||!Number.isFinite(delta)){active.unsupported='untracked-or-nonfinite';return;}
    active.ops.push({id,delta});
}
const amounts=g=>Object.fromEntries(Object.entries(g.resource||{}).map(([id,r])=>[id,{amount:r.amount,max:r.max}]));
export function createResourceTrace(){
    let remaining=0,report={sampled:0,matched:0,mismatched:0,unsupported:0,reasons:{},examples:[]};
    function reason(key,example){
        report.reasons[key]=(report.reasons[key]||0)+1;
        if(example&&report.examples.length<8)report.examples.push(example);
    }
    return {
        start(count=100){remaining=Math.max(0,Math.min(2000,Math.floor(Number(count)||0)));active=null;report={sampled:0,matched:0,mismatched:0,unsupported:0,reasons:{},examples:[]};},
        stop(){remaining=0;active=null;},
        snapshot(){return structuredClone({...report,remaining});},
        begin(g){
            if(!remaining)return;
            active={before:amounts(g),ops:[],unsupported:g.race?.fasting?'fasting':null};
        },
        end(g){
            if(!active)return;
            const trace=active;active=null;remaining--;report.sampled++;
            try{
                if(trace.unsupported)throw Error(trace.unsupported);
                const after=amounts(g);
                if(Object.keys(after).length!==Object.keys(trace.before).length||Object.keys(after).some(id=>!trace.before[id]||after[id].max!==trace.before[id].max))throw Error('resource-schema-or-cap-change');
                const predicted=compileResourceStep(trace.before,trace.ops).advance(1);
                if(predicted.processed!==1)throw Error('depletion-or-unsupported');
                const mismatch=Object.keys(after).filter(id=>!Number.isFinite(after[id].amount)||Math.abs(after[id].amount-predicted.amounts[id])>1e-8*Math.max(1,Math.abs(after[id].amount)));
                if(mismatch.length){
                    report.mismatched++;
                    reason('amount-mismatch',{resources:mismatch.slice(0,10).map(id=>({id,native:after[id].amount,predicted:predicted.amounts[id]})),operations:trace.ops.length});
                }else report.matched++;
            }catch(e){report.unsupported++;reason(String(e.message||e));}
        }
    };
}
