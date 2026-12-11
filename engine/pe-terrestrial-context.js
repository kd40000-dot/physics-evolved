/* SPDX-License-Identifier: MPL-2.0 */
// Deliberately narrow saved-state factor resolver for the initial ordinary
// Sporgar/grassland/democracy target. All constants are from pinned source.
// Does NOT certify a complete native tick or periodic state transition.
// Unsupported mechanics reject rather than using observed display rates.
import {ordinaryWeatherMorale,ordinaryMoraleTail} from './pe-terrestrial.js';
import {BASIC_FOUNDRY_COSTS} from './pe-terrestrial-industry.js';

const count=x=>Number.isSafeInteger(x)&&x>=0;
const finite=x=>Number.isFinite(x);
const empty=x=>x==null||typeof x==='object'&&Object.keys(x).length===0;
const JOBS=Object.freeze(['unemployed','hunter','forager','farmer','lumberjack','quarry_worker','crystal_miner','scavenger','teamster','meditator','torturer','miner','coal_miner','craftsman','cement_worker','banker','entertainer','priest','professor','scientist','colonist','titan_colonist','space_miner','hell_surveyor','archaeologist','ghost_trapper','elysium_miner','pit_miner','crew']);
const SUPPORTED_JOBS=new Set(['unemployed','lumberjack','quarry_worker','miner','coal_miner','craftsman','cement_worker','banker','entertainer','professor','scientist']);
const RACE_META=new Set(['species','gods','old_gods','seeded','inactiveTraits','deterioration','gene_fortify','universe','minor','mutation','p_mutation','purgatory','maintype','pet','detritivore','spongy','infectious','parasite']);
const TECH_MAX=Object.freeze({primitive:3,wsc:0,compost:4,housing:3,currency:4,storage:2,axe:4,banking:4,mining:4,science:5,military:3,s_lodge:1,cement:3,hammer:3,armor:2,govern:1,foundry:5,pickaxe:3,spy:3,theatre:3,queue:1,container:2,saw:2,r_queue:1,trade:1,reproduction:1,smelting:2,mercs:1,explosives:2,alumina:1,medic:1,high_tech:3,boot_camp:1,housing_reduction:1,steel_container:1,oil:1});
const CITY_BUILDINGS=new Set(['garrison','compost','basic_housing','shed','lumber_yard','bank','rock_quarry','university','lodge','mine','cement_plant','library','foundry','amphitheatre','storage_yard','cottage','sawmill','trade','coal_mine','smelter','metal_refinery','hospital','wardenclyffe','boot_camp','warehouse','coal_power','factory','apartment','oil_well']);
const ALLOWED_POWER=new Map([['wardenclyffe',2],['apartment',1]]);
const SIGNS=new Set(['aries','taurus','gemini','cancer','leo','virgo','libra','scorpio','sagittarius','capricorn','aquarius','pisces']);
export function resolveOrdinarySporgarContext(g,{astroSign,summerEvent,frozenExternal=false}={}){
    const fail=reason=>({ok:false,reason,completeState:false});
    if(frozenExternal!==true||summerEvent!==false||!SIGNS.has(astroSign))return fail('uncertified-wall-clock');
    const {race,tech,city,civic,resource}=g||{};
    if(!race||!tech||!city||!civic||!resource||race.species!=='sporgar'||race.universe!=='standard'||race.maintype!=='fungi'||
        race.detritivore!==1||race.spongy!==1||race.infectious!==1||race.parasite!==1||
        Object.keys(race).some(k=>!RACE_META.has(k)&&race[k])||race.gods!=='none'||race.old_gods!=='none'||race.seeded||
        race.deterioration||race.gene_fortify||race.mutation||race.p_mutation||!empty(race.minor)||!empty(race.inactiveTraits))
        return fail('unsupported-race');
    if(Object.entries(tech).some(([k,v])=>!count(v)||!Object.hasOwn(TECH_MAX,k)&&v>0||v>(TECH_MAX[k]??0)))
        return fail('unsupported-technology');
    if(!(tech.currency>=1)||!(tech.military>=1)||!city.morale||!city.compost||city.factory?.on>0||Object.values(race.purgatory||{}).some(v=>!empty(v)))return fail('unsupported-initial-production');
    if(!empty(g.stats?.achieve)||!empty(g.stats?.feat)||!empty(g.blood)||!empty(g.pillars)||
        !g.prestige||Object.values(g.prestige).some(v=>v?.count!==0)||
        Object.entries(g.genes||{}).some(([k,v])=>k==='minor'?!empty(v):!!v))return fail('prestige-or-genes');
    if(city.biome!=='grassland'||!Array.isArray(city.ptrait)||city.ptrait.length||!empty(city.geology)||city.firestorm||city.banquet)
        return fail('unsupported-environment');
    if(Object.entries(city).some(([k,v])=>v&&typeof v==='object'&&(v.count>0||v.on>0)&&!CITY_BUILDINGS.has(k)))
        return fail('unsupported-structure');
    if(['space','interstellar','galaxy','portal','tauceti','eden'].some(k=>Object.values(g[k]||{}).some(v=>v&&typeof v==='object'&&(v.count>0||v.on>0))))
        return fail('advanced-structures');
    if(!civic.govern||civic.govern.type!=='democracy'||civic.govern.fr||civic.govern.rev||civic.govern.protest||civic.govern.scandal||
        !empty(g.govern?.governor)||!empty(g.govern?.policy)||!civic.foreign||
        ['gov0','gov1','gov2'].some(k=>!civic.foreign[k]||civic.foreign[k].occ||civic.foreign[k].anx||civic.foreign[k].buy))
        return fail('unsupported-government');
    if(Object.values(resource).some(r=>r?.trade))return fail('active-trade');
    const pop=resource.sporgar,army=civic.garrison;
    if(!pop||!count(pop.amount)||pop.amount!==pop.max||!army||!count(army.workers)||army.workers!==army.max||army.wounded||army.crew||civic.homeless||civic.d_job!=='unemployed')
        return fail('unstable-population');
    if(!finite(civic.taxes?.tax_rate)||civic.taxes.tax_rate<0)return fail('invalid-tax');
    // Match native job_desc traversal rather than save object order. Reject
    // pending reassignment, hidden employed jobs or incomplete job data.
    const workers={},traitMultiplier=1-5/100;
    let total=0,stress=0;
    for(const job of JOBS){
        const j=civic[job];
        if(!j||!count(j.workers)||!finite(j.impact)||!count(j.assigned)||!Number.isSafeInteger(j.max))return fail('invalid-job:'+job);
        if(j.workers>0&&(!SUPPORTED_JOBS.has(job)||!j.display))return fail('unsupported-job:'+job);
        if(job!=='crew')total+=j.workers;
        if(job!=='craftsman'&&j.display&&j.workers<j.assigned&&civic.unemployed.workers>0&&j.workers<j.max)return fail('pending-worker-assignment:'+job);
        workers[job]=j.workers;
    }
    if(total!==pop.amount)return fail('unstable-workforce');
    // Native morale order: season, weather, pet, unemployed, hunter and
    // garrison stress, ordered job stress, entertainment, then tax/cap.
    const weather=ordinaryWeatherMorale(city.calendar);
    if(!weather)return fail('invalid-weather');
    let morale=100;morale+=weather.season;morale+=weather.weather;
    if(race.pet){
        if(!count(race.pet.event)||!Number.isSafeInteger(race.pet.pet)||!['cat','dog'].includes(race.pet.type))return fail('invalid-pet');
        morale++;if(race.pet.event>0)morale++;
        if(race.pet.pet>0)morale+=race.pet.type==='cat'?2:1;
        else if(race.pet.pet<0)morale-=race.pet.type==='cat'?2:1;
    }
    morale-=workers.unemployed;
    stress-=workers.hunter/5;stress-=army.max/2;
    for(const job of JOBS){
        if(['unemployed','hunter','forager'].includes(job))continue;
        if(!finite(civic[job].stress)||civic[job].stress<=0)return fail('invalid-stress:'+job);
        stress-=workers[job]/civic[job].stress;
    }
    let entertainment=0;
    if(tech.theatre){entertainment+=workers.entertainer*tech.theatre;if(astroSign==='sagittarius')entertainment*=1+5/100;}
    entertainment*=1+(tech.high_tech>=2?25:20)/100;
    morale+=entertainment;
    const tail=ordinaryMoraleTail({moraleBeforeStress:morale,rawStress:stress,anarchy:false,taxRate:civic.taxes.tax_rate,
        baseCap:100+(city.amphitheatre?.count??0),monuments:0,joylessLevel:0,globalMultiplier:1,
        protestAndFatigue:army.protest+army.fatigue});
    if(!tail)return fail('invalid-morale');
    // Native basic coal power and full requested consumer allocation.
    // Other powered structures or partial/variable loads remain native.
    if(g.settings?.lowPowerBalance||!Array.isArray(g.power))return fail('dynamic-power');
    const coalFuel=.35,coalWatts=astroSign==='leo'?+(5*(1+4/100)).toFixed(2):5;
    const generators=city.coal_power?.on??0;
    if(!count(generators))return fail('invalid-generator-count');
    let remaining=generators*coalWatts;
    const powered={};
    for(const [id,b] of Object.entries(city)){
        if(b?.on>0&&id!=='coal_power'&&id!=='compost'&&id!=='garrison'&&!ALLOWED_POWER.has(id))return fail('unsupported-powered-load:'+id);
    }
    for(const id of g.power){
        if(typeof id!=='string')return fail('invalid-power-list');
        const [area,building]=id.split(':');
        if(area!=='city'||!ALLOWED_POWER.has(building)||!city[building]?.on)continue;
        if(Object.hasOwn(powered,building))return fail('duplicate-power-load');
        const on=city[building].on,load=ALLOWED_POWER.get(building);
        if(!count(on)||on*load>remaining)return fail('partial-power-load');
        remaining-=on*load;powered[building]=on;
    }
    for(const [id] of ALLOWED_POWER)if(city[id]?.on>0&&!Object.hasOwn(powered,id))return fail('missing-power-load');
    // No prestige or other modifiers: native workerScale is identity,
    // racialTrait is the democracy 5% penalty, hunting floors before trait.
    const armyHunting=Math.floor(army.workers*(tech.military||1))*traitMultiplier;
    const recipes=Object.keys(BASIC_FOUNDRY_COSTS),craftWorkers={},craftRatio={};
    if(tech.foundry&&!city.foundry)return fail('missing-foundry');
    for(const id of recipes){
        const n=city.foundry?.[id]??0;
        if(!count(n))return fail('invalid-foundry:'+id);
        craftWorkers[id]=n;
        let ratio=1;
        if(tech.foundry>=2)ratio+=city.foundry.count*(tech.foundry>=5?.05:.03);
        if(tech.foundry>=3&&n>1)ratio+=(n-1)*.03;
        if(id==='Plywood'&&tech.foundry>=4&&city.sawmill)ratio+=city.sawmill.count*.02;
        craftRatio[id]=ratio;
    }
    if(Object.values(craftWorkers).reduce((a,b)=>a+b,0)!==workers.craftsman)return fail('foundry-assignment');
    const psychic=Object.fromEntries([...Object.keys(resource),...recipes].map(k=>[k,1]));
    return {ok:true,completeState:false,morale:{...tail,season:weather.season,weather:weather.weather,entertainment,unemployed:-workers.unemployed},
        context:{frozenInputs:true,ordinaryFungalMechanics:true,powerAllocationCertified:true,workers,powered,
            traits:Object.fromEntries(['scienceProfessor','scienceScientist','factory','lumberjack','quarry','miner','coal'].map(k=>[k,traitMultiplier])),
            psychic,globalMultiplier:tail.globalMultiplier,quarantine:1,armyHunting,coalFuel,coalWatts,detritivorePercent:80,compostBiome:1.2,parasiteSoldiers:2,
            foodConsumptionMultiplier:1,fursBiome:1,geminiMultiplier:astroSign==='gemini'?1+.2:1,smelterWoodCost:3,smelterCoalCost:.25,
            shrineMetal:1,lumberBiome:1,stoneBiome:1,copperBiome:1,ironBiome:1,refinery:(city.metal_refinery?.count??0)*6,
            oilProduction:.4,templeCount:0,shrineTax:1,craftWorkers,craftRatio,craftSpeed:1,craftCostFactor:1}};
}
