import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RowRunCache} from '../src/predictive-layers.js';
import {indexLarge,exactSurface} from '../src/large.js';
import {ViewManifests,chunkPolicySignature} from '../src/view-manifests.js';
import {RetainedChunks} from '../src/retained-chunks.js';
import {packPreview} from '../src/preview-buffer.js';
const block=(x,y=0,z=0)=>({x,y,z,name:'minecraft:stone',sx:1,sy:1,sz:1,sourceMask:63,previewMask:63});
const makeEntry=(x)=>({packed:packPreview([block(x)]),signature:'same',meshes:[{userData:{calibratedIndexed:true,greedyBufferBytes:100}}]});
const result={step:1,occupied:2,surfaceOnly:true,packed:packPreview([block(0),block(64)])};
test('surface row cache retains useful prefix across sequential scans larger than capacity',()=>{
 const lru=new RowRunCache(3,3),stable=new RowRunCache(3,3,true);for(let pass=0;pass<2;pass++)for(let i=0;i<12;i++)for(const c of [lru,stable])if(!c.get(i))c.set(i,['stone',i,1]);assert.equal(lru.hits,0);assert.equal(stable.hits,3);assert.equal(stable.runs,3);assert.equal(stable.map.size,3);
});
test('scan-resistant surface cache preserves exact geometry and filter invalidation',()=>{
 const fixture=()=>indexLarge({size:[8,8,8],palette:[{Name:'minecraft:stone'}],blocks:Array.from({length:512},(_,i)=>({pos:[i%8,Math.floor(i/64),Math.floor(i/8)%8],state:0}))});const a=fixture(),b=fixture();a.regions[0].surfaceRowCache=new RowRunCache(100,8,true);const options={surfaceBudget:1000,modelOcclusion:true};for(const [mode,layer,filter] of [['all',0,'off'],['below',6,'off'],['below',5,'off'],['below',5,'hide'],['all',0,'off']]){const o={...options,mode,layer,filter,material:'stone'};assert.deepEqual(exactSurface(a,o),exactSurface(b,o));}assert(a.regions[0].surfaceRowCache.retainPrefix);
});
test('previous exact view resolves only when every original chunk is available',()=>{
 const views=new ViewManifests(),dropped=[],retained=new RetainedChunks(e=>dropped.push(e),10000,8),a=makeEntry(0),b=makeEntry(64);views.capture('all',new Map([['a',a],['b',b]]),result,2,2);const active=new Map([['a',a]]);assert.equal(views.resolve('all',result,active,retained),null);retained.keep('b',b);const restored=views.resolve('all',result,active,retained);assert.equal(restored.chunks.get('a'),a);assert.equal(restored.chunks.get('b'),b);assert.equal(retained.map.size,1);views.claim('all',restored,retained);assert.equal(retained.map.size,0);assert.equal(views.hits,1);assert.equal(dropped.length,0);assert.equal(retained.hits,1);
});
test('view manifests reject wrong geometry metadata and evicted entries without modifying cache',()=>{
 const views=new ViewManifests(1),retained=new RetainedChunks(()=>{},10000,1),a=makeEntry(0),b=makeEntry(64);views.capture('a',new Map([['a',a]]),result,1,1);retained.keep('a',a);assert.equal(views.resolve('a',{...result,occupied:3},new Map(),retained),null);assert.equal(retained.map.size,1);retained.keep('b',b);assert.equal(views.resolve('a',result,new Map(),retained),null);views.capture('b',new Map([['b',b]]),result,1,1);assert.equal(views.map.size,1);assert.equal(views.map.has('a'),false);views.clear();assert.equal(views.map.size,0);
});
test('chunk signature ignores unrelated palette changes but includes alias orientation and actual material',()=>{
 const mats=new Map([['a',[1,2]],['b',[3,4]],['c',[5,6]]]),aliases=new Map([['a',['a','b']]]);const first=chunkPolicySignature('policy',['a'],mats,aliases);mats.set('c',[9,9]);assert.equal(chunkPolicySignature('policy',['a'],mats,aliases),first);mats.set('b',[7,8]);assert.notEqual(chunkPolicySignature('policy',['a'],mats,aliases),first);mats.set('b',[3,4]);assert.notEqual(chunkPolicySignature('policy',['a'],mats,new Map([['a',['a','a']]])),first);assert.notEqual(chunkPolicySignature('other',['a'],mats,aliases),first);
});
test('Overbuild markup preserves action targets and removes performance panel and filename overlay',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8'),ui=readFileSync(new URL('../src/ui.js',import.meta.url),'utf8'),main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8'),css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');const top=html.match(/<nav class="top-actions".*?<\/nav>/s)[0],rail=html.match(/<nav class="viewer-rail".*?<\/nav>/s)[0],library=html.match(/<dialog id="library".*?<\/dialog>/s)[0];assert(html.includes('<title>Overbuild — Schematic Studio</title>'));for(const id of ['file','libraryOpen','fullscreen']){assert(top.includes(`data-click="${id}"`));assert(!rail.includes(`data-click="${id}"`));assert.equal((html.match(new RegExp(`id="${id}"`,'g'))||[]).length,1);}assert(library.includes('id="demo"'));assert.equal((html.match(/id="demo"/g)||[]).length,1);assert(!html.includes('id="previewName"'));assert(!html.includes('data-section="performance"'));assert(!main.includes("$('perfStats')"));assert(ui.includes('syncThemeIcon()'));assert(css.includes('select::picker(select)'));assert(css.includes('select:focus-visible'));assert(main.includes('window.blockviewDiagnostics'));
});

test('immutable vertical summaries bypass redundant overview scan while preserving filtered counts and exact surfaces',async()=>{
 const {overview}=await import('../src/large.js');const fixture=()=>indexLarge({size:[8,10,8],palette:[{Name:'minecraft:stone'},{Name:'minecraft:glass'}],blocks:Array.from({length:640},(_,i)=>({pos:[i%8,Math.floor(i/64),Math.floor(i/8)%8],state:i%17===0?1:0}))});const a=fixture();const opts={mode:'all',budget:20,surfaceBudget:1000,modelOcclusion:true};assert.deepEqual(overview(a,opts),overview(fixture(),opts));assert(a.layerCounts);for(const o of [{mode:'below',layer:7},{mode:'single',layer:3},{mode:'below',layer:6,filter:'hide',material:'glass'},{mode:'all',filter:'isolate',material:'stone'}])assert.deepEqual(overview(a,{...opts,...o}),overview(fixture(),{...opts,...o}));
});
