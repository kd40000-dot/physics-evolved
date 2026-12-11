import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const src=readFileSync(new URL('../engine/pe-terrestrial-capacity.js',import.meta.url),'utf8');
const {BASE_CAPS,BASE_LABOR,calculateOrdinaryCapacity,certifyCapacityFixedPoint}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const native=p=>execFileSync('git',['show','HEAD:src/'+p],{cwd:new URL('../upstream/',import.meta.url),encoding:'utf8',maxBuffer:4*1024*1024});
const main=native('main.js'),actionsSrc=native('actions.js');
const lines=main.split('\n'),take=(a,b)=>lines.slice(a-1,b).join('\n');
// Use verbatim pinned native blocks for the target subset. The complete
// midLoop is not claimed equivalent; inactive branches are omitted.
const chunks=[
 [8188,8270],[8338,8344],[8590,8603],[8622,8661],[8671,8680],
 [8717,8719],[8726,8731],[8795,8799],[8805,8824],
 [8928,8932],[8943,8953],[9127,9131],[9142,9146],[9266,9271],
 [9275,9353],[9558,9570],[9642,9659],[9769,9771],[9861,9885],[10308,10314],[10347,10357]
];
// Complete a few intentionally truncated native blocks by anchors rather
// than matching brace indentation from unrelated code.
const find=(start,end)=>{let a=main.indexOf(start),b=main.indexOf(end,a);assert.ok(a>=0&&b>a);return main.slice(a,b);};
const capsStart=find('        var caps = {','        if (global.race[\'cataclysm\']){');
const breakdownInit="caps[global.race.species]=0; breakdown.c=Object.fromEntries(Object.keys(caps).map(k=>[k,{}]));";
const blocks=[
 [8590,8603],[8622,8661],[8671,8680],[8717,8719],
 [8795,8799],[8805,8824],[8928,8932],[8943,8953],
 [9127,9131],[9142,9146],[9266,9271],[9275,9353],
 [9642,9659],[9769,9771],[10308,10314]
];
// Use exact start/end marker for garrison and market, which vary with
// nearby conditional blocks. Native cap application stops before UI code.
const garrison=find("        if (global.race['parasite'] && !global.tech['isolation']){","        if (global.space['space_barracks']");
const bank=find("        if (global.city['bank'] || (global.race['cataclysm'] && p_on['spaceport'])){","        if (global.eden['eternal_bank']){");
const market=find("        breakdown['t_route'] = {};","        if (global.city['wharf']){");
const crateApply=find("        let create_value = crateValue();","            global.resource[res].max = caps[res];")+"});";
const housing=take(8805,8824);
assert.ok(housing.trim().endsWith('}'));
const referenceSource=[capsStart,breakdownInit,...blocks.slice(0,4).map(x=>take(...x)),garrison,
    ...blocks.slice(4,12).map(x=>take(...x)),bank,...blocks.slice(12,14).map(x=>take(...x)),market, take(10308,10314),crateApply,
    "return {caps,labor:lCaps,professorImpact:global.civic.professor.impact,routes:global.city.market.mtrade};"].join('\n');
const identity=x=>x;
const shedStart=actionsSrc.indexOf("        shed: {"),shedEnd=actionsSrc.indexOf("\n        },",shedStart);
const shedBody=actionsSrc.slice(shedStart,shedEnd);
const resStart=shedBody.indexOf('            res(){'),valStart=shedBody.indexOf('            val(res){');
const valEnd=shedBody.indexOf('\n            },',valStart);
assert.ok(resStart>=0&&valStart>resStart&&valEnd>valStart);
const shedFactory=new Function('global','return ({'+shedBody.slice(resStart,valEnd+14)+'});');
function reference(g,c){
    const global=structuredClone(g);
    const actions={city:{basic_housing:{citizens:()=>1},cottage:{citizens:()=>2},apartment:{citizens:()=>5},lodge:{citizens:()=>1},
        garrison:{soldiers:()=>2},shed:shedFactory(global),university:{knowVal:()=>500*(global.tech.science>=4?1+global.city.library.count*.02:1)}}};
    const deps={global,actions,breakdown:{},p_on:c.powered,loc:identity,housingLabel:identity,wardenLabel:()=> 'wardenclyffe',structName:identity,
        jobScale:identity,workerScale:identity,highPopAdjust:identity,spatialReasoning:Math.round,BHStorageMulti:Math.round,govActive:()=>0,fathomCheck:()=>0,
        storageMultipler:()=>((global.tech.storage??1)-1)*1.25+1,bank_vault:()=>global.tech.banking>=3?4000:1800,
        crateValue:()=>global.tech.container>=2?500:350,containerValue:()=>800};
    return new Function(...Object.keys(deps),referenceSource)(...Object.values(deps));
}
let seed=9182;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
function fixture(){
    const resource=Object.fromEntries([...Object.keys(BASE_CAPS),'sporgar'].map(id=>[id,{amount:0,max:0,crates:0,containers:0,display:true}]));
    const civic=Object.fromEntries(Object.entries(BASE_LABOR).map(([id,max])=>[id,{workers:0,max,display:true,impact:.5}]));
    const city=Object.fromEntries(['storage_yard','warehouse','rock_quarry','lumber_yard','sawmill','mine','coal_mine','bank','amphitheatre','cement_plant','garrison','basic_housing','cottage','apartment','lodge','shed','compost','oil_well','university','library','wardenclyffe','foundry','trade'].map(id=>[id,{count:1+rnd(40)}]));
    city.garrison.on=rnd(city.garrison.count+1);city.market={mtrade:0};city.ptrait=[];
    const tech={storage:1+rnd(2),container:1+rnd(2),steel_container:1,science:1+rnd(5),banking:1+rnd(4),military:3,trade:1};
    civic.scientist.workers=rnd(city.wardenclyffe.count+1);civic.garrison.workers=rnd(city.garrison.on*2+3);
    resource.sporgar.amount=rnd(150);resource.Authority.display=false;
    const c={ordinaryFungalMechanics:true,powerAllocationCertified:true,frozenInputs:true,powered:{apartment:rnd(city.apartment.count+1),wardenclyffe:rnd(city.wardenclyffe.count+1)}};
    const g={race:{species:'sporgar',parasite:1,universe:'standard'},city,civic,resource,tech,stats:{achieve:{}},space:{},interstellar:{},eden:{},portal:{},galaxy:{},tauceti:{}};
    resource.Stone.crates=rnd(10);resource.Copper.containers=rnd(10);
    for(const id of ['Plywood','Brick','Wrought_Iron','Sheet_Metal','Mythril','Aerogel','Nanoweave','Scarletite','Quantium'])city.foundry[id]=0;
    city.foundry.crafting=0;
    return {g,c};
}
for(let i=0;i<2000;i++){
    const {g,c}=fixture();
    const before=JSON.stringify(g),p=calculateOrdinaryCapacity(g,c);
    assert.ok(p.ok,p.reason);
    const expected=reference(g,c);
    assert.deepEqual({caps:p.caps,labor:p.labor,professorImpact:p.professorImpact,routes:p.routes},expected);
    assert.equal(JSON.stringify(g),before);
    for(const [id,max] of Object.entries(p.caps)){g.resource[id].max=max;g.resource[id].amount=Math.min(g.resource[id].amount,max);}
    for(const [id,max] of Object.entries(p.labor))g.civic[id].max=max;
    g.civic.professor.impact=p.professorImpact;g.city.market.mtrade=p.routes;
    assert.equal(certifyCapacityFixedPoint(g,c).fixedPoint,true);
    g.resource.Lumber.max++;assert.equal(certifyCapacityFixedPoint(g,c).reason,'capacity-change:Lumber');
}
const {g,c}=fixture();g.resource.Stone.crates=100000;
assert.equal(calculateOrdinaryCapacity(g,c).reason,'storage-reallocation');
console.log('Terrestrial storage and labor: 2000 native-capacity comparisons and fixed-point/reallocation guards passed');
