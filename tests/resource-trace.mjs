import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const solver=data(readFileSync(new URL('../engine/pe-resource-solver.js',import.meta.url),'utf8'));
const source=readFileSync(new URL('../engine/pe-resource-trace.js',import.meta.url),'utf8').replace('./pe-resource-solver.js',solver);
const {createResourceTrace,recordResourceOperation,verifyTrackedOperation}=await import(data(source));
const trace=createResourceTrace();
const g={resource:{Genes:{amount:2,max:-2},Wood:{amount:5,max:100}}};
trace.start(1);trace.begin(g);recordResourceOperation('Wood',2,false);g.resource.Wood.amount+=2;trace.end(g);
assert.equal(trace.snapshot().matched,1);
g.resource.Inactive={amount:0};
trace.start(1);trace.begin(g);recordResourceOperation('Wood',2,false);g.resource.Wood.amount+=2;trace.end(g);
assert.equal(trace.snapshot().partial,1);assert.equal(trace.snapshot().unsupported,1);assert.equal(trace.snapshot().matched,0);
assert.equal(trace.snapshot().examples[0].resources[0].capacity,'undefined');
trace.start(1);trace.begin(g);recordResourceOperation('Inactive',1,false);g.resource.Inactive.amount++;trace.end(g);
assert.equal(trace.snapshot().reasons['invalid-active-resource'],1);
trace.start(1);trace.begin(g);recordResourceOperation('Wood',2,false);g.resource.Wood.amount+=3;trace.end(g);
assert.equal(trace.snapshot().mismatched,1);
console.log('Native negative capacity and partial/active diagnostic rejection tests passed');

const stable={resource:{Wood:{amount:0,max:10000}}};
trace.start(240);
for(let i=1;i<=240;i++){trace.begin(stable,i,4,20);recordResourceOperation('Wood',2,false);stable.resource.Wood.amount+=2;trace.end(stable);}
let p=trace.snapshot().predictions;
for(const n of [4,20,60,240]){assert.equal(p[n].matched,240/n);assert.equal(p[n].mismatched,0);}
trace.start(4);
for(let i=1;i<=4;i++){trace.begin(stable,i,4,20);const d=i===1?2:3;recordResourceOperation('Wood',d,false);stable.resource.Wood.amount+=d;trace.end(stable);}
p=trace.snapshot().predictions;assert.equal(p[4].mismatched,1);assert.equal(p[4].examples[0].rateChangeAt,2);
assert.equal(trace.snapshot().matched,4);
trace.start(4);
for(let i=1;i<=4;i++){if(i===3)stable.resource.Wood.amount+=10;trace.begin(stable,i,4,20);recordResourceOperation('Wood',2,false);stable.resource.Wood.amount+=2;trace.end(stable);}
p=trace.snapshot().predictions;assert.equal(p[4].mismatched,1);assert.equal(p[4].examples[0].interTickChangeAt,3);
trace.start(4);
for(let i=1;i<=4;i++){trace.begin(stable,i,4,20);if(i===3)stable.resource.Wood.max+=100;recordResourceOperation('Wood',2,false);stable.resource.Wood.amount+=2;trace.end(stable);}
assert.equal(trace.snapshot().predictions[4].unsupported,1);
trace.start(3);for(let i=0;i<3;i++){trace.begin(stable);trace.end(stable);}assert.equal(trace.snapshot().predictions[4].matched,0);
console.log('Multi-tick prediction windows, rate changes, inter-tick changes and capacity boundaries passed');

const segment={resource:{Wood:{amount:50,max:100}}};
trace.start(1);trace.begin(segment);
recordResourceOperation('Wood',-10,false);segment.resource.Wood.amount-=10;
trace.markProduction(segment,()=>({Wood:140}));
recordResourceOperation('Wood',5,false);segment.resource.Wood.amount+=5;
trace.markProductionEnd(segment);trace.end(segment);
assert.equal(trace.snapshot().production.matched,1);
assert.equal(trace.snapshot().production.operations,1);
trace.start(1);trace.begin(segment);trace.markProduction(segment,()=>({Wood:140}));
recordResourceOperation('Wood',5,false);segment.resource.Wood.amount+=6;trace.markProductionEnd(segment);trace.end(segment);
assert.equal(trace.snapshot().production.mismatched,1);
trace.start(1);trace.begin(segment);trace.markProduction(segment,()=>({}));trace.markProductionEnd(segment);trace.end(segment);
assert.equal(trace.snapshot().production.unsupported,1);

assert.equal(trace.snapshot().production.reasons['no-comparable-segment-resources'],1);
segment.resource.Inactive={amount:0,max:0};
trace.start(1);trace.begin(segment);trace.markProduction(segment,()=>({Wood:140}));recordResourceOperation('Wood',5,false);segment.resource.Wood.amount+=5;trace.markProductionEnd(segment);trace.end(segment);
assert.equal(trace.snapshot().production.partial,1);assert.equal(trace.snapshot().production.missingBuffers.Inactive,1);
trace.start(1);trace.begin(segment);trace.markProduction(segment,()=>({Wood:140}));recordResourceOperation('Inactive',1,false);trace.markProductionEnd(segment);trace.end(segment);
assert.equal(trace.snapshot().production.reasons['invalid-active-segment-buffer'],1);
trace.start(4);for(let i=1;i<=4;i++){trace.begin(stable,i,4,20);const d=i===1?2:3;recordResourceOperation('Wood',d,false);stable.resource.Wood.amount+=d;trace.end(stable);}
p=trace.snapshot().predictions[4];assert.equal(p.operationChanges.Wood,1);assert.deepEqual(p.examples[0].operationChanges,['Wood']);assert.deepEqual(p.changeExamples[0].operations[0],{id:'Wood',initial:[2],observed:[3]});assert.equal(p.efficiency.evaluated,1);assert.equal(p.efficiency.independentDisagreements,0);

segment.resource.RNA={amount:12,max:20};delete segment.resource.Inactive;
trace.start(1);trace.begin(segment);trace.markProduction(segment,()=>({Wood:140}));recordResourceOperation('Wood',5,false);segment.resource.Wood.amount+=5;trace.markProductionEnd(segment);trace.end(segment);
assert.equal(trace.snapshot().production.matched,1);
const ex={settings:{expose:true},resource:{Wood:{amount:10,max:100,delta:0}}};
const buffers={Wood:{temp_max:110}};
trace.startExperimental(1);trace.begin(ex);trace.markProduction(ex,()=>({Wood:110}));
recordResourceOperation('Wood',-2,false);
assert.equal(verifyTrackedOperation(ex,buffers,'Wood',-2,false,()=>{ex.resource.Wood.amount-=2;ex.resource.Wood.delta-=2;buffers.Wood.temp_max-=2;return true;}),true);
trace.markProductionEnd(ex);trace.end(ex);assert.equal(trace.snapshot().experimental.checked,1);assert.equal(trace.snapshot().experimental.applied,1);assert.equal(trace.snapshot().experimental.mismatched,0);
trace.startExperimental(1);trace.begin(ex);trace.markProduction(ex,()=>({Wood:108}));
verifyTrackedOperation(ex,buffers,'Wood',1,false,()=>{ex.resource.Wood.amount+=2;return true;});
assert.equal(trace.snapshot().experimental.mismatched,1);assert.equal(trace.snapshot().experimental.enabled,false);trace.stop();
trace.start(4);for(let i=1;i<=4;i++){trace.begin(stable,i,4,20);const d=i===1?2:i===2?3:i===3?1:2;recordResourceOperation('Wood',d,false);stable.resource.Wood.amount+=d;trace.end(stable);}
p=trace.snapshot().predictions[4];assert.equal(p.matched,1);assert.equal(p.changeExamples.length,1);

const live={settings:{expose:true},resource:{Wood:{amount:10,max:100,delta:0}}};
const liveBuffers={Wood:{temp_max:110}};
trace.startExperimental(2,true);
let nativeCalls=0;
for(let i=1;i<=2;i++){
    trace.begin(live,i,4,20);trace.startTiming();trace.markProduction(live,()=>({Wood:liveBuffers.Wood.temp_max}));
    recordResourceOperation('Wood',-2,false);
    assert.equal(verifyTrackedOperation(live,liveBuffers,'Wood',-2,false,()=>{nativeCalls++;live.resource.Wood.amount-=2;live.resource.Wood.delta-=2;liveBuffers.Wood.temp_max-=2;return true;}),true);
    trace.markProductionEnd(live);trace.end(live);
}
assert.equal(nativeCalls,1);assert.equal(live.resource.Wood.amount,6);assert.equal(live.resource.Wood.delta,-4);assert.equal(liveBuffers.Wood.temp_max,106);
assert.equal(trace.snapshot().experimental.replaced,1);assert.equal(trace.snapshot().experimental.checked,1);
assert.equal(trace.snapshot().timing.replacement.ticks,1);
trace.start(8);
for(let i=1;i<=8;i++){trace.begin(stable,i,4,20);const d=i<=4?2:3;recordResourceOperation('Wood',d,false);stable.resource.Wood.amount+=d;trace.end(stable);}
assert.equal(trace.snapshot().events.matched,2);assert.equal(trace.snapshot().events.unexpectedRateChanges,0);
trace.start(4);for(let i=1;i<=4;i++){trace.begin(stable,i,4,20);const d=i===2?3:2;recordResourceOperation('Wood',d,false);stable.resource.Wood.amount+=d;trace.end(stable);}
assert.equal(trace.snapshot().events.mismatched,1);assert.ok(trace.snapshot().events.unexpectedRateChanges>0);
