import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nativePixelRatio,drawingBufferLimits,syncNativeResolution,watchPixelDensity} from '../src/native-resolution.js';
const limits={width:16384,height:16384};
test('native pixel density is used at 1x, fractional DPR, 2x and higher, independent of workload',()=>{
 for(const dpr of [1,1.25,1.5,2,3])assert.equal(nativePixelRatio(dpr,1920,1080,limits),dpr);
 assert.equal(nativePixelRatio(undefined,1920,1080,limits),1);
});
test('only physical drawing buffer dimensions reduce the requested native ratio',()=>{
 assert.equal(nativePixelRatio(3,4000,2000,{width:8000,height:8000}),2);
 assert.equal(nativePixelRatio(3,1000,4000,{width:8000,height:6000}),1.5);
 const gl={MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:k=>k===1?[16384,4096]:8192};
 assert.deepEqual(drawingBufferLimits(gl),{width:8192,height:4096});
});
test('synchronization corrects stale scale and avoids repeated framebuffer reallocations',()=>{
 let ratio=1.5,calls=0;const renderer={getPixelRatio:()=>ratio,setPixelRatio:r=>{ratio=r;calls++;}};
 const viewport={clientWidth:1920,clientHeight:1080};
 for(let i=0;i<120;i++)assert.equal(syncNativeResolution(renderer,viewport,2,limits),2);
 assert.equal(calls,1);
 assert.equal(syncNativeResolution(renderer,viewport,1.25,limits),1.25);assert.equal(calls,2);
});
test('pixel density watcher re-arms when display density changes and unregisters on cleanup',()=>{
 const queries=[];let events=0;const win={devicePixelRatio:2,matchMedia:query=>{const q={query,listener:null,addEventListener(_,fn){this.listener=fn;},removeEventListener(_,fn){if(this.listener===fn)this.listener=null;}};queries.push(q);return q;}};
 const stop=watchPixelDensity(win,()=>events++);assert.equal(queries[0].query,'(resolution: 2dppx)');
 win.devicePixelRatio=1.5;queries[0].listener();assert.equal(queries[0].listener,null);assert.equal(queries[1].query,'(resolution: 1.5dppx)');assert.equal(events,2);stop();assert.equal(queries[1].listener,null);
});
test('main viewer exposes no manual performance selectors and preserves performance diagnostics',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 for(const id of ['quality','autoPerformance','fastPreview','detailBudget','detailSpan','cullFaces']){assert.ok(!html.includes(`id="${id}"`));assert.ok(!main.includes(`$('${id}')`));}
 assert.ok(!html.includes('id="perfStats"'));assert.ok(main.includes('const auto=()=>true'));assert.ok(main.includes("resolutionPolicy:'native'"));assert.ok(!main.includes('renderer.setPixelRatio('));
 assert.ok(main.includes('function renderScene(){syncResolution();'));
});
