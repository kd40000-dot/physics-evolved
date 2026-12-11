/* SPDX-License-Identifier: MPL-2.0 */
// Source-derived ordinary terrestrial production, pinned Evolve main.js.
// Inputs are resolved native factors, NOT rounded UI rates. The caller must
// establish eligibility and certify frozen population, weather, morale,
// industry, traits and technology. These operations are a PARTIAL rate
// model; other producers/consumers and state fields are not covered.
const number=x=>Number.isFinite(x)&&x>=0;
const count=x=>Number.isSafeInteger(x)&&x>=0;
export function ordinaryNutrition({foodBase,hunting,globalMultiplier,quarantine,population,soldiers,unemployed,hunters,consumptionMultiplier}={}){
    if(![foodBase,hunting,globalMultiplier,quarantine,population,soldiers,unemployed,hunters,consumptionMultiplier].every(number))return null;
    // main.js 3645-3730, no biodome/forager/banquet/special consumption.
    let generated=foodBase+hunting*quarantine;
    generated*=globalMultiplier;
    const consume=(population+soldiers-(unemployed+hunters)*0.5)*consumptionMultiplier;
    return number(generated)&&number(consume)&&Number.isFinite((generated-consume)*0.25)?
        {generated,consume,delta:(generated-consume)*0.25}:null;
}
export function ordinaryLumber({workers,trait,biome,impact,axe,psychic,sawmills,saw,lumberYards,poweredSawmills,hunger,quarantine,globalMultiplier}={}){
    if(![workers,trait,biome,impact,psychic,hunger,quarantine,globalMultiplier].every(number)||
        ![axe,sawmills,saw,lumberYards,poweredSawmills].every(count)||poweredSawmills>sawmills)return null;
    let base=workers;
    base*=trait;base*=biome;base*=impact;
    base*=(axe>1?(axe-1)*0.35:0)+1;base*=psychic;
    const mills=sawmills*(saw>=2?0.08:0.05)+1, yards=1+lumberYards*0.02;
    let delta=base*mills*yards;
    const psaw=+(delta*hunger*quarantine*globalMultiplier*(poweredSawmills>0?(1+0.04)-1:0)).toFixed(5);
    delta*=(1+poweredSawmills*0.04)*hunger*quarantine*globalMultiplier;
    return Number.isFinite(delta)&&Number.isFinite(psaw)?{delta:delta*0.25,psaw}:null;
}
export function ordinaryStone({workers,trait,impact,hammer,biome,explosives,psychic,quarries,poweredQuarries,hunger,quarantine,globalMultiplier}={}){
    if(![workers,trait,impact,biome,psychic,hunger,quarantine,globalMultiplier].every(number)||
        ![hammer,explosives,quarries,poweredQuarries].every(count)||poweredQuarries>quarries)return null;
    let base=workers*trait;base*=impact;base*=(hammer>0?hammer*0.4:0)+1;
    let environment=biome;
    if(explosives>=2)environment*=1+explosives*0.25;
    base*=environment;base*=psychic;
    let delta=base*(1+quarries*0.02);
    const cnvay=+(delta*hunger*quarantine*globalMultiplier*(poweredQuarries>0?(1+0.04)-1:0)).toFixed(5);
    delta*=(1+poweredQuarries*0.04)*hunger*quarantine*globalMultiplier;
    return Number.isFinite(delta)&&Number.isFinite(cnvay)?{delta:delta*0.25,cnvay}:null;
}
export function ordinaryKnowledge({professors,scientists,professorImpact,scientistImpact,professorTrait,scientistTrait,sundialBase,libraryCount,hunger,globalMultiplier,geminiMultiplier=1}={}){
    if(![professors,scientists,professorImpact,scientistImpact,professorTrait,scientistTrait,sundialBase,hunger,globalMultiplier,geminiMultiplier].every(number)||!count(libraryCount))return null;
    let p=professors;p*=professorImpact;p*=professorTrait;
    let s=scientists;s*=scientistImpact;s*=scientistTrait;
    let delta=p+s;delta*=hunger*globalMultiplier;delta+=sundialBase*globalMultiplier;
    delta*=1+libraryCount*0.05;delta*=geminiMultiplier;
    return Number.isFinite(delta)?delta*0.25:null;
}
export function ordinaryTax({population,soldiers,unemployed,taxRate,fed,hunger,globalMultiplier,bankers,bankerImpact,banking,templeCount,anthropology,shrineMultiplier=1}={}){
    if(![population,soldiers,unemployed,taxRate,hunger,globalMultiplier,bankers,bankerImpact,shrineMultiplier].every(number)||
        ![banking,templeCount,anthropology].every(count)||typeof fed!=='boolean'||hunger!==(fed?1:0.5))return null;
    let income=population+soldiers-unemployed;if(income<0)return null;
    income*=0.4;
    if(fed&&banking>=2)income*=1+bankers*bankerImpact;
    income*=taxRate/20;
    const temple=anthropology>=4?1+templeCount*0.025:1;
    let delta=income*temple*hunger*shrineMultiplier;delta*=globalMultiplier;
    return Number.isFinite(delta)?{delta:+(delta*0.25).toFixed(2),rawIncome:delta}:null;
}
// Explicit partial coverage. Do not feed this into the full-state projector
// as completeOperations: true. More native producers and consumers must be
// audited and ordered, and state fields psaw/cnvay/rawCash must have owners.
export function compileOrdinaryTerrestrialRates(input){
    if(input?.frozenInputs!==true||input?.ordinaryMechanics!==true)return {ok:false,reason:'uncertified-terrestrial'};
    const food=ordinaryNutrition(input.food),wood=ordinaryLumber(input.lumber),stone=ordinaryStone(input.stone),
        knowledge=ordinaryKnowledge(input.knowledge),money=ordinaryTax(input.tax);
    if(!food||!wood||!stone||knowledge===null||!money)return {ok:false,reason:'invalid-terrestrial-input'};
    return {ok:true,completeOperations:false,operations:[
        {id:'Food',delta:food.delta},{id:'Knowledge',delta:knowledge},{id:'Lumber',delta:wood.delta},
        {id:'Stone',delta:stone.delta},{id:'Money',delta:money.delta}
    ],nutrition:{generated:food.generated,consume:food.consume},derived:{psaw:wood.psaw,cnvay:stone.cnvay,rawIncome:money.rawIncome}};
}

// Ordinary farm worker value from jobs.js: farmerValue, and weather/mill
// application from main.js consumption block. Caller resolves racialTrait,
// workerScale and biome factors, and excludes special diets/servants.
export function ordinaryFarm({workers,farmCount,farmerImpact,agriculture,hoe,biome,trait,
    millCount,millOn,temp,weather,virgo=1,quarantine=1,psychic=1}={}){
    if(![workers,farmerImpact,biome,trait,virgo,quarantine,psychic].every(number)||
        ![farmCount,agriculture,hoe,millCount,millOn,temp,weather].every(count)||
        millOn>millCount||temp>2||weather>2)return null;
    const value=farm=>{
        let farming=farmerImpact;
        if(farm)farming+=agriculture>=2?1.15:0.65;
        farming*=1+(hoe>0?hoe/3:0);
        farming*=biome;farming*=trait;farming*=agriculture>=7?1.1:1;
        return farming;
    };
    const farmers=Math.min(workers,farmCount),hands=workers-farmers;
    let weatherMultiplier=1;
    if(temp===0)weatherMultiplier*=weather===0?0.7:0.85;
    if(weather===2)weatherMultiplier*=1.1;
    let millMultiplier=1;
    millMultiplier+=(millCount-millOn)*(agriculture>=5?0.05:0.03);
    const food=farmers*value(true)+hands*value(false);
    const foodBase=food*virgo*weatherMultiplier*millMultiplier*quarantine*psychic;
    return number(foodBase)?{foodBase,farmers,farmhands:hands,weatherMultiplier,millMultiplier}:null;
}

// The native morale calculation has many independently varying components.
// These helpers isolate the ordinary weather/season terms and the final
// tax, stress and cap map; the caller must certify other terms and ordering.
export function ordinaryWeatherMorale({season,year,temp,weather,wind}={}){
    if(![season,year,temp,weather,wind].every(count)||season>3||temp>2||weather>2||wind>2)return null;
    const seasonBonus=season===0&&year>0?5:season===3?-5:0;
    let weatherBonus=0;
    if(weather===0&&temp>0)weatherBonus=wind===1?-5:-2;
    else if(weather===2&&(wind===0&&temp<2||wind===1&&temp===2))weatherBonus=2;
    return {season:seasonBonus,weather:weatherBonus};
}
export function ordinaryMoraleTail({moraleBeforeStress,rawStress,anarchy,taxRate,baseCap,monuments,joylessLevel,
    globalMultiplier,foreignAnnexations=0,protestAndFatigue=0}={}){
    if(!Number.isFinite(moraleBeforeStress)||!Number.isFinite(rawStress)||
        ![taxRate,baseCap,globalMultiplier,protestAndFatigue].every(number)||
        ![monuments,joylessLevel,foreignAnnexations].every(count)||foreignAnnexations>3||baseCap<100||typeof anarchy!=='boolean')return null;
    // Restricted to ordinary non-oligarchic, non-dictatorial, non-federation
    // governments without special stress/minimum/cap modifiers or revolution.
    let stress=rawStress;if(anarchy)stress/=2;
    for(let i=0;i<foreignAnnexations;i++)stress*=1.1;
    stress=+stress.toFixed(1);
    let morale=moraleBeforeStress;morale+=stress;
    let tax=20-taxRate;morale-=taxRate-20;
    if(taxRate>40){const high=taxRate-40;tax-=high*0.5;morale-=high*0.5;}
    const warmonger=protestAndFatigue>2?-Math.round(Math.log2(protestAndFatigue)):0;
    morale+=warmonger;
    let cap=baseCap;cap+=monuments*2;
    if(taxRate<20)cap+=10-Math.floor(taxRate/2);
    cap+=joylessLevel*2;
    const potential=+morale.toFixed(1);
    if(morale<50)morale=50;else if(morale>cap)morale=cap;
    let multiplier=globalMultiplier;
    if(morale<100)multiplier*=morale/100;else multiplier*=1+(morale-100)/200;
    if(![stress,tax,warmonger,cap,potential,morale,multiplier].every(Number.isFinite))return null;
    return {stress,tax,warmonger,cap,potential,current:morale,globalMultiplier:multiplier};
}

// Fungal food production (main.js 3444-3470). Native compost consumes wood
// BEFORE lumber income, so net rates alone cannot certify throughput.
// Inputs are native-resolved factors; preserve multiplication order.
export function detritivoreCompost({lumber,operating,compostTech,traitPercent,biome=1,trashed=1,psychic=1,freeFuel=false}={}){
    if(![lumber,traitPercent,biome,trashed,psychic].every(number)||
        ![operating,compostTech].every(count)||typeof freeFuel!=='boolean')return null;
    const active=freeFuel?operating:Math.min(operating,Math.floor(lumber/0.125));
    const woodDelta=freeFuel?0:-(active*0.5*0.25);
    let foodBase=active*(1.2+compostTech*(traitPercent/100));
    foodBase*=biome;foodBase*=trashed;foodBase*=psychic;
    return number(foodBase)?{active,woodDelta:woodDelta||0,foodBase,
        minimumLumber:freeFuel?0:active*0.125}:null;
}
// Parasite consumption excludes a resolved number of soldiers, and
// Sporgar's fungal traits constrain reproduction by weather and wind.
export function fungalPopulationFactors({soldiers,parasiteSoldiers=0,parasite=false,spongy=false,
    weather,wind,isolation=false,cataclysm=false,orbitDecayed=false}={}){
    if(![soldiers,parasiteSoldiers].every(number)||![weather,wind].every(count)||
        weather>2||wind>2||![parasite,spongy,isolation,cataclysm,orbitDecayed].every(x=>typeof x==='boolean'))return null;
    return {consumingSoldiers:parasite&&!isolation?Math.max(0,soldiers-parasiteSoldiers):soldiers,
        growthAllowed:!(spongy&&weather===0)&&!(parasite&&wind===0&&!cataclysm&&!orbitDecayed),
        extraGarrisonCapacity:parasite&&!isolation?parasiteSoldiers:0};
}
// Exact dyadic lumber model for a single fixed compost throughput regime.
// The rest of the economy must certify that lumber income is the only
// subsequent lumber operation and all inputs/other resources are frozen.
// End BEFORE throughput changes; caller re-solves Food and Wood together.
export function planCompostLumberWindow(input,ticks){
    const fail=reason=>({ok:false,processed:0,reason});
    if(input?.frozenInputs!==true||input?.soleLumberOperations!==true||
        !Number.isSafeInteger(ticks)||ticks<1)return fail('uncertified-compost');
    const {lumber,lumberMax,lumberIncome}=input;
    const compost=detritivoreCompost(input);
    if(!compost||![lumberMax,lumberIncome].every(number)||lumber>lumberMax)return fail('invalid-compost');
    const S=1048576,B=2**45;
    const units=x=>Number.isSafeInteger(x*S)&&Math.abs(x*S)<=B?x*S:null;
    const x=units(lumber),cap=units(lumberMax),income=units(lumberIncome),cost=units(-compost.woodDelta);
    if([x,cap,income,cost].some(v=>v===null)||cap===0)return fail('non-exact-compost-grid');
    // Native temporary buffer reduced by the wood consumption.
    const delta=Math.min(income,cap)-cost;
    const position=n=>{
        if(delta>0&&n>=Math.ceil((cap-x)/delta))return cap;
        if(delta<0&&n>=Math.ceil(x/-delta))return 0;
        return x+n*delta;
    };
    const activeAt=n=>input.freeFuel?input.operating:Math.min(input.operating,Math.floor(position(n)/(S/8)));
    // A clipped affine recurrence is monotone. A throughput predicate can
    // change only once during this regime, so binary-search its first change.
    let processed=ticks;
    if(activeAt(ticks-1)!==compost.active){
        let lo=0,hi=ticks-1;
        while(hi-lo>1){const mid=lo+Math.floor((hi-lo)/2);if(activeAt(mid)===compost.active)lo=mid;else hi=mid;}
        processed=hi;
    }
    return {ok:true,processed,lumber:position(processed)/S,active:compost.active,
        operations:[{id:'Lumber',delta:compost.woodDelta},{id:'Lumber',delta:lumberIncome}],
        foodBase:compost.foodBase,reason:processed<ticks?'compost-throughput':'interval-end'};
}
