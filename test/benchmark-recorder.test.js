import test from 'node:test';
import assert from 'node:assert/strict';
import {BenchmarkRecorder,BENCHMARK_KEY,cacheCondition,distribution,frameSummary} from '../src/benchmark-recorder.js';
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}};
test('cache detection uses hits rather than stored status, and distinguishes modes',()=>{
 assert.equal(cacheCondition({overviewDiskStatus:'stored',mixedModelCacheStatus:'stored'}),'cold/miss');
 assert.equal(cacheCondition({overviewDiskStatus:'hit',meshCacheStatus:'stored'}),'partial-hit');
 assert.equal(cacheCondition({mixedModelCacheStatus:'hit'}),'mixed-model-hit');
 assert.equal(cacheCondition({renderReadyStatus:'hit',renderReadyMode:'indexed'}),'indexed-ready-hit');
 assert.equal(cacheCondition({renderReadyStatus:'hit',renderReadyMode:'compact'}),'compact-ready-hit');
 assert.equal(cacheCondition({}),'unknown');
});
test('deferred cache changes update same record, no duplicate, and persist across reload',()=>{
 const storage=memory(),tables=[],r=new BenchmarkRecorder({storage,table:t=>tables.push(t)});
 r.begin('Castle',123);const stages={firstGeometryCommitMs:1500,overviewDiskStatus:'stored',mixedModelCacheStatus:'write-pending'};r.commit(stages);r.update({drawCalls:20});stages.mixedModelCacheStatus='stored';r.update({drawCalls:21});r.sample(16);r.event('selection');r.update({drawCalls:21});
 assert.equal(r.rows.length,1);assert.equal(tables.length,2);assert.equal(r.rows[0].stages.mixedModelCacheStatus,'stored');assert.equal(r.rows[0].diagnostics.drawCalls,21);assert.equal(r.rows[0].frames.samples,1);
 const restored=new BenchmarkRecorder({storage});assert.equal(restored.rows[0].fileBytes,123);assert.equal(restored.rows[0].events.selection,1);assert.equal(restored.rows.length,1);
});
test('bounded history, abandoned imports and stale commits',()=>{
 const storage=memory(),r=new BenchmarkRecorder({storage,limit:2});const old=r.begin('old');r.begin('new');assert.equal(r.commit({}, {}, old),false);r.abandon();assert.equal(r.commit({}),false);
 for(let i=0;i<3;i++){r.begin('same');r.commit({firstGeometryCommitMs:i});r.update({});}assert.equal(r.rows.length,2);assert.deepEqual(r.rows.map(r=>r.stages.firstGeometryCommitMs),[1,2]);r.clear();assert.deepEqual(JSON.parse(storage.getItem(BENCHMARK_KEY)),[]);
});
test('frame distribution and missing data stay explicit',()=>{
 assert.equal(frameSummary([]).fps,null);assert.equal(frameSummary([10,10,20]).onePercentLowFPS,50);assert.equal(distribution([10,20]).median,15);assert.equal(distribution([null,undefined,NaN]).samples,0);
});
test('storage failure remains nonfatal and samples survive in memory',()=>{
 const r=new BenchmarkRecorder({storage:{getItem(){throw Error()},setItem(){throw Error()}}});r.begin('x');r.commit({firstGeometryCommitMs:12});r.update({});assert.equal(r.data().storageStatus,'memory-only');assert.equal(r.rows.length,1);
});
test('history IDs remain unique across refresh and repair legacy duplicates',()=>{
 const storage=memory();storage.setItem(BENCHMARK_KEY,JSON.stringify([{id:1,file:'a',stages:{}},{id:1,file:'b',stages:{}},{id:3,file:'c',stages:{}}]));
 const r=new BenchmarkRecorder({storage});assert.deepEqual(r.rows.map(x=>x.id),[1,4,3]);assert.equal(r.begin('d'),5);r.commit({});r.update({});const next=new BenchmarkRecorder({storage});assert.equal(next.begin('e'),6);assert.equal(next.version,'phase26');
});
