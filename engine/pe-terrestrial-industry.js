/* SPDX-License-Identifier: MPL-2.0 */
// Source-derived terrestrial industry kernels for pinned Evolve main.js.
// The caller resolves native action cost/trait helpers and certifies the
// supported structure/technology subset. No live state mutation.
const count=x=>Number.isSafeInteger(x)&&x>=0;
const number=x=>Number.isFinite(x)&&x>=0;
export function coalGeneration({stock,requested,unitFuel,watts,resource='Coal'}={}){
    if(![stock,unitFuel,watts].every(number)||!count(requested)||requested>100000||
        typeof resource!=='string'||!resource)return null;
    // Native power generation spends fuel one generator at a time; a
    // failed consumption empties the remaining stock and disables the rest.
    // Preserve repeated operation order even for decimal fuel costs.
    const delta=-(unitFuel*0.25),operations=[];
    let amount=stock,active=0;
    for(;active<requested;active++){
        operations.push({id:resource,delta});
        const next=amount+delta;
        if(next<0){amount=0;break;}
        amount=next;
    }
    const supply=active*watts;
    if(!number(supply))return null;
    return {active,amount,supply,operations,completeFuel:active===requested};
}
export function ordinarySmelter({wood,coal,ironStock,woodUnits,coalUnits,ironUnits,steelUnits,woodCost,coalCost,
    smelting,steelVisible,steelenLevel=0,lamentis=false,psychicSteel=1,hunger=1,globalMultiplier=1,shrineMultiplier=1}={}){
    if(![wood,coal,ironStock,woodCost,coalCost,psychicSteel,hunger,globalMultiplier,shrineMultiplier].every(number)||
        ![woodUnits,coalUnits,ironUnits,steelUnits,smelting,steelenLevel].every(count)||
        woodUnits+coalUnits!==ironUnits+steelUnits||
        typeof steelVisible!=='boolean'||typeof lamentis!=='boolean'||
        (!steelVisible&&steelUnits>0)||woodUnits>0&&woodCost===0||coalUnits>0&&coalCost===0)return null;
    // Fixed allocation, wood/coal only, no advanced fuels or special race.
    // Native fuel shortfall disables steel first, then iron.
    const activeWood=woodUnits?Math.min(woodUnits,Math.floor(wood/(woodCost*0.25))):0;
    const activeCoal=coalUnits?Math.min(coalUnits,Math.floor(coal/(coalCost*0.25))):0;
    let disable=woodUnits+coalUnits-activeWood-activeCoal;
    let steel=steelUnits-Math.min(disable,steelUnits);
    disable-=steelUnits-steel;
    let iron=ironUnits-Math.min(disable,ironUnits);
    const woodBurn=activeWood*woodCost;
    const coalBurn=activeCoal*coalCost;
    // The following native steel check reads coal AFTER smelter fuel
    // consumption and iron BEFORE mining. Integer costs here are dyadic.
    const coalLeft=Math.max(0,coal-coalBurn*0.25);
    steel=Math.min(steel,Math.floor(ironStock/0.5),Math.floor(coalLeft/0.0625));
    let steelBase=1;
    if(steelenLevel>=1)steelBase*=1+steelenLevel*2/100;
    if(lamentis)steelBase*=1.1;
    for(let i=4;i<=6;i++)if(smelting>=i)steelBase*=1.2;
    if(smelting>=7)steelBase*=1.25;
    const output=steel*steelBase*psychicSteel;
    let steelDelta=output;steelDelta*=hunger*globalMultiplier*shrineMultiplier;steelDelta*=0.25;
    iron*=smelting>=3?1.2:1;
    if(smelting>=7)iron*=1.25;
    if(![steelDelta,iron,woodBurn,coalBurn].every(number))return null;
    const operations=[{id:'Lumber',delta:-(woodBurn*0.25)},{id:'Coal',delta:-(coalBurn*0.25)},{id:'Oil',delta:0}];
    if(steelVisible)operations.push({id:'Iron',delta:-(steel*2*0.25)},{id:'Coal',delta:-(steel*0.25*0.25)},{id:'Steel',delta:steelDelta});
    return {activeWood,activeCoal,activeSteel:steel,ironMultiplier:iron,operations,
        // Minimum initial stocks for full requested allocation, before
        // earlier operations in the tick are considered by the coordinator.
        guards:[{id:'Lumber',minimum:woodUnits*woodCost*0.25},
            {id:'Coal',minimum:coalUnits*coalCost*0.25+steelUnits*0.0625},
            {id:'Iron',minimum:steelUnits*0.5}],
        completeFuel:activeWood===woodUnits&&activeCoal===coalUnits&&steel===steelUnits};
}
export function ordinaryCoal({workers,trait,pickaxe,explosives,geology=0,impact,psychic=1,poweredCount=0,requestedOn=false,
    hunger=1,quarantine=1,globalMultiplier=1}={}){
    if(![workers,trait,impact,psychic,hunger,quarantine,globalMultiplier].every(number)||
        ![pickaxe,explosives,poweredCount].every(count)||!Number.isFinite(geology)||geology< -1||
        typeof requestedOn!=='boolean'||!requestedOn&&poweredCount>0)return null;
    let base=workers;base*=trait;
    base*=(pickaxe>0?pickaxe*0.12:0)+1;
    if(explosives>=2)base*=0.95+explosives*0.15;
    if(geology)base*=geology+1;
    let power=1,single=1;
    if(requestedOn){power+=poweredCount*0.05;single+=0.05;}
    base*=impact*psychic;
    let delta=base*hunger*quarantine*globalMultiplier;
    const cpow=+(delta*(single-1)).toFixed(5);
    delta*=power;
    return Number.isFinite(delta)?{delta:delta*0.25,cpow}:null;
}
export function ordinaryCement({workers,stone,cementTech,impact,trait,psychic=1,poweredCount=0,hunger=1,quarantine=1,
    globalMultiplier=1,lamentis=false}={}){
    if(![stone,impact,trait,psychic,hunger,quarantine,globalMultiplier].every(number)||
        ![workers,cementTech,poweredCount].every(count)||typeof lamentis!=='boolean')return null;
    const active=Math.min(workers,Math.floor(stone/0.75));
    let base=cementTech>=4?(cementTech>=7?1.45:1.2):1;
    base*=impact;base*=trait;if(lamentis)base*=1.1;
    let output=active*base*psychic;
    let powered=1,single=1;
    if(poweredCount){const rate=cementTech>=6?0.08:0.05;powered+=poweredCount*rate;single+=rate;}
    const cnvay=+(output*hunger*quarantine*globalMultiplier*(single-1)).toFixed(5);
    output*=powered*hunger*quarantine*globalMultiplier;
    return Number.isFinite(output)?{active,cnvay,operations:[{id:'Stone',delta:-(active*3*0.25)},{id:'Cement',delta:output*0.25}],minimumStone:workers*0.75}:null;
}

// Pinned main.js 6117-6352. No special mining traits or offworld sources;
// modifiers supplied by native helper functions, not display rates.
export function ordinaryMetals({workers,trait,impact,pickaxe,explosives,dense=1,permafrost=1,
    mineOn=false,poweredCount=0,copperTech=false,copperGeology=0,ironGeology=0,
    copperBiome=1,ironBiome=1,psychicCopper=1,psychicIron=1,ironSmelter=0,
    shrine=1,hunger=1,quarantine=1,globalMultiplier=1}={}){
    if(![workers,trait,impact,dense,permafrost,copperBiome,ironBiome,psychicCopper,psychicIron,ironSmelter,shrine,hunger,quarantine,globalMultiplier].every(number)||
        ![pickaxe,explosives,poweredCount].every(count)||![copperGeology,ironGeology].every(x=>Number.isFinite(x)&&x>=-1)||
        typeof mineOn!=='boolean'||typeof copperTech!=='boolean'||!mineOn&&poweredCount>0)return null;
    let base=workers;base*=trait;base*=impact;base*=dense;base*=permafrost;
    base*=(pickaxe>0?pickaxe*0.15:0)+1;
    if(explosives>=2)base*=0.95+explosives*0.15;
    let power=1,single=1;
    if(mineOn){power+=poweredCount*0.05;single+=1.05;}
    let c=1/7;if(copperTech)c*=1.2;
    let copper=base*c*psychicCopper;if(copperGeology)copper*=copperGeology+1;copper*=copperBiome;
    let cd=copper*shrine*1*hunger*quarantine*globalMultiplier;
    const cpow=+(cd*(single-1)).toFixed(5);cd*=power;
    let iron=base*(1/4)*psychicIron;if(ironGeology)iron*=ironGeology+1;iron*=ironBiome;
    let id=((iron*1*power*quarantine)+0+0+0+0)*(1+ironSmelter*0.1)*shrine;
    const ipow=+(iron*quarantine*hunger*globalMultiplier*(power-1)).toFixed(5);
    id*=hunger*globalMultiplier;
    return [cd,id,cpow,ipow].every(Number.isFinite)?{operations:[{id:'Copper',delta:cd*0.25},{id:'Iron',delta:id*0.25}],cpow,ipow}:null;
}
// Ordinary aluminium is derived from the quarry's *base*, not the final
// displayed Stone rate. Native applies quarry and power multipliers here.
export function ordinaryAluminium({stoneBase,rockQuarry,powerMultiplier,powerSingle,geology=0,psychic=1,
    shrine=1,hunger=1,quarantine=1,globalMultiplier=1,refinery=0,alumina=0,poweredRefineries=0}={}){
    if(![stoneBase,rockQuarry,powerMultiplier,powerSingle,psychic,shrine,hunger,quarantine,globalMultiplier,refinery].every(number)||
        ![alumina,poweredRefineries].every(count)||!Number.isFinite(geology)||geology< -1)return null;
    let base=stoneBase*0.08;
    if(base>0){if(geology)base*=geology+1;base*=psychic;}
    let delta=base*1+0;delta*=rockQuarry*1*shrine*hunger*quarantine*globalMultiplier;
    const cnvay=+(delta*(powerSingle-1)).toFixed(5);delta*=powerMultiplier;
    let pwr=null;
    if(alumina>=2){refinery+=poweredRefineries*6*quarantine;pwr=+(delta*(6*quarantine/100)).toFixed(5);}
    delta*=1+refinery/100;
    return Number.isFinite(delta)?{delta:delta*0.25,cnvay,pwr,refinery}:null;
}
export function ordinaryFurs({armyHunting,biome=1,psychic=1,hunger=1,globalMultiplier=1,quarantine=1}={}){
    if(![armyHunting,biome,psychic,hunger,globalMultiplier,quarantine].every(number))return null;
    let hunting=armyHunting/10;hunting*=biome;hunting*=psychic;
    const delta=hunting*hunger*globalMultiplier*quarantine*0.25;
    return Number.isFinite(delta)?delta:null;
}
export function ordinaryOil({wells,production,psychic=1,quarantine=1,hunger=1,globalMultiplier=1}={}){
    if(!count(wells)||![production,psychic,quarantine,hunger,globalMultiplier].every(number))return null;
    let base=production*wells;base*=psychic;
    let delta=base*quarantine+0+0;delta*=hunger*globalMultiplier;
    return Number.isFinite(delta)?delta*0.25:null;
}
// Basic foundry costs from resources.js craftCost(), restricted to ordinary
// early terrestrial recipes (no high-pop, flier, wasteful or special costs).
export const BASIC_FOUNDRY_COSTS=Object.freeze({
    Plywood:Object.freeze({r:'Lumber',a:100}),Brick:Object.freeze({r:'Cement',a:40}),
    Wrought_Iron:Object.freeze({r:'Iron',a:80}),Sheet_Metal:Object.freeze({r:'Aluminium',a:120})
});
// Native craft order and volume rule. Inputs are current PRE-recipe
// stocks; this does not treat the sum of rates as available materials.
export function ordinaryFoundryRecipe({id,stock,workers,ratio,speed=1,costFactor=1,psychic=1}={}){
    const cost=BASIC_FOUNDRY_COSTS[id];
    if(!cost||![stock,workers,ratio,psychic].every(number)||![1,2].includes(speed)||!Number.isFinite(costFactor)||costFactor<=0)return null;
    const unit=cost.a*speed*costFactor/140;
    const volume=Math.min(workers,Math.floor(stock/unit));
    const consume=volume*cost.a*costFactor*speed*0.25/140;
    const delta=ratio*volume*speed*0.25/140*psychic;
    if(![volume,consume,delta,unit].every(Number.isFinite))return null;
    return {volume,operations:[{id:cost.r,delta:-consume},{id,delta}],
        // The next representable threshold cannot be inferred merely
        // from the rounded product unit*workers. Check floor directly.
        input:cost.r,unit,requested:workers,usage:consume/0.25};
}
