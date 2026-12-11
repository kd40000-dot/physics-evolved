/* SPDX-License-Identifier: MPL-2.0 */
// Source-derived ordinary terrestrial market evolution (main.js 11626-11658).
// Market fluctuations are independent of stock/production only when there
// are no automatic trades, pending market-driven actions or market-dependent
// resource prices used by another state transition. Explicitly require that
// certification; caller owns random streams and commit order.
export const MARKET_BASE=Object.freeze({
 Food:5,Lumber:5,Chrysotile:5,Stone:5,Crystal:6,Furs:8,Copper:25,Iron:40,Aluminium:50,
 Cement:15,Coal:20,Oil:75,Uranium:550,Steel:100,Titanium:150,Alloy:350,Polymer:250,
 Iridium:420,Helium_3:620,Deuterium:950,Elerium:2000,Water:2,Neutronium:1500,Adamantite:2250,
 Infernite:2750,Nano_Tube:750,Graphene:3000,Stanene:3600,Bolognium:9000,Vitreloy:10200,
 Orichalcum:99000,Asphodel_Powder:249000,Horseshoe:0,Nanite:0,Genes:0,Soul_Gem:0,Corrupt_Gem:0,
 Codex:0,Cipher:0,Demonic_Essence:0,Blessed_Essence:0
});
const count=v=>Number.isSafeInteger(v)&&v>=0;
const unit=v=>Number.isFinite(v)&&v>=0&&v<1;
export function marketTransition(value,base,roll){
    if(!Number.isFinite(value)||value<0||!Number.isFinite(base)||base<0||!count(roll)||roll>=200)return null;
    const max=base*3,min=base/2;
    let next=value+(roll-100)/100;
    if(next<min)next=base;
    else if(next>max)next=max-base;
    return Number.isFinite(next)?next:null;
}
// The sampled waiting time has the geometric distribution of independent
// Math.rand(0,4) checks. Random draws use a stable domain/sequence address
// so shortening an interval never changes previously sampled outcomes.
export function planMarketInterval(g,days,{randomAt,offsets={},frozenInputs=false,noMarketDependencies=false,maxChanges=1000000}={}){
    const fail=reason=>({ok:false,reason,days:0});
    if(!frozenInputs||!noMarketDependencies||!count(days)||!count(maxChanges)||typeof randomAt!=='function'||
        !g?.resource||!g.tech||!g.race||g.race.truepath||g.tech.titanium||g.resource.Alloy?.display||
        Object.values(g.resource).some(r=>r?.trade))return fail('uncertified-market');
    const values={},nextOffsets={},changes=[];
    if(!(g.tech.currency>=2))return {ok:true,days,values,nextOffsets,changes,approximateRandom:true};
    try{
        for(const [id,rawBase] of Object.entries(MARKET_BASE)){
            const r=g.resource[id];
            if(!r?.display)continue;
            if(!Number.isFinite(r.value)||r.value<0)return fail('invalid-market-price:'+id);
            let base=rawBase;
            if(id==='Copper'&&g.tech.high_tech>=2)base*=2;
            if(id==='Titanium')base*=5;
            const prev=offsets[id]??{index:0,remaining:0};
            if(!count(prev.index)||!count(prev.remaining))return fail('invalid-market-schedule:'+id);
            let index=prev.index,remaining=prev.remaining,elapsed=0,value=r.value;
            function draw(kind){
                const u=randomAt(id,index,kind);
                if(!unit(u))throw Error('invalid-market-random');
                return u;
            }
            while(elapsed<days){
                if(!remaining)remaining=Math.max(1,Math.floor(Math.log1p(-draw('wait'))/Math.log(.75))+1);
                if(remaining>days-elapsed){remaining-=days-elapsed;elapsed=days;break;}
                elapsed+=remaining;remaining=0;
                if(changes.length>=maxChanges)return fail('market-work-budget');
                value=marketTransition(value,base,Math.floor(draw('variance')*200));
                if(value===null)return fail('market-overflow');
                changes.push({id,day:elapsed,value});
                index++;
                if(!count(index))return fail('market-schedule-overflow');
            }
            values[id]=value;nextOffsets[id]={index,remaining};
        }
        // Native within-day order is the resource_values insertion order.
        const order=new Map(Object.keys(MARKET_BASE).map((id,i)=>[id,i]));
        changes.sort((a,b)=>a.day-b.day||order.get(a.id)-order.get(b.id));
        return {ok:true,days,values,nextOffsets,changes,approximateRandom:true,completeState:false};
    }catch(error){return fail(String(error.message||error));}
}
