import test from 'node:test';
import assert from 'node:assert/strict';
import {packPreview,unpackPreview} from '../src/preview-buffer.js';
import {planPreview,greedyFaces} from '../src/mesh-plan.js';
import {prepareDirectIndexed,nativeFaceLayout} from '../src/native-geometry.js';
const layout=[['stone',null,Array.from({length:6},(_,f)=>[0,f,1,1,1])]];
const block=(x,name,s=1)=>({x,y:0,z:0,sx:s,sy:s,sz:s,name,sourceMask:63});
let response;
globalThis.self={postMessage:(data,transfer=[])=>{response=structuredClone(data,{transfer});}};
await import('../src/mesh-worker.js');
async function run(items,eligible=['stone'],mode='indexed'){
 const packed=packPreview(items);
 await self.onmessage({data:{type:'plan',packed,cull:true,greedy:true,verifiedModels:true,eligible,nativeLayout:layout,nativeMode:mode,wide:'large',nativeEligibility:{paletteTypes:packed.palette.length,greedyTypes:eligible.length,nativeTypes:1}}});
 assert.equal(response.type,'manifest');const keys=response.chunks.map(c=>c.key);
 await self.onmessage({data:{type:'chunks',keys}});assert.equal(response.type,'chunks');return response;
}
test('mixed exact chunk generates supported faces and retains every non-greedy block',async()=>{
 const items=[block(0,'stone'),block(1,'stairs'),block(2,'stone'),block(3,'glass')];
 const r=await run(items),c=r.chunks[0];
 assert.equal(r.cacheStats.nativeMixedChunks,1);assert.equal(r.cacheStats.nativeGeometryChunks,1);assert.equal(r.cacheStats.directIndexedChunks,1);assert.equal(r.cacheStats.legacyFaceBuffersSkipped,1);assert.equal(c.nativeResidual,true);assert.equal(c.faces,null);
 const expected=planPreview(items,true,false,null,'large',false,new Set())[0].items;
 assert.deepEqual(unpackPreview(c.packed),expected);
 assert.deepEqual(unpackPreview(c.packed).filter(b=>b.name!=='stone'),expected.filter(b=>b.name!=='stone'));
 assert.deepEqual(c.nativeMeshes,prepareDirectIndexed(greedyFaces(expected,new Set(['stone']),true),[0,0,0],nativeFaceLayout(layout)));
});
test('unsupported greedy material retains the entire original chunk; other chunks stay optimized',async()=>{
 const r=await run([block(0,'stone'),block(1,'dirt'),block(100,'stone')],['stone','dirt']);
 assert.equal(r.cacheStats.nativeGeometryChunks,1);assert.equal(r.cacheStats.nativeRejections['unsupported-greedy-material'],1);
 const legacy=r.chunks.find(c=>!c.nativeMeshes);assert.ok(legacy.faces.groups.some(g=>g.name==='stone'));assert.ok(legacy.faces.groups.some(g=>g.name==='dirt'));assert.equal(legacy.packed.names.length,2);
 const native=r.chunks.find(c=>c.nativeMeshes);assert.equal(native.nativeResidual,false);assert.equal(native.faces,null);
});
test('coarse and entirely non-greedy chunks remain on the original renderer',async()=>{
 const r=await run([block(0,'stone'),block(100,'stairs'),block(200,'stone',2)],['stone'],'compact');
 assert.equal(r.cacheStats.directCompactChunks,1);assert.equal(r.cacheStats.nativeRejections.coarse,1);assert.equal(r.cacheStats.nativeRejections['no-greedy-material'],1);assert.equal(r.cacheStats.nativeGeometryFallbacks,0);
 assert.equal(r.chunks.filter(c=>!c.nativeMeshes).length,2);assert.equal(r.chunks.reduce((n,c)=>n+c.packed.names.length,0),3);
});
test('import policy keeps mixed residual schematics on legacy path without affecting fully eligible palettes',async()=>{const {nativeImportPolicy}=await import('../src/native-geometry.js');assert.equal(nativeImportPolicy(['stone','dirt'],new Map([['stone',1],['dirt',1]])),'native-eligible');assert.equal(nativeImportPolicy(['stone','stairs'],new Map([['stone',1]])),'mixed-legacy');});
