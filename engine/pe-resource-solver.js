/* SPDX-License-Identifier: MPL-2.0 */
// Experimental pure solver for fixed, ordered resource operations.
// Native buffer semantics: temporary cap starts at max + current amount,
// consumption reduces the temporary cap, final amounts clamp to real cap.
// No live state mutation, random events, rate inference or queue execution.
export function compileResourceStep(resources, operations) {
    const ids=Object.keys(resources);
    const index=new Map(ids.map((id,i)=>[id,i]));
    const caps=ids.map(id=>resources[id].max);
    // Native resetResBuffer/modRes and final clamp treat every finite negative
    // capacity as uncapped; -2 is used for Genes and other special resources.
    for(let i=0;i<caps.length;i++)if(!Number.isFinite(caps[i]))throw new RangeError('Invalid capacity: '+ids[i]+' ('+String(caps[i])+')');
    const ops=operations.map(({id,delta})=>{
        if(!index.has(id)||!Number.isFinite(delta))throw new RangeError('Invalid operation');
        return {i:index.get(id),delta};
    });
    const initial=ids.map((id,i)=>{
        const x=resources[id].amount;
        if(!Number.isFinite(x)||x<0||(caps[i]>=0&&x>caps[i]))throw new RangeError('Invalid amount: '+id+' ('+String(x)+', max '+String(caps[i])+')');
        return x;
    });
    // For each resource, derive a safe interior interval on which all
    // ordered operations succeed without temporary-cap clipping.
    const net=ids.map(()=>0),lower=ids.map(()=>0),upper=caps.map(c=>c<0?Infinity:c);
    const supported=ids.map(()=>true);
    const consumed=ids.map(()=>0);
    for(const {i,delta} of ops){
        net[i]+=delta;
        lower[i]=Math.max(lower[i],-net[i]);
        if(caps[i]>=0){
            // With a positive cap, initial amount cancels out of the
            // inequality until the temporary cap itself hits zero.
            if(caps[i]===0||net[i]>caps[i]-consumed[i])supported[i]=false;
            if(delta<0){
                consumed[i]-=delta;
                lower[i]=Math.max(lower[i],consumed[i]-caps[i]);
            }
        }
    }
    function step(a){
        const temp=caps.map((c,i)=>c>0?c+a[i]:c);
        const b=a.slice();const failed=[];
        for(const {i,delta} of ops){
            let next=b[i]+delta;
            if(next>temp[i]&&temp[i]>=0)next=temp[i];
            else if(next<0){next=0;failed.push(ids[i]);}
            b[i]=next;
            if(delta<0&&temp[i]>=0)temp[i]=Math.max(0,temp[i]+delta);
        }
        for(let i=0;i<b.length;i++)if(caps[i]>=0)b[i]=Math.min(b[i],caps[i]);
        return {amounts:b,failed};
    }
    function safeTicks(a,limit){
        let n=limit;
        for(let i=0;i<a.length;i++){
            if(!supported[i]||a[i]<lower[i]||a[i]>upper[i])return 0;
            const d=net[i];
            if(d<0)n=Math.min(n,Math.floor((a[i]-lower[i])/-d)+1);
            // Do not cross a storage boundary within an analytical batch.
            if(d>0&&caps[i]>=0)n=Math.min(n,Math.floor((caps[i]-a[i])/d));
            if(d<0)n=Math.min(n,Math.floor(a[i]/-d));
        }
        return Math.max(0,n);
    }
    // Stop at the first failed consumption: its caller must recompute
    // dependent production, population, or crafting before continuing.
    // The failed tick is NOT committed, and the original input is untouched.
    function advance(ticks,{maxNativeSteps=1024}={}){
        if(!Number.isSafeInteger(ticks)||ticks<0||!Number.isSafeInteger(maxNativeSteps)||maxNativeSteps<0)throw new RangeError('Invalid tick budget');
        let a=initial.slice(),processed=0,analyticalTicks=0,nativeSteps=0,reason=null;
        while(processed<ticks){
            const n=safeTicks(a,ticks-processed);
            if(n>1){
                a=a.map((x,i)=>x+net[i]*n);
                if(a.some((x,i)=>!Number.isFinite(x)||x<0||(caps[i]>=0&&x>caps[i])))throw new RangeError('Batch arithmetic outside bounds');
                processed+=n;analyticalTicks+=n;continue;
            }
            if(nativeSteps>=maxNativeSteps){reason='native-budget';break;}
            const result=step(a);nativeSteps++;
            if(result.failed.length){reason='depletion:'+result.failed.join(',');break;}
            // A fixed point is stable for the entire fixed-operation model.
            if(result.amounts.every((x,i)=>x===a[i])){
                analyticalTicks+=ticks-processed-1;processed=ticks;break;
            }
            a=result.amounts;processed++;
        }
        return {amounts:Object.fromEntries(ids.map((id,i)=>[id,a[i]])),processed,analyticalTicks,nativeSteps,reason};
    }
    return {advance};
}

// Only called inside the previously guarded RNA-only native batch.
// Preserve the native scaled modRes path if a prediction is unavailable.
export function predictLinearRna(resource,delta,ticks){
    if(!Number.isFinite(delta)||delta<0||!Number.isSafeInteger(ticks)||ticks<2)return null;
    try{
        const result=compileResourceStep({RNA:{amount:resource.amount,max:resource.max}},[{id:'RNA',delta}]).advance(ticks);
        return result.processed===ticks?result.amounts.RNA:null;
    }catch{return null;}
}

// Fixed requested deltas are independent by resource, not by recipe.
// Never infer that real production rates are independent. If any resource
// fails, all amounts must describe the same prefix of completed ticks.
export function compileIndependentResourceStep(resources,operations){
    const groups=new Map(Object.keys(resources).map(id=>[id,[]]));
    for(const op of operations){
        if(!groups.has(op.id))throw new RangeError('Invalid operation');
        groups.get(op.id).push(op);
    }
    const solvers=Array.from(groups,([id,ops])=>[id,compileResourceStep({[id]:resources[id]},ops)]);
    return {advance(ticks,options={}){
        if(!Number.isSafeInteger(ticks)||ticks<0)throw new RangeError('Invalid tick budget');
        const results=solvers.map(([id,solver])=>({id,...solver.advance(ticks,options)}));
        const processed=results.reduce((n,r)=>Math.min(n,r.processed),ticks);
        const reason=results.filter(r=>r.processed===processed&&r.reason).map(r=>r.id+':'+r.reason).join(';')||null;
        const aligned=results.map((r,i)=>r.processed===processed?r:{id:r.id,...solvers[i][1].advance(processed,options)});
        if(aligned.some(r=>r.processed!==processed))throw Error('Independent prefix alignment failed');
        const resourceTicks=processed*aligned.length;
        return {amounts:Object.fromEntries(aligned.map(r=>[r.id,r.amounts[r.id]])),processed,reason,resourceTicks,
            analyticalResourceTicks:aligned.reduce((n,r)=>n+r.analyticalTicks,0),
            iterativeResourceSteps:aligned.reduce((n,r)=>n+r.nativeSteps,0),
            // Include the actual extra work of any prefix realignment.
            attemptedIterativeResourceSteps:results.reduce((n,r)=>n+r.nativeSteps,0)+aligned.reduce((n,r,i)=>n+(r===results[i]?0:r.nativeSteps),0),
            blockers:aligned.filter(r=>r.nativeSteps>0).sort((a,b)=>b.nativeSteps-a.nativeSteps).slice(0,12).map(r=>({id:r.id,analyticalTicks:r.analyticalTicks,iterativeSteps:r.nativeSteps}))};
    }};
}

// Exact arithmetic for one tracked native modRes call. No rate caching,
// batching, direct state writes or implicit rounding.
export function planTrackedOperation(id,resource,buffer,delta){
    if(!resource||!Number.isFinite(resource.amount)||!Number.isFinite(resource.delta)||!Number.isFinite(buffer)||!Number.isFinite(delta))return null;
    const mana=id==='Mana'&&delta>0;
    if(mana&&!Number.isFinite(resource.gen_d))return null;
    let amount=resource.amount+delta,success=true;
    if(amount>buffer&&buffer>=0)amount=buffer;
    else if(amount<0){amount=0;success=false;}
    const accounting=resource.delta+delta;
    const nextBuffer=!mana&&delta<0&&buffer>=0?Math.max(0,buffer+delta):buffer;
    const generation=mana?resource.gen_d+delta:resource.gen_d;
    if(!Number.isFinite(amount)||!Number.isFinite(accounting)||!Number.isFinite(nextBuffer)||(mana&&!Number.isFinite(generation)))return null;
    return {amount,delta:accounting,buffer:nextBuffer,gen_d:generation,success,mana};
}

// Exact constant-delta binary64 recurrence; detached until wider multi-operation coverage is certified.
export function advanceConstantFloat({amount,max,delta,ticks,maxProbes=4096}={}){
    const fail=reason=>({ok:false,processed:0,reason});
    if(![amount,max,delta].every(Number.isFinite)||amount<0||max>=0&&amount>max||
        !Number.isSafeInteger(ticks)||ticks<0||!Number.isSafeInteger(maxProbes)||maxProbes<1)return fail('invalid-float-window');
    // Within a binary64 exponent band, values lie on a uniform grid.
    // Addition of a fixed binary64 delta has a constant integer-grid stride,
    // except half-ulp ties: after one tie the mantissa is even. Two equal
    // observed strides certify the same recurrence until the band edge.
    const bits=new DataView(new ArrayBuffer(8));
    function band(x){
        bits.setFloat64(0,x);
        const e=(bits.getUint32(0)>>>20)&2047;
        if(e===0)return {e,ulp:Number.MIN_VALUE,lo:0,hi:2**52};
        return {e,ulp:2**(e-1075),lo:2**52,hi:2**53};
    }
    function step(x){
        const y=x+delta;
        if(y<0)return {reason:'depletion'};
        if(max>=0&&y>=max)return {value:max};
        if(!Number.isFinite(y))return {reason:'overflow'};
        return {value:y};
    }
    let x=amount,processed=0,probes=0,directSteps=0,reason=null;
    while(processed<ticks){
        if(probes>=maxProbes){reason='probe-budget';break;}
        const a=step(x);probes++;
        if(a.reason){reason=a.reason;break;}
        if(Object.is(a.value,x)){directSteps++;processed=ticks;break;}
        const y=a.value;
        if(processed+1===ticks||probes>=maxProbes){x=y;processed++;directSteps++;continue;}
        const b=step(y);probes++;
        const X=band(x),Y=band(y);
        if(!b.reason&&X.e===Y.e&&band(b.value).e===X.e){
            const i=x/X.ulp,j=y/X.ulp,k=b.value/X.ulp;
            const stride=j-i;
            if(Number.isSafeInteger(i)&&Number.isSafeInteger(j)&&Number.isSafeInteger(k)&&stride!==0&&k-j===stride){
                // Avoid band edges where spacing changes, and storage clamp
                // where the stride need no longer match rounded addition.
                const upper=max>=0?Math.min(X.hi-1,Math.ceil(max/X.ulp)-1):X.hi-1;
                const lower=X.lo+1;
                const safe=stride>0?Math.floor((upper-i)/stride):Math.floor((i-lower)/-stride);
                const n=Math.min(ticks-processed,safe);
                if(n>1){
                    const dest=i+n*stride;
                    if(Number.isSafeInteger(dest)&&dest> X.lo&&dest<X.hi){
                        x=dest*X.ulp;processed+=n;continue;
                    }
                }
            }
        }
        x=y;processed++;directSteps++;
    }
    return {ok:true,processed,amount:x,reason,probes,directSteps,analyticalTicks:processed-directSteps,skipped:processed-directSteps};
}

// Exact ordered binary64 resource map with certified affine windows.
export function advanceOrderedFloat({amount,max,deltas,ticks,maxProbes=4096}={}){
    const fail=reason=>({ok:false,processed:0,reason});
    if(![amount,max].every(Number.isFinite)||amount<0||max>=0&&amount>max||
        !Array.isArray(deltas)||deltas.length>4096||!deltas.every(Number.isFinite)||
        !Number.isSafeInteger(ticks)||ticks<0||!Number.isSafeInteger(maxProbes)||maxProbes<1)return fail('invalid-ordered-window');
    const bits=new DataView(new ArrayBuffer(8));
    function band(x){
        bits.setFloat64(0,x);
        const e=(bits.getUint32(0)>>>20)&2047;
        return e===0?{e,ulp:Number.MIN_VALUE,lo:0,hi:2**52}:{e,ulp:2**(e-1075),lo:2**52,hi:2**53};
    }
    function step(x){
        let v=x,temp=max>0?max+x:max;
        for(const d of deltas){
            let next=v+d;
            if(temp>=0&&next>temp)next=temp;
            else if(next<0)return {reason:'depletion'};
            v=next;
            if(d<0&&temp>=0)temp=Math.max(0,temp+d);
        }
        v=max>=0?Math.min(v,max):v;
        return Number.isFinite(v)?{value:v}:{reason:'overflow'};
    }
    // Prove, rather than sample, F(x+k*s)=x+(k+1)*s on this
    // fixed-operation interval. Each amount expression is either constant
    // or translated exactly by s. Temporary buffer bounds are monotone.
    // Unknown clipping, rounding-band or tie changes shorten the window.
    let x=amount,processed=0,probes=0,directSteps=0,reason=null;
    while(processed<ticks){
        if(probes>=maxProbes){reason='probe-budget';break;}
        const first=step(x);probes++;
        if(first.reason){reason=first.reason;break;}
        const y=first.value;
        if(Object.is(y,x)){directSteps++;processed=ticks;break;}
        const X=band(x),Y=band(y),i=x/X.ulp,j=y/X.ulp,stride=j-i;
        let jumped=0;
        if(X.e===Y.e&&Number.isSafeInteger(i)&&Number.isSafeInteger(j)&&stride!==0&&processed+1<ticks){
            const s=stride*X.ulp;
            const room=stride>0?Math.floor((X.hi-1-i)/stride):Math.floor((i-(X.lo+1))/-stride);
            const upper=Math.min(room,ticks-processed);
            function certified(n){
                if(probes>=maxProbes)return false;
                probes++;
                const zIndex=i+(n-1)*stride,endIndex=i+n*stride;
                if(!Number.isSafeInteger(zIndex)||!Number.isSafeInteger(endIndex)||endIndex<=X.lo||endIndex>=X.hi)return false;
                const z=zIndex*X.ulp,end=endIndex*X.ulp,shift=(n-1)*stride*X.ulp;
                let a=x,b=z,ta=max>0?max+x:max,tb=max>0?max+z:max;
                if(![ta,tb,z,end,shift,s].every(Number.isFinite))return false;
                for(const d of deltas){
                    let u=a+d,v=b+d;
                    if(!Number.isFinite(u)||!Number.isFinite(v))return false;
                    // A monotone rounding operation with equal endpoints
                    // is constant. Otherwise verify its exponent grid and
                    // translation, including ties-to-even parity.
                    if(!Object.is(u,v)){
                        if(u<0||v<0)return false;
                        const U=band(u),V=band(v),ui=u/U.ulp,vi=v/U.ulp,grid=s/U.ulp;
                        if(U.e!==V.e||ui<=U.lo||vi<=U.lo||
                            !Number.isSafeInteger(ui)||!Number.isSafeInteger(vi)||!Number.isSafeInteger(grid)||
                            v-u!==shift)return false;
                        if(U.e!==0&&Math.abs(grid)%2===1){
                            const bb=u-a;
                            const err=(a-(u-bb))+(d-bb); // exact TwoSum residual
                            if(!Number.isFinite(err)||Math.abs(err)>=U.ulp/2)return false;
                        }
                    }
                    if(ta>=0){
                        const rawMax=Math.max(u,v),rawMin=Math.min(u,v),tempMin=Math.min(ta,tb),tempMax=Math.max(ta,tb);
                        if(rawMax<=tempMin){/* no buffer clipping anywhere */}
                        else if(rawMin>tempMax&&Object.is(ta,tb)){u=ta;v=tb;}
                        else return false;
                    }
                    if(u<0||v<0)return false;
                    a=u;b=v;
                    if(d<0&&ta>=0){ta=Math.max(0,ta+d);tb=Math.max(0,tb+d);}
                }
                if(max>=0){
                    if(Math.max(a,b)<=max){/* no final clipping */}
                    else if(Math.min(a,b)>=max){a=max;b=max;}
                    else return false;
                }
                return Object.is(a,y)&&Object.is(b,end);
            }
            if(upper>=2){
                if(certified(upper))jumped=upper;
                else if(upper>2&&certified(2)){
                    let lo=2,hi=upper;
                    while(hi-lo>1&&probes<maxProbes){
                        const mid=lo+Math.floor((hi-lo)/2);
                        if(certified(mid))lo=mid;else hi=mid;
                    }
                    jumped=lo;
                }
            }
        }
        if(jumped>1){x=(i+jumped*stride)*X.ulp;processed+=jumped;}
        else{x=y;processed++;directSteps++;}
    }
    return {ok:true,processed,amount:x,reason,probes,directSteps,analyticalTicks:processed-directSteps};
}

// Exact independent resource projection for the new analytical engine.
// Rates and operation order must be certified by the caller. The legacy
// sampled adapter keeps its existing solver until separately validated.
export function compileExactIndependentResourceStep(resources,operations){
    if(!resources||!Array.isArray(operations))throw new RangeError('Invalid exact resource model');
    const groups=new Map();
    for(const [id,r] of Object.entries(resources)){
        if(!r||![r.amount,r.max].every(Number.isFinite)||r.amount<0||r.max>=0&&r.amount>r.max)
            throw new RangeError('Invalid exact resource: '+id);
        groups.set(id,[]);
    }
    for(const {id,delta} of operations){
        if(!groups.has(id)||!Number.isFinite(delta))throw new RangeError('Invalid exact operation');
        groups.get(id).push(delta);
    }
    const original=Object.fromEntries(Object.entries(resources).map(([id,r])=>[id,r.amount]));
    const solvers=Array.from(groups,([id,deltas])=>{
        const {amount,max}=resources[id];
        return {id,advance:(ticks,maxProbes)=>{
            if(deltas.length===0)return {ok:true,processed:ticks,amount,reason:null,probes:0,directSteps:0,analyticalTicks:ticks};
            if(deltas.length===1)return advanceConstantFloat({amount,max,delta:deltas[0],ticks,maxProbes});
            return advanceOrderedFloat({amount,max,deltas,ticks,maxProbes});
        }};
    });
    return {advance(ticks,{maxProbes=4096}={}){
        if(!Number.isSafeInteger(ticks)||ticks<0||!Number.isSafeInteger(maxProbes)||maxProbes<1)throw new RangeError('Invalid exact tick budget');
        const results=solvers.map(s=>({id:s.id,...s.advance(ticks,maxProbes)}));
        if(results.some(r=>!r.ok))return {processed:0,amounts:{...original},reason:'unsupported-exact-operations',analyticalResourceTicks:0,attemptedIterativeResourceSteps:0,projectionProbes:0};
        const processed=results.reduce((n,r)=>Math.min(n,r.processed),ticks);
        const reason=results.filter(r=>r.processed===processed&&r.reason).map(r=>r.id+':'+r.reason).join(';')||null;
        const aligned=results.map((r,i)=>r.processed===processed?r:{id:r.id,...solvers[i].advance(processed,maxProbes)});
        const projectionProbes=results.reduce((n,r)=>n+r.probes,0)+aligned.reduce((n,r,i)=>n+(r===results[i]?0:r.probes),0);
        if(aligned.some(r=>!r.ok||r.processed!==processed))
            return {processed:0,amounts:{...original},reason:'exact-prefix-alignment',analyticalResourceTicks:0,attemptedIterativeResourceSteps:0,projectionProbes};
        return {processed,amounts:Object.fromEntries(aligned.map(r=>[r.id,r.amount])),reason,
            analyticalResourceTicks:aligned.reduce((n,r)=>n+r.analyticalTicks,0),
            iterativeResourceSteps:aligned.reduce((n,r)=>n+r.directSteps,0),
            attemptedIterativeResourceSteps:results.reduce((n,r)=>n+r.directSteps,0)+aligned.reduce((n,r,i)=>n+(r===results[i]?0:r.directSteps),0),
            projectionProbes};
    }};
}
