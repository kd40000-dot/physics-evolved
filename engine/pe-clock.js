/* SPDX-License-Identifier: MPL-2.0 */
// Offline time uses guarded analytical batches where supported and native
// dispatcher replay elsewhere. Save the game and elapsed-time debit atomically.
export const CAP=28800000;
export const developerMultiplier=v=>Number.isFinite(Number(v))?Math.max(1,Math.min(100,Math.round(Number(v)))):1;
const finite=v=>Number.isFinite(v)?v:0;
export const clampBank=v=>Math.max(0,Math.min(CAP,finite(v)));
export function newOffline(old,legacyDays,baseLong){
    return {version:2,bank:old?.version===1||old?.version===2?clampBank(old.bank):clampBank(finite(legacyDays)*baseLong/2),
        phase:old?.version===2?Math.max(0,Math.floor(finite(old.phase))):0,
        session:old?.version===2&&old.session&&Number.isFinite(old.session.processed)&&old.session.before?old.session:null,
        report:old?.version===2&&old.report&&Number.isFinite(old.report.processed)&&Array.isArray(old.report.changes)?old.report:null};
}
export function credit(s,elapsed){
    const gain=Math.min(CAP-s.bank,Math.max(0,finite(elapsed)));s.bank+=gain;return gain;
}
export function consume(s,base){
    if(s.bank<base)return false;
    s.bank-=base;if(s.session)s.session.processed+=base;return true;
}
export function snapshotResources(g){
    const result={};
    for(const [id,r] of Object.entries(g.resource||{}))if(Number.isFinite(r?.amount))result[id]={name:String(r.name||id),amount:r.amount,display:Boolean(r.display)};
    return result;
}
export function finishReport(s,after,now){
    const session=s.session;if(!session)return null;
    const changes=[];
    for(const [id,v] of Object.entries(after)){
        const before=session.before[id],delta=v.amount-(before?.amount||0);
        if(Number.isFinite(delta)&&Math.abs(delta)>1e-8&&(v.display||before?.display))changes.push({id,name:v.name,delta});
    }
    s.report={away:session.away,credited:session.credited,processed:session.processed,endedAt:now,changes,
        processingMs:finite(session.processingMs),nativeCalls:finite(session.nativeCalls),analyticalTicks:finite(session.analyticalTicks),profile:session.profile||null,quietCalls:finite(session.quietCalls),offlineModes:session.offlineModes||null,offlineRejections:session.offlineRejections||null};
    s.session=null;return s.report;
}
// The only analytical path currently supported is the initial RNA-only
// evolution phase. No queued callbacks, unlocks, coupled DNA consumption,
// or periodic engine boundaries may be skipped. All other states replay.
export function planLinearEvolutionBatch(g,phase,midRatio,longRatio,limit,hasCallbacks=false){
    if(hasCallbacks||g.race?.species!=='protoplasm'||g.sim||g.stats?.feat?.novice||
       g.race?.fasting||g.city?.firestorm>0||g.portal?.carport||g.civic?.garrison||
       !Number.isInteger(phase)||phase<0||!Number.isInteger(midRatio)||midRatio<1||
       !Number.isInteger(longRatio)||longRatio<1)return 1;
    const e=g.evolution||{},r=g.resource||{},rna=r.RNA,dna=r.DNA;
    if(!rna||!dna||!Number.isFinite(rna.amount)||!Number.isFinite(rna.max)||
       rna.max<0||rna.amount<0||rna.amount>rna.max||!(rna.rate>0)||
       !Number.isFinite(dna.amount)||!Number.isFinite(dna.max)||
       !e.dna||!e.membrane||(!e.organelles&&dna.amount>=4)||
       (e.organelles?.count>=2&&!e.nucleus)||(e.nucleus?.count||0)!==0||
       (e.eukaryotic_cell?.count>=1&&!e.mitochondria)||(e.mitochondria&&!g.tech?.evo))return 1;
    // Do not aggregate residual deltas from manual actions or slower loops,
    // or the first correction of a resource outside its storage bounds.
    for(const v of Object.values(r)){
        if(!v||!Number.isFinite(v.amount)||!Number.isFinite(v.max)||
           v.amount<0||(v.max>=0&&v.amount>v.max)||
           (v.delta!==undefined&&v.delta!==0)||(v.gen_d!==undefined&&v.gen_d!==0))return 1;
    }
    const toMid=midRatio-phase%midRatio,toLong=longRatio-phase%longRatio;
    return Math.max(1,Math.min(Math.floor(limit),toMid,toLong));
}
export function installTimeClock(run,{getGlobal,save,webWorker,atrack,loopTimers,getPhase=()=>0,setPhase=()=>{},onComplete=()=>{},offline}){
    const global=getGlobal();
    if(!offline||typeof offline.advance!=='function')throw new TypeError('Offline progression engine required');
    let timer=null,lastMono=performance.now(),budget=0,lastSave=0,lastNotify=0,replayMono=null,developerSpeed=1;
    function speed(){if(!global.settings.expose && developerSpeed!==1){developerSpeed=1;budget=0;lastMono=performance.now();}return developerSpeed;}
    let awaySince=null,awayEligible=false,nativeForeground=true,wanted=true,installed=true,catchingUp=false,failed=false;
    const state=newOffline(global.settings.peTime,global.settings.at,loopTimers().baseLongTimer);
    global.settings.peTime=state;global.settings.at=0;atrack.t=0;
    setPhase(state.phase % Math.max(1,webWorker.longRatio||20));
    const base=()=>Math.max(1,loopTimers().webWorkerMainTimer);
    function beginSession(){
        if(!state.session)state.session={before:snapshotResources(global),processed:0,away:0,credited:state.bank,processingMs:0,nativeCalls:0,analyticalTicks:0,quietCalls:0,offlineModes:{native:0,evolution:0,civilization:0},offlineRejections:{},profile:{fastMs:0,midMs:0,longMs:0,callbackMs:0,fastCalls:0,midCalls:0,longCalls:0,dispatchMs:0}};
        return state.session;
    }
    function addAway(elapsed){
        const away=Math.max(0,finite(elapsed));
        if(!state.session&&state.bank+away<base()){credit(state,away);return;}
        const session=beginSession();
        session.away+=away;session.credited+=credit(state,away);
    }
    const now=Date.now(),savedAt=Number(global.stats.current);
    if(!global.settings.pause&&Number.isFinite(savedAt)&&savedAt>0)addAway(now-savedAt);
    else if(state.bank>=base())beginSession();
    function checkpoint(force=true){
        if(!installed||getGlobal()!==global||!global?.settings||!global.stats||failed)return;
        const wall=Date.now(),mono=performance.now();
        if(!force&&mono-lastSave<5000)return;
        accountReplayTime();
        state.phase=getPhase();global.stats.current=awaySince===null?wall:awaySince;
        global.settings.peTime=state;global.settings.at=0;
        if(!global.race.hasOwnProperty('geck'))save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
        lastSave=mono;
    }
    function notify(force=true){
        const now=performance.now();if(!force&&now-lastNotify<200)return;
        lastNotify=now;document.dispatchEvent(new Event('pe-time-change'));
    }
    function accountReplayTime(){
        if(replayMono===null)return;
        const mono=performance.now();
        if(state.session)state.session.processingMs=finite(state.session.processingMs)+Math.max(0,mono-replayMono);
        replayMono=mono;
    }
    function setCatchup(value){
        if(value&&!catchingUp)replayMono=performance.now();
        if(!value&&catchingUp){accountReplayTime();replayMono=null;}
        catchingUp=value;document.documentElement.toggleAttribute('data-pe-catching-up',value);
    }
    function stop(){
        if(timer!==null)clearTimeout(timer);
        timer=null;webWorker.s=false;budget=0;lastMono=performance.now();setCatchup(false);
    }
    function eligible(){
        return installed&&!failed&&wanted&&getGlobal()===global&&!global.settings.pause&&awaySince===null&&nativeForeground&&!document.hidden;
    }
    function complete(){
        setCatchup(false);
        const report=finishReport(state,snapshotResources(global),Date.now());
        if(report&&report.processed>0)onComplete(report);
        budget=0;lastMono=performance.now();checkpoint();notify();
    }
    function start(){
        if(timer!==null||!eligible())return;
        webWorker.s=true;lastMono=performance.now();budget=0;
        if(state.bank>=base()){beginSession();setCatchup(true);notify();}
        else if(state.session){complete();}
        timer=setTimeout(pulse,0);
    }
    function pulse(){
        timer=null;if(!eligible()){stop();return;}
        const mono=performance.now(),deadline=mono+(catchingUp?28:12);
        try{
            if(catchingUp){
                for(let i=0;i<512&&eligible()&&webWorker.s;i++){
                    const duration=base();if(state.bank<duration)break;
                    const available=Math.floor(state.bank/duration);
                    webWorker.mt=duration;
                    const dispatchStart=performance.now();
                    const result=offline.advance(available);
                    const dispatchMs=performance.now()-dispatchStart;
                    const {ticks,quiet,profile}=result;
                    if(!Number.isSafeInteger(ticks)||ticks<1||ticks>available||!Number.isSafeInteger(result.nativeCalls)||result.nativeCalls<0||!Number.isSafeInteger(result.analyticalTicks)||result.analyticalTicks<0||result.nativeCalls+result.analyticalTicks!==ticks)throw Error('Invalid offline interval accounting');
                    if(!installed||getGlobal()!==global)return;
                    consume(state,ticks*duration);
                    if(state.session){
                        state.session.nativeCalls=finite(state.session.nativeCalls)+result.nativeCalls;
                        state.session.analyticalTicks=finite(state.session.analyticalTicks)+result.analyticalTicks;
                        const modes=state.session.offlineModes??={};modes[result.mode]=finite(modes[result.mode])+ticks;
                        if(result.reason){const rejected=state.session.offlineRejections??={};rejected[result.reason]=finite(rejected[result.reason])+1;}
                        state.session.quietCalls=finite(state.session.quietCalls)+(quiet?1:0);
                        if(profile){const aggregate=state.session.profile??={};for(const key of ['fastMs','midMs','longMs','callbackMs','fastCalls','midCalls','longCalls'])aggregate[key]=finite(aggregate[key])+finite(profile[key]);aggregate.dispatchMs=finite(aggregate.dispatchMs)+dispatchMs;}
                    }
                    if(performance.now()>=deadline)break;
                }
                if(!eligible()||!webWorker.s){checkpoint();stop();notify();return;}
                if(state.bank<base())complete();
                else{checkpoint(false);notify(false);}
                if(eligible())timer=setTimeout(pulse,0);
                return;
            }
            const multiplier=speed();
            budget=Math.min(1000*multiplier,budget+Math.max(0,mono-lastMono)*multiplier);lastMono=mono;
            for(let i=0;i<(multiplier===1?8:256)&&eligible()&&webWorker.s;i++){
                const duration=base();if(budget+1e-8<duration)break;
                budget-=duration;webWorker.mt=duration;run(1,false,false);
                if(!installed||getGlobal()!==global)return;
                if(performance.now()>=deadline)break;
            }
            checkpoint(false);
            if(eligible()&&webWorker.s)timer=setTimeout(pulse,Math.max(0,Math.min(250,(base()-budget)/multiplier)));
        }catch(error){
            failed=true;stop();notify();console.error('Physics Evolved clock stopped:',error);
        }
    }
    function reconcile(){
        if(!installed||failed||getGlobal()!==global)return;
        if(!nativeForeground||document.hidden){
            if(awaySince===null){awaySince=Date.now();awayEligible=wanted&&!global.settings.pause;stop();checkpoint();notify();}
            return;
        }
        if(awaySince!==null){
            const elapsed=Date.now()-awaySince;awaySince=null;
            if(awayEligible&&wanted&&!global.settings.pause)addAway(elapsed);
            awayEligible=false;checkpoint();notify();
        }
        if(global.settings.pause||!wanted)stop();else start();
    }
    const api={
        snapshot(){return {bank:state.bank,cap:CAP,speed:speed(),developerEnabled:Boolean(global.settings.expose),experimentalOffline:Boolean(global.settings.expose&&global.settings.peExperimentalOffline),catchingUp,paused:Boolean(global.settings.pause),failed,
            session:state.session?{away:state.session.away,credited:state.session.credited,processed:state.session.processed}:null,report:state.report};},
        setExperimentalOffline(value){global.settings.peExperimentalOffline=Boolean(global.settings.expose&&value);checkpoint();notify();return global.settings.peExperimentalOffline;},
        setDeveloperSpeed(value){
            developerSpeed=global.settings.expose?developerMultiplier(value):1;
            budget=0;lastMono=performance.now();notify();return developerSpeed;
        },
        setRunning(value){wanted=Boolean(value);if(!wanted||global.settings.pause){stop();checkpoint();}else reconcile();notify();},
        foreground(value){nativeForeground=Boolean(value);reconcile();},
        shutdown(){installed=false;stop();notify();},
        checkpoint
    };
    webWorker.w={terminate:()=>api.shutdown()};
    window.peTimeClock=api;window.peSetForeground=value=>api.foreground(value);
    document.addEventListener('visibilitychange',reconcile);
    window.addEventListener('pagehide',()=>{nativeForeground=false;reconcile();});
    window.addEventListener('pageshow',()=>{nativeForeground=true;reconcile();});
    checkpoint();reconcile();return api;
}
