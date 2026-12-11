/* SPDX-License-Identifier: MPL-2.0 */
// Source-ordered, detached ordinary fungal economy. Native helper factors
// (army rating, trait, government, power, production, shrine) must be
// resolved at the interval start by a source adapter. No sampled rates.
// This compiler intentionally reports partial state coverage; even when
// all requested production is supported, it does not certify other writes.
import {detritivoreCompost,fungalPopulationFactors,ordinaryNutrition,ordinaryLumber,ordinaryStone,ordinaryKnowledge,ordinaryTax} from './pe-terrestrial.js';
import {coalGeneration,ordinarySmelter,ordinaryCoal,ordinaryCement,ordinaryMetals,ordinaryAluminium,ordinaryFurs,ordinaryOil,ordinaryFoundryRecipe,BASIC_FOUNDRY_COSTS} from './pe-terrestrial-industry.js';

const count=x=>Number.isSafeInteger(x)&&x>=0;
const number=x=>Number.isFinite(x)&&x>=0;
const bits=new DataView(new ArrayBuffer(8));
function adjacent(x,up){
    if(x===0)return up?Number.MIN_VALUE:0;
    bits.setFloat64(0,x);
    bits.setBigUint64(0,bits.getBigUint64(0)+(up?1n:-1n));
    return bits.getFloat64(0);
}
// Native floor(stock/unit)>=workers. Correct for rounded multiplication
// AND division at a one-ULP boundary, not just stock >= unit*workers.
export function fullVolumeMinimum(unit,workers){
    if(!Number.isFinite(unit)||unit<=0||!count(workers))return null;
    if(workers===0)return 0;
    let x=unit*workers;
    if(!Number.isFinite(x)||x<=0)return null;
    const valid=v=>Math.floor(v/unit)>=workers;
    for(let i=0;i<8;i++){
        if(!valid(x)){x=adjacent(x,true);if(!Number.isFinite(x))return null;}
        else{const lower=adjacent(x,false);if(!valid(lower))return x;x=lower;}
    }
    return null;
}
export function compileFungalEconomy(g,context){
    const fail=reason=>({ok:false,reason,completeOperations:false});
    if(context?.frozenInputs!==true||context?.ordinaryFungalMechanics!==true||
        !g?.race?.detritivore||!g.city||!g.tech||!g.civic||!g.resource)
        return fail('uncertified-fungal-economy');
    const {city,tech,civic,race}=g, c=context;
    const needed=['Food','Lumber','Stone','Money','Knowledge','Furs','Copper','Iron','Aluminium','Cement','Coal','Oil','Steel',...Object.keys(BASIC_FOUNDRY_COSTS),race.species];
    const resources={};
    for(const id of needed){
        const r=g.resource[id];
        if(!r||!number(r.amount)||!Number.isFinite(r.max)||r.max>=0&&r.amount>r.max)return fail('invalid-stock:'+id);
        resources[id]={amount:r.amount,max:r.max};
    }
    const stock=Object.fromEntries(Object.entries(resources).map(([id,r])=>[id,r.amount]));
    const temp=Object.fromEntries(Object.entries(resources).map(([id,r])=>[id,r.max>0?r.max+r.amount:r.max]));
    const operations=[],guards=[],derived={};
    function guard(id,min,reason){
        if(!number(min)||!Object.hasOwn(stock,id))throw Error('invalid-guard:'+id);
        if(stock[id]<min)throw Error(reason);
        guards.push({id,min,before:operations.length,reason});
    }
    function add(ops){
        for(const op of ops){
            const {id,delta}=op;
            if(!Object.hasOwn(stock,id)||!Number.isFinite(delta))throw Error('invalid-operation:'+id);
            let next=stock[id]+delta;
            if(temp[id]>=0&&next>temp[id])next=temp[id];
            else if(next<0)throw Error('depletion:'+id);
            if(!Number.isFinite(next))throw Error('overflow:'+id);
            stock[id]=next;
            if(delta<0&&temp[id]>=0)temp[id]=Math.max(0,temp[id]+delta);
            operations.push({id,delta});
        }
    }
    const one=(id,delta)=>add([{id,delta}]);
    const n=k=>city[k]?.count??0, on=k=>city[k]?.on??0, t=k=>tech[k]??0;
    const p=k=>c.powered?.[k]??0, w=k=>c.workers?.[k], impact=k=>civic[k]?.impact;
    const trait=k=>c.traits?.[k], psychic=k=>c.psychic?.[k];
    const common={hunger:1,quarantine:c.quarantine,globalMultiplier:c.globalMultiplier};
    function must(v,reason){if(v===null||v===undefined)throw Error(reason);return v;}
    try{
        if(!number(c.globalMultiplier)||!number(c.quarantine)||!number(c.armyHunting)||
            !count(resources[race.species].amount)||resources[race.species].amount!==resources[race.species].max||
            civic.homeless!==0||!number(civic.garrison?.workers)||!number(civic.unemployed?.workers))throw Error('unstable-population');
        // Power generators precede food and other production. Individual
        // repeated coal debits preserve native rounding.
        const gen=must(coalGeneration({stock:stock.Coal,requested:on('coal_power'),unitFuel:c.coalFuel,watts:c.coalWatts}),'coal-power');
        if(!gen.completeFuel)throw Error('coal-power-fuel');
        derived.supply=gen.supply;
        add(gen.operations);
        // Power allocation is owned by a separate source-resolved domain.
        if(c.powerAllocationCertified!==true)throw Error('uncertified-power-allocation');
        const compost=must(detritivoreCompost({lumber:stock.Lumber,operating:on('compost'),compostTech:t('compost'),
            traitPercent:c.detritivorePercent,biome:c.compostBiome,trashed:1,psychic:psychic('Food')}),'compost');
        if(compost.active!==on('compost'))throw Error('compost-throughput');
        guard('Lumber',compost.minimumLumber,'compost-throughput');one('Lumber',compost.woodDelta);
        const pop=must(fungalPopulationFactors({soldiers:civic.garrison.workers,parasiteSoldiers:c.parasiteSoldiers,
            parasite:!!race.parasite,spongy:!!race.spongy,weather:city.calendar?.weather,wind:city.calendar?.wind}),'fungal-population');
        const food=must(ordinaryNutrition({foodBase:compost.foodBase,hunting:c.armyHunting/3*psychic('Food'),
            globalMultiplier:c.globalMultiplier,quarantine:c.quarantine,population:stock[race.species],
            soldiers:pop.consumingSoldiers,unemployed:civic.unemployed.workers,hunters:w('hunter'),consumptionMultiplier:c.foodConsumptionMultiplier}),'nutrition');
        one('Food',food.delta);guard('Food',Number.MIN_VALUE,'food-zero');
        derived.nutrition=food;
        if(g.resource.Furs.display)one('Furs',must(ordinaryFurs({...common,armyHunting:c.armyHunting,biome:c.fursBiome,psychic:psychic('Furs')}),'furs'));
        one('Knowledge',must(ordinaryKnowledge({...common,professors:w('professor'),scientists:w('scientist'),professorImpact:impact('professor'),scientistImpact:impact('scientist'),
            professorTrait:trait('scienceProfessor'),scientistTrait:trait('scienceScientist'),sundialBase:t('primitive')>=3?1:0,libraryCount:n('library'),geminiMultiplier:c.geminiMultiplier}),'knowledge'));
        if(g.resource.Cement.display){
            const cement=must(ordinaryCement({...common,workers:w('cement_worker'),stone:stock.Stone,cementTech:t('cement'),impact:impact('cement_worker'),
                trait:trait('factory'),psychic:psychic('Cement'),poweredCount:p('cement_plant')}),'cement');
            if(cement.active!==w('cement_worker'))throw Error('cement-throughput');
            guard('Stone',cement.minimumStone,'cement-throughput');add(cement.operations);derived.cementCnvay=cement.cnvay;
        }
        let ironSmelter=0;
        if(n('smelter')){
            const sm=city.smelter;
            if(sm.Oil||sm.Star||sm.Inferno||sm.Iridium||sm.cap!==sm.count||sm.Wood+sm.Coal!==sm.cap)
                throw Error('unsupported-smelter-allocation');
            const s=must(ordinarySmelter({...common,wood:stock.Lumber,coal:stock.Coal,ironStock:stock.Iron,woodUnits:sm.Wood,coalUnits:sm.Coal,
                ironUnits:sm.Iron,steelUnits:sm.Steel,woodCost:c.smelterWoodCost,coalCost:c.smelterCoalCost,smelting:t('smelting'),
                steelVisible:!!g.resource.Steel.display,psychicSteel:psychic('Steel'),shrineMultiplier:c.shrineMetal}),'smelter');
            if(!s.completeFuel)throw Error('smelter-throughput');
            guard('Lumber',must(fullVolumeMinimum(c.smelterWoodCost*.25,sm.Wood),'smelter-wood-guard'),'smelter-wood');
            guard('Coal',must(fullVolumeMinimum(c.smelterCoalCost*.25,sm.Coal),'smelter-coal-guard'),'smelter-coal');
            add(s.operations.slice(0,3));
            if(g.resource.Steel.display){guard('Iron',sm.Steel*.5,'steel-iron');guard('Coal',sm.Steel*.0625,'steel-coal');add(s.operations.slice(3));}
            ironSmelter=s.ironMultiplier;
        }
        const lumber=must(ordinaryLumber({...common,workers:w('lumberjack'),trait:trait('lumberjack'),biome:c.lumberBiome,
            impact:impact('lumberjack'),axe:t('axe'),psychic:psychic('Lumber'),sawmills:n('sawmill'),saw:t('saw'),lumberYards:n('lumber_yard'),poweredSawmills:p('sawmill')}),'lumber');
        one('Lumber',lumber.delta);derived.psaw=lumber.psaw;
        const stoneInput={...common,workers:w('quarry_worker'),trait:trait('quarry'),impact:impact('quarry_worker'),hammer:t('hammer'),biome:c.stoneBiome,
            explosives:t('explosives'),psychic:psychic('Stone'),quarries:n('rock_quarry'),poweredQuarries:p('rock_quarry')};
        const stone=must(ordinaryStone(stoneInput),'stone');
        one('Stone',stone.delta);derived.quarryCnvay=stone.cnvay;
        if(n('metal_refinery')){
            let base=stoneInput.workers*stoneInput.trait;base*=stoneInput.impact;base*=(stoneInput.hammer>0?stoneInput.hammer*.4:0)+1;
            let env=stoneInput.biome;if(stoneInput.explosives>=2)env*=1+stoneInput.explosives*.25;
            base*=env;base*=stoneInput.psychic;
            const a=must(ordinaryAluminium({...common,stoneBase:base,rockQuarry:1+n('rock_quarry')*.02,powerMultiplier:1+p('rock_quarry')*.04,
                powerSingle:p('rock_quarry')?1+.04:1,geology:city.geology?.Aluminium??0,psychic:psychic('Aluminium'),shrine:c.shrineMetal,
                alumina:t('alumina'),poweredRefineries:p('metal_refinery'),refinery:c.refinery}),'aluminium');
            one('Aluminium',a.delta);derived.aluminium=a;
        }
        const metals=must(ordinaryMetals({...common,workers:w('miner'),trait:trait('miner'),impact:impact('miner'),pickaxe:t('pickaxe'),explosives:t('explosives'),
            mineOn:!!on('mine'),poweredCount:p('mine'),copperTech:!!t('copper'),copperGeology:city.geology?.Copper??0,ironGeology:city.geology?.Iron??0,
            copperBiome:c.copperBiome,ironBiome:c.ironBiome,psychicCopper:psychic('Copper'),psychicIron:psychic('Iron'),
            ironSmelter,shrine:c.shrineMetal}),'metals');
        add(metals.operations.filter(op=>g.resource[op.id].display));derived.cpow=metals.cpow;derived.ipow=metals.ipow;
        if(g.resource.Coal.display){
            const coal=must(ordinaryCoal({...common,workers:w('coal_miner'),trait:trait('coal'),impact:impact('coal_miner'),pickaxe:t('pickaxe'),explosives:t('explosives'),
                geology:city.geology?.Coal??0,psychic:psychic('Coal'),poweredCount:p('coal_mine'),requestedOn:!!on('coal_mine')}),'coal');
            one('Coal',coal.delta);derived.coalCpow=coal.cpow;
        }
        if(g.resource.Oil.display)one('Oil',must(ordinaryOil({...common,wells:n('oil_well'),production:c.oilProduction,psychic:psychic('Oil')}),'oil'));
        const tax=must(ordinaryTax({...common,population:stock[race.species],soldiers:civic.garrison.workers,unemployed:civic.unemployed.workers,
            taxRate:civic.taxes?.tax_rate,fed:true,bankers:civic.banker?.workers,bankerImpact:impact('banker'),banking:t('banking'),
            templeCount:c.templeCount,anthropology:t('anthropology'),shrineMultiplier:c.shrineTax}),'tax');
        one('Money',tax.delta);derived.rawCash=tax.rawIncome;
        if(t('foundry')){
            if(!city.foundry||Object.entries(city.foundry).some(([k,v])=>['Bronze','Mythril','Aerogel','Nanoweave','Scarletite','Quantium','Thermite'].includes(k)&&v>0))
                throw Error('unsupported-foundry');
            for(const id of Object.keys(BASIC_FOUNDRY_COSTS)){
                const workers=c.craftWorkers?.[id];
                if(!count(workers))throw Error('foundry-workers:'+id);
                const res=BASIC_FOUNDRY_COSTS[id].r;
                const f=must(ordinaryFoundryRecipe({id,stock:stock[res],workers,ratio:c.craftRatio?.[id],speed:c.craftSpeed,
                    costFactor:c.craftCostFactor,psychic:psychic(id)}),'foundry:'+id);
                if(f.volume!==workers)throw Error('foundry-throughput:'+id);
                guard(res,must(fullVolumeMinimum(f.unit,workers),'foundry-stock-guard'),'foundry-throughput:'+id);add(f.operations);
            }
        }
        return {ok:true,resources,operations,guards,derived,completeOperations:false,completeState:false,
            oneTick:Object.fromEntries(Object.entries(stock).map(([id,x])=>[id,resources[id].max>=0?Math.min(x,resources[id].max):x]))};
    }catch(error){return fail(String(error.message||error));}
}
