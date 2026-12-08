/* SPDX-License-Identifier: MPL-2.0 */
// All reserve units are milliseconds of normal-speed play, not game days.
// Deliberately dependency-free: the cyclic Evolve modules initialize in
// their original order, then supply the runtime dependencies explicitly.

export const CAP=8*60*60*1000, TARGET=15*60*1000, MAX_SPEED=15;
const finite=value=>Number.isFinite(value)?value:0;
export const clampBank=value=>Math.max(0,Math.min(CAP,finite(value)));
export const targetSpeed=bank=>Math.min(MAX_SPEED,1+clampBank(bank)/TARGET);
export function newReserve(old,legacyDays,baseLong){
    if(old?.version===1){
        const bank=clampBank(old.bank);
        return {version:1,bank,speed:bank?Math.min(MAX_SPEED,Math.max(1,finite(old.speed)||targetSpeed(bank))):1,suspended:old.suspended===true};
    }
    // Legacy 2x reserve: each accelerated game day saved half its base duration.
    const bank=clampBank(finite(legacyDays)*baseLong/2);
    return {version:1,bank,speed:targetSpeed(bank),suspended:false};
}
export function credit(reserve,elapsed){
    const gain=Math.min(CAP-reserve.bank,Math.max(0,finite(elapsed)));
    if(gain>0){reserve.bank+=gain;reserve.speed=targetSpeed(reserve.bank);}
    return gain;
}
export function tickCost(reserve,base){
    const speed=reserve.suspended?1:Math.max(1,reserve.speed);
    // Final tick may use less bonus than a full accelerated tick.
    const extra=Math.min(reserve.bank,base*(1-1/speed));
    return {wall:base-extra,extra};
}
export function consume(reserve,extra){
    reserve.bank=Math.max(0,reserve.bank-Math.max(0,finite(extra)));
    if(reserve.bank<0.000001){reserve.bank=0;reserve.speed=1;}
}
export function installTimeClock(run,{getGlobal,save,webWorker,atrack,loopTimers}){
    const global=getGlobal();
    let timer=null, lastMono=performance.now(), budget=0, lastSave=0;
    let awaySince=null, nativeForeground=true, wanted=true, installed=true;
    let reserve=newReserve(global.settings.peTime,global.settings.at,loopTimers().baseLongTimer);
    global.settings.peTime=reserve;
    global.settings.at=0;atrack.t=0;
    const savedAt=Number(global.stats.current);
    const now=Date.now();
    if(!global.settings.pause&&Number.isFinite(savedAt)&&savedAt>0)credit(reserve,now-savedAt);
    function checkpoint(force=true){
        if(!installed||getGlobal()!==global||!global?.settings||!global.stats)return;
        const wall=Date.now(),mono=performance.now();
        if(!force&&mono-lastSave<5000)return;
        global.stats.current=awaySince===null?wall:awaySince;
        global.settings.peTime=reserve;
        global.settings.at=0;
        if(!global.race.hasOwnProperty('geck'))save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
        lastSave=mono;
    }
    function notify(){document.dispatchEvent(new Event('pe-time-change'));}
    function stop(){
        if(timer!==null)clearTimeout(timer);
        timer=null;webWorker.s=false;budget=0;lastMono=performance.now();
    }
    function start(){
        if(!installed||timer!==null||!wanted||global.settings.pause||awaySince!==null)return;
        webWorker.s=true;lastMono=performance.now();budget=0;
        timer=setTimeout(pulse,0);
    }
    function pulse(){
        timer=null;
        if(!installed||!wanted||!global?.settings||global.settings.pause||awaySince!==null||!nativeForeground||document.hidden){stop();return;}
        const mono=performance.now();
        // Bound pending work after a stalled UI; never replay a background
        // timer queue. Unused reserve is conserved when hardware is slower.
        budget=Math.min(1000,budget+Math.max(0,mono-lastMono));lastMono=mono;
        const deadline=mono+10;
        for(let i=0;i<8&&webWorker.s;i++){
            const base=Math.max(1,loopTimers().webWorkerMainTimer);
            const cost=tickCost(reserve,base);
            if(budget+1e-8<cost.wall)break;
            budget-=cost.wall;
            webWorker.mt=base;
            // The same native fast/mid/long loop dispatcher as online play.
            run(1);
            if(!installed||getGlobal()!==global)return;
            consume(reserve,cost.extra);
            if(performance.now()>=deadline)break;
        }
        checkpoint(false);
        if(webWorker.s&&wanted&&awaySince===null&&!global.settings.pause){
            const cost=tickCost(reserve,Math.max(1,loopTimers().webWorkerMainTimer));
            timer=setTimeout(pulse,Math.max(0,Math.min(250,cost.wall-budget)));
        }
    }
    function reconcile(){
        if(!installed||!global?.settings)return;
        const foreground=nativeForeground&&!document.hidden;
        if(!foreground){
            if(awaySince===null){awaySince=Date.now();stop();checkpoint();notify();}
            return;
        }
        if(awaySince!==null){
            const elapsed=Date.now()-awaySince;awaySince=null;
            if(!global.settings.pause)credit(reserve,elapsed);
            checkpoint();notify();
        }
        if(global.settings.pause||!wanted)stop();else start();
    }
    const api={
        snapshot(){
            const speed=reserve.bank>0&&!reserve.suspended&&!global.settings.pause&&awaySince===null&&wanted?reserve.speed:1;
            return {bank:reserve.bank,cap:CAP,speed,target:reserve.speed,suspended:reserve.suspended,paused:global.settings.pause,
                remaining:reserve.speed>1?reserve.bank/(reserve.speed-1):0};
        },
        setSuspended(value){reserve.suspended=Boolean(value);budget=0;lastMono=performance.now();checkpoint();notify();},
        setRunning(value){wanted=Boolean(value);if(!wanted||global.settings.pause){stop();checkpoint();}else reconcile();notify();},
        foreground(value){nativeForeground=Boolean(value);reconcile();},
        shutdown(){installed=false;stop();},
        checkpoint
    };
    // Preserve native import/reset/navigation termination contract. No worker
    // is actually created, and no late lifecycle save can overwrite a new save.
    webWorker.w={terminate:()=>api.shutdown()};
    window.peTimeClock=api;
    window.peSetForeground=value=>api.foreground(value);
    document.addEventListener('visibilitychange',reconcile);
    window.addEventListener('pagehide',()=>{nativeForeground=false;reconcile();});
    window.addEventListener('pageshow',()=>{nativeForeground=true;reconcile();});
    checkpoint();
    reconcile();
    return api;
}
