import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RetainedChunks} from '../src/retained-chunks.js';
import {packPreview,previewBytes} from '../src/preview-buffer.js';
import {largeViewKey} from '../src/large-view-state.js';
const packed=x=>packPreview([{x,y:0,z:0,name:'minecraft:stone',sx:1,sy:1,sz:1,sourceMask:63,previewMask:63}]);
const entry=(x,bytes=100)=>({packed:packed(x),signature:'exact',meshes:[{userData:{calibratedIndexed:true,greedyBufferBytes:bytes}}]});
const result={id:1,step:1,occupied:2,packed:packed(0)};
const fullKey=largeViewKey({mode:'all',layer:255,filter:'off'});
test('full height survives ordinary LRU pressure and restores without a worker result',()=>{
 const disposed=[],a=entry(0,1000),b=entry(1,1000),cache=new RetainedChunks(e=>disposed.push(e),200,1,5000),full=new Map([['a',a],['b',b]]);
 assert(cache.reserveFullView(fullKey,full,result,2,2));assert.equal(cache.full.bytes,previewBytes(result.packed)+2*(1000+previewBytes(a.packed)));
 // Bottom commit removes both full-height chunks from the scene.
 cache.keep('a',a);cache.keep('b',b);for(let i=2;i<50;i++)cache.keep('ordinary',entry(i));assert(!disposed.includes(a));assert(!disposed.includes(b));assert.equal(cache.map.size,3);assert(cache.bytes-cache.pinnedInactiveBytes<=200);
 const restore=cache.resolveFullView(fullKey,new Map());assert(restore);assert.equal(restore.result,result);assert.equal(restore.chunks.get('a'),a);assert.equal(restore.chunks.get('b'),b);cache.claimFullView(restore);assert.equal(cache.pinnedInactiveBytes,0);assert.equal(cache.fullHits,1);assert.equal(cache.map.size,1);
 // Repeated bottom/top cycles use the same objects, not copied buffers.
 for(let i=0;i<10;i++){cache.keep('a',a);cache.keep('b',b);const view=cache.resolveFullView(fullKey,new Map());assert(view);cache.claimFullView(view);assert.equal(view.chunks.get('a'),a);}assert.equal(cache.fullHits,11);assert(!disposed.includes(a));assert(!disposed.includes(b));
});
test('active shared chunk remains in the full-height view and only inactive entries are claimed',()=>{
 const a=entry(0),b=entry(1),c=new RetainedChunks(()=>{});c.reserveFullView(fullKey,new Map([['a',a],['b',b]]),result,2,2);c.keep('b',b);const view=c.resolveFullView(fullKey,new Map([['a',a]]));assert.deepEqual(view.claims,[b]);c.claimFullView(view,true);assert.equal(c.fullPreviewHits,1);assert.equal(c.fullHits,0);assert.equal(c.map.size,0);
});
test('pinned borrow is non-destructive during asynchronous meshing and safe on cancellation',()=>{
 const disposed=[],a=entry(0),c=new RetainedChunks(e=>disposed.push(e),200,1,5000);c.reserveFullView(fullKey,new Map([['a',a]]),result,1,1);c.keep('a',a);assert(c.matches('a','exact',a.packed));assert.equal(c.borrowPinned('a','exact',a.packed),a);assert.equal(c.take('a','exact',a.packed),null);assert.equal(c.borrowPinned('a','wrong',a.packed),null);assert.equal(c.borrowPinned('a','exact',packed(2)),null);
 // Ordinary eviction and aborted staging cannot invalidate the pinned borrow.
 c.keep('x',entry(3));c.keep('x',entry(4));assert(c.resolveFullView(fullKey,new Map()));assert(!disposed.includes(a));assert.equal(c.takeEntry(a),a);assert.equal(c.pinnedInactiveBytes,0);c.keep('a',a);assert(c.resolveFullView(fullKey,new Map()));
});
test('reserve refuses excessive, coarse or unsupported geometry without changing ordinary cache',()=>{
 const c=new RetainedChunks(()=>{},200,2,100),a=entry(0);assert.equal(c.reserveFullView(fullKey,new Map([['a',a]]),result,1,1),false);assert.equal(c.full,null);assert.equal(c.pinned.size,0);
 const d=new RetainedChunks(()=>{});assert.equal(d.reserveFullView(fullKey,new Map([['a',a]]),{...result,step:2},1,1),false);a.meshes[0].userData.calibratedIndexed=false;assert.equal(d.reserveFullView(fullKey,new Map([['a',a]]),result,1,1),false);assert.equal(d.full,null);
});
test('incompatible request never restores full geometry and clear releases inactive ownership only',()=>{
 const disposed=[],a=entry(0),b=entry(1),c=new RetainedChunks(e=>disposed.push(e));c.reserveFullView(fullKey,new Map([['a',a],['b',b]]),result,2,2);c.keep('b',b);assert.equal(c.resolveFullView(largeViewKey({mode:'all',layer:255,filter:'hide'}),new Map([['a',a]])),null);assert.equal(c.resolveFullView(fullKey,new Map()),null);c.clear();assert.deepEqual(disposed,[b]);assert.equal(c.full,null);assert.equal(c.pinned.size,0);assert.equal(c.bytes,0);assert.equal(c.pinnedInactiveBytes,0);
});
test('full-height restore is checked before submitting a scan and upward preview preserves final exact meshing',()=>{
 const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8'),html=readFileSync(new URL('../index.html',import.meta.url),'utf8');const render=main.slice(main.indexOf('function renderLarge(){'),main.indexOf('function scheduleDetail(){'));assert(render.indexOf('restoreResidentFullView(options,key)')>=0);assert(render.indexOf('restoreResidentFullView(options,key)')<render.indexOf("postMessage({type:'overview'"));assert(main.includes('useResidentFullPreview(y)'));assert(main.includes('if(!pinned)created.add(entry)'));assert(main.includes('if(retainedChunks.pinned.has(entry))retainedChunks.takeEntry(entry)'));assert(main.includes('reserveCurrentFullView(exact,count)'));assert(!html.includes('class="overbuild-wordmark"'));assert(!html.replace(/<title>.*?<\/title>/,'').includes('Overbuild'));assert(html.includes('<title>Overbuild — Schematic Studio</title>'));
});
