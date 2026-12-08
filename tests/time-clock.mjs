import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// Load the pure math from the same production module without engine globals.
const source=readFileSync(new URL('../engine/pe-clock.js',import.meta.url),'utf8').replace(/^import .*;$/gm,'');
const {CAP,TARGET,MAX_SPEED,targetSpeed,newReserve,credit,tickCost,consume}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
assert.equal(MAX_SPEED,15);assert.equal(TARGET,900000);assert.equal(CAP,28800000);
for(const [minutes,speed] of [[0,1],[5,1+5/15],[30,3],[120,9],[210,15],[480,15],[1000,15]]){
    const r=newReserve(null,0,5000);credit(r,minutes*60000);assert.equal(r.bank,Math.min(CAP,minutes*60000));assert.ok(Math.abs(r.speed-speed)<1e-9);
}
const r=newReserve(null,11520,5000);assert.equal(r.bank,CAP);assert.equal(r.speed,15);
assert.equal(credit(r,-50000),0);
const r2=newReserve(null,0,5000);credit(r2,1800000);let wall=0,sim=0;
while(r2.bank>0){const c=tickCost(r2,250);wall+=c.wall;sim+=250;consume(r2,c.extra);}
assert.ok(Math.abs(wall-TARGET)<250);assert.ok(Math.abs(sim-wall-1800000)<.001);
credit(r2,600000);r2.suspended=true;assert.deepEqual(tickCost(r2,250),{wall:250,extra:0});
const restored=newReserve(JSON.parse(JSON.stringify(r2)),100,5000);assert.deepEqual(restored,r2);
restored.suspended=false;const before=restored.bank;consume(restored,tickCost(restored,250).extra);assert.ok(restored.bank<before);
console.log('Reserve formula, cap, migration, conservation and suspension passed');
