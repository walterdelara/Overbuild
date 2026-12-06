import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cachedLayerPreview} from '../src/layer-preview.js';
const cache=(...keys)=>new Map(keys.map(k=>[k,{complete:true}]));
test('interactive preview reuses full cached bands and excludes higher bands',()=>{
 assert.deepEqual([...cachedLayerPreview(cache('band:-1:-1:open','band:0:31:open','band:1:63:open'),12)],['band:-1:-1:open','band:0:31:open']);
});
test('exact cached cut wins over wider band and no duplicate band is drawn',()=>{
 assert.deepEqual([...cachedLayerPreview(cache('band:0:31:open','band:0:12:cut','band:0:20:cut'),12)],['band:0:12:cut']);
});
test('incomplete entries and single-layer meshes are excluded',()=>{
 const c=cache('single:4','band:0:4:cut');c.set('band:0:31:open',{complete:false});
 assert.deepEqual([...cachedLayerPreview(c,16)],['band:0:4:cut']);
});

import {commitLayerEntries} from '../src/layer-preview.js';
test('atomic replacement retains old view until every requested entry is complete',()=>{
 const old={complete:true,active:true}, shared={complete:true,active:true}, next={complete:false,active:false};
 const c=new Map([['old',old],['shared',shared],['next',next]]),wanted=new Map([['shared',{}],['next',{}]]);
 const set=(e,v)=>e.active=v;
 assert.equal(commitLayerEntries(c,wanted,set),false);assert.deepEqual([old.active,shared.active,next.active],[true,true,false]);
 next.complete=true;assert.equal(commitLayerEntries(c,wanted,set),true);assert.deepEqual([old.active,shared.active,next.active],[false,true,true]);
});
test('empty layer commits cleanly and missing entries never hide current view',()=>{
 const old={complete:true,active:true},c=new Map([['old',old]]),set=(e,v)=>e.active=v;
 assert.equal(commitLayerEntries(c,new Map([['missing',{}]]),set),false);assert.equal(old.active,true);
 assert.equal(commitLayerEntries(c,new Map(),set),true);assert.equal(old.active,false);
});
