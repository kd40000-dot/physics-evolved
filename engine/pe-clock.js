/* SPDX-License-Identifier: MPL-2.0 */
// Pending time is replayed through the original native dispatcher, never
// used as a live speed multiplier. Save state and replay debit atomically.
export const CAP=28800000;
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
    s.report={away:session.away,credited:session.credited,processed:session.processed,endedAt:now,changes};
    s.session=null;return s.report;
}
export function installTimeClock(run,{getGlobal,save,webWorker,atrack,loopTimers,getPhase=()=>0,setPhase=()=>{},onComplete=()=>{}}){
    const global=getGlobal();
    let timer=null,lastMono=performance.now(),budget=0,lastSave=0,lastNotify=0;
    let awaySince=null,awayEligible=false,nativeForeground=true,wanted=true,installed=true,catchingUp=false,failed=false;
    const state=newOffline(global.settings.peTime,global.settings.at,loopTimers().baseLongTimer);
    global.settings.peTime=state;global.settings.at=0;atrack.t=0;
    setPhase(state.phase % Math.max(1,webWorker.longRatio||20));
    const base=()=>Math.max(1,loopTimers().webWorkerMainTimer);
    function beginSession(){
        if(!state.session)state.session={before:snapshotResources(global),processed:0,away:0,credited:state.bank};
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
        state.phase=getPhase();global.stats.current=awaySince===null?wall:awaySince;
        global.settings.peTime=state;global.settings.at=0;
        if(!global.race.hasOwnProperty('geck'))save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
        lastSave=mono;
    }
    function notify(force=true){
        const now=performance.now();if(!force&&now-lastNotify<200)return;
        lastNotify=now;document.dispatchEvent(new Event('pe-time-change'));
    }
    function setCatchup(value){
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
        const report=finishReport(state,snapshotResources(global),Date.now());
        if(report&&report.processed>0)onComplete(report);
        setCatchup(false);budget=0;lastMono=performance.now();checkpoint();notify();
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
        const mono=performance.now(),deadline=mono+12;
        try{
            if(catchingUp){
                for(let i=0;i<128&&eligible()&&webWorker.s;i++){
                    const duration=base();if(state.bank<duration)break;
                    webWorker.mt=duration;run(1);
                    if(!installed||getGlobal()!==global)return;
                    consume(state,duration);
                    if(performance.now()>=deadline)break;
                }
                if(!eligible()||!webWorker.s){checkpoint();stop();notify();return;}
                if(state.bank<base())complete();
                else{checkpoint(false);notify(false);}
                if(eligible())timer=setTimeout(pulse,0);
                return;
            }
            budget=Math.min(1000,budget+Math.max(0,mono-lastMono));lastMono=mono;
            for(let i=0;i<8&&eligible()&&webWorker.s;i++){
                const duration=base();if(budget+1e-8<duration)break;
                budget-=duration;webWorker.mt=duration;run(1);
                if(!installed||getGlobal()!==global)return;
                if(performance.now()>=deadline)break;
            }
            checkpoint(false);
            if(eligible()&&webWorker.s)timer=setTimeout(pulse,Math.max(0,Math.min(250,base()-budget)));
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
        snapshot(){return {bank:state.bank,cap:CAP,speed:1,catchingUp,paused:Boolean(global.settings.pause),failed,
            session:state.session?{away:state.session.away,credited:state.session.credited,processed:state.session.processed}:null,report:state.report};},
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
