/* SPDX-License-Identifier: MPL-2.0 */
// Source-derived capacity and labor domain for the ordinary Sporgar target.
// Pinned main.js 8187-10398, actions.js housing/shed/university/bank helpers.
// Caller must first resolve the restricted ordinary context. This is not
// a certificate for ALL midLoop writes. No live state or UI mutation.
export const BASE_CAPS=Object.freeze({
    Money:1000,Slave:0,Authority:80,Mana:0,Energy:100,Sus:100,Knowledge:100,Omniscience:0,Zen:0,
    Food:1000,Crates:0,Containers:0,Lumber:200,Stone:200,Chrysotile:200,Crystal:10,Furs:100,
    Copper:100,Iron:100,Cement:100,Coal:50,Oil:0,Uranium:10,Aluminium:50,Steel:50,Titanium:50,
    Alloy:50,Polymer:50,Iridium:0,Helium_3:0,Water:0,Deuterium:0,Neutronium:0,Adamantite:0,
    Infernite:0,Elerium:1,Nano_Tube:0,Graphene:0,Stanene:0,Bolognium:0,Vitreloy:0,Orichalcum:0,
    Asphodel_Powder:0,Elysanite:0,Unobtainium:0,Cipher:0,Nanite:0,Materials:0
});
export const BASE_LABOR=Object.freeze({
    unemployed:-1,hunter:-1,forager:-1,farmer:-1,lumberjack:-1,quarry_worker:-1,crystal_miner:-1,
    scavenger:-1,teamster:-1,meditator:-1,torturer:0,miner:0,coal_miner:0,craftsman:0,cement_worker:0,
    banker:0,entertainer:0,priest:0,professor:0,scientist:0,garrison:0,colonist:0,titan_colonist:0,
    space_miner:0,hell_surveyor:0,archaeologist:0,ghost_trapper:0,elysium_miner:0,pit_miner:0,crew:0
});
const SHED=Object.freeze({Lumber:300,Stone:300,Chrysotile:300,Crystal:8,Furs:125,Copper:90,Iron:125,Aluminium:90,Cement:100,Coal:75});
const count=v=>Number.isSafeInteger(v)&&v>=0;
const number=v=>Number.isFinite(v)&&v>=0;
export function calculateOrdinaryCapacity(g,context){
    const fail=reason=>({ok:false,reason,completeState:false});
    if(context?.ordinaryFungalMechanics!==true||context?.powerAllocationCertified!==true||
        context?.frozenInputs!==true||g?.race?.species!=='sporgar'||!g.resource||!g.civic||!g.city||!g.tech)
        return fail('uncertified-capacity');
    const {city,tech,civic,resource,race}=g;
    // These limits are the specific early native branches derived below.
    if((tech.storage??1)>2||(tech.container??0)>2||(tech.steel_container??0)>1||
        (tech.science??0)>5||(tech.banking??0)>4||(tech.military??0)>3||tech.home_safe||tech.world_control)
        return fail('unsupported-capacity-technology');
    const n=k=>city[k]?.count??0,on=k=>city[k]?.on??0,p=k=>context.powered?.[k]??0;
    for(const k of ['storage_yard','warehouse','rock_quarry','lumber_yard','sawmill','mine','coal_mine','bank','amphitheatre','cement_plant','garrison','basic_housing','cottage','apartment','lodge','shed','compost','oil_well','university','library','wardenclyffe','foundry','trade']){
        if(!count(n(k)))return fail('invalid-building-count:'+k);
    }
    if(!count(on('garrison'))||on('garrison')>n('garrison')||!count(p('apartment'))||p('apartment')>n('apartment')||
        !count(p('wardenclyffe'))||p('wardenclyffe')>n('wardenclyffe')||!count(civic.scientist?.workers)||
        !count(civic.garrison?.workers)||!count(resource.sporgar?.amount))return fail('invalid-capacity-input');
    const caps={...BASE_CAPS,[race.species]:0},labor={...BASE_LABOR};
    caps.Crates+=n('storage_yard')*10;caps.Containers+=n('warehouse')*10;
    const quarry=n('rock_quarry')*100;caps.Stone+=quarry;caps.Chrysotile+=quarry;
    caps.Lumber+=n('lumber_yard')*100;caps.Lumber+=n('sawmill')*200;
    labor.miner+=n('mine');labor.coal_miner+=n('coal_mine');labor.banker+=n('bank');
    labor.entertainer+=n('amphitheatre');labor.cement_worker+=n('cement_plant')*2;
    labor.garrison+=2;labor.garrison+=on('garrison')*2;
    caps.sporgar+=n('basic_housing');caps.sporgar+=n('cottage')*2;
    caps.sporgar+=p('apartment')*5;caps.sporgar+=n('lodge');
    const storage=((tech.storage??1)-1)*1.25+1;
    if(storage<0)return fail('invalid-storage-tech');
    for(const [id,value] of Object.entries(SHED)){
        if(resource[id]?.display)caps[id]+=n('shed')*Math.round(value*storage);
    }
    caps.Food+=n('compost')*200;caps.Oil+=n('oil_well')*500;
    let university=500;if(tech.science>=4)university*=1+n('library')*.02;
    caps.Knowledge+=university*n('university');labor.professor+=n('university');
    let shelving=125;if(tech.science>=5)shelving*=1+civic.scientist.workers*.12;
    caps.Knowledge+=Math.round(n('library')*shelving);
    const professorImpact=city.library&&tech.science>=3?.5+n('library')*.01:civic.professor?.impact;
    let warden=n('wardenclyffe')*1000;warden+=p('wardenclyffe')*1000;
    caps.Knowledge+=warden;labor.scientist+=n('wardenclyffe');
    caps.Money+=n('bank')*(tech.banking>=3?4000:1800);
    if(tech.banking>=4)caps.Money+=250*(resource.sporgar.amount+civic.garrison.workers);
    labor.craftsman+=n('foundry');
    const routes=city.trade?(tech.trade+1)*n('trade'):0;
    if(!count(routes)||!number(professorImpact))return fail('invalid-derived-capacity');
    // Native capacity consumes allocation counts from ALL cap resources
    // in native insertion order. Overallocated crates are a real event.
    for(const id of Object.keys(caps)){
        const r=resource[id];
        if(!r||!count(r.crates)||!count(r.containers)||!number(r.amount))return fail('invalid-storage-resource:'+id);
        caps.Crates-=r.crates;
    }
    for(const id of Object.keys(caps))caps.Containers-=resource[id].containers;
    if(caps.Crates<0||caps.Containers<0)return fail('storage-reallocation');
    const crateValue=tech.container>=2?500:350,containerValue=800;
    for(const id of Object.keys(caps)){
        caps[id]+=resource[id].crates*crateValue;
        caps[id]+=resource[id].containers*containerValue;
        if(!number(caps[id])||caps[id]>Number.MAX_SAFE_INTEGER)return fail('capacity-overflow:'+id);
    }
    if(Object.values(labor).some(v=>!Number.isSafeInteger(v)))return fail('labor-overflow');
    return {ok:true,caps,labor,professorImpact,routes,completeState:false};
}
// A fixed point certificate for THIS domain only. Caps, labor, displays,
// foundry allocation and rates must already agree before skipping a mid
// calculation. Other mid writes (timers, queues, affordability etc.) are
// not covered, and this result cannot authorize a live batch.
export function certifyCapacityFixedPoint(g,context){
    const p=calculateOrdinaryCapacity(g,context);
    if(!p.ok)return p;
    const fail=reason=>({...p,ok:false,reason,fixedPoint:false});
    for(const [id,max] of Object.entries(p.caps)){
        const r=g.resource[id];
        if(r.max!==max||id!=='Sus'&&r.amount>max)return fail('capacity-change:'+id);
    }
    for(const [id,max] of Object.entries(p.labor)){
        const job=g.civic[id];
        if(!job||job.max!==max||!count(job.workers)||max!==-1&&job.workers>max||!job.display&&job.workers>0)
            return fail('labor-change:'+id);
    }
    if(g.civic.professor.impact!==p.professorImpact)return fail('professor-impact-change');
    if(g.city.market?.mtrade!==p.routes)return fail('market-route-change');
    if(g.resource.Authority.display!==false)return fail('authority-display-change');
    if(g.city.foundry){
        const f=g.city.foundry;
        let available=g.civic.craftsman.workers,total=0;
        for(const id of ['Plywood','Brick','Wrought_Iron','Sheet_Metal','Mythril','Aerogel','Nanoweave','Scarletite','Quantium','Thermite']){
            // Thermite is only initialized by loadFoundry during the summer event.
            // Its missing final recipe field causes no native state write.
            const n=id==='Thermite'?(f[id]??0):f[id];
            if(!count(n)||n>available)return fail('foundry-allocation-change');
            if(!['Plywood','Brick','Wrought_Iron','Sheet_Metal'].includes(id)&&n>0)return fail('unsupported-foundry');
            available-=n;total+=n;
        }
        if(f.crafting!==total)return fail('foundry-accounting-change');
    }
    return {...p,fixedPoint:true,coveredDomain:'capacity-and-labor',completeState:false};
}
