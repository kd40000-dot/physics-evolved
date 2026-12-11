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
