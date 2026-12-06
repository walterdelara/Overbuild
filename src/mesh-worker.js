import {nativeFaceLayout,prepareNativeMeshes,prepareDirectCompact,prepareDirectIndexed,nativeTransfers} from './native-geometry.js';
import {meshCacheKey,readProcessedMesh,writeProcessedMesh,MeshCacheCapture,meshChunkBytes,packMeshRectangles,unpackMeshRectangles} from './processed-mesh-cache.js';
import {planPreview,greedyFaces} from './mesh-plan.js';
import {packPreview,unpackPreview,previewTransfers} from './preview-buffer.js';
import {faceBuffers,faceTransfers} from './face-buffer.js';
import {outsideDetail} from './large.js';
let pending=new Map(),eligible=null,greedy=false,verifiedModels=false,aliases=null;
let cacheKey=null,capture=null,manifest=null,cached=null,cacheStats={},nativeLayout=null,nativeMode=null;
// Only greedy-covered blocks may be removed from the legacy renderer. Mixed
// chunks keep all non-greedy models in the unchanged packed selection stream.
function nativeEligibility(packed){
 if(!packed||!nativeLayout||!['compact','indexed'].includes(nativeMode))return 'no-layout';
 if(!packed.coords.every((v,i)=>i%6<3||v===1))return 'coarse';
 if(!packed.palette.some(name=>eligible?.has(name)))return 'no-greedy-material';
 if(packed.palette.some(name=>eligible?.has(name)&&!nativeLayout.has(name)))return 'unsupported-greedy-material';
 return null;
}
function recordNative(c,meshes){c.nativeMeshes=meshes;c.faces=null;c.nativeResidual=c.packed.palette.some(name=>!eligible?.has(name));cacheStats.nativeGeometryChunks++;if(c.nativeResidual)cacheStats.nativeMixedChunks++;}
function nativeChunks(chunks){if(!nativeLayout)return;for(const c of chunks){if(!c.packed||c.nativeMeshes)continue;const reason=nativeEligibility(c.packed);if(reason){cacheStats.nativeRejections[reason]=(cacheStats.nativeRejections[reason]||0)+1;continue;}const start=performance.now(),meshes=prepareNativeMeshes(c.faces,nativeLayout,nativeMode);cacheStats.nativeGeometryMs+=performance.now()-start;if(meshes!==null)recordNative(c,meshes);else{cacheStats.nativeGeometryFallbacks++;cacheStats.nativeRejections['face-conversion']=(cacheStats.nativeRejections['face-conversion']||0)+1;}}}
function directChunk(rects,origin,packed){if(!rects||nativeEligibility(packed))return null;const start=performance.now(),direct=(nativeMode==='compact'?prepareDirectCompact:prepareDirectIndexed)(rects,origin,nativeLayout),elapsed=performance.now()-start;cacheStats[nativeMode==='compact'?'directCompactMs':'directIndexedMs']+=elapsed;cacheStats.nativeGeometryMs+=elapsed;if(direct!==null)cacheStats[nativeMode==='compact'?'directCompactChunks':'directIndexedChunks']++;return direct;}
function cachedFaces(c){return c.rectangles?faceBuffers(unpackMeshRectangles(c.rectangles),c.rectangles.origin):c.faces;}
function restoreCachedChunk(c){if(!c.rectangles)return c;cacheStats.rectangleCacheChunks++;const {rectangles,...chunk}=c,rects=unpackMeshRectangles(rectangles),direct=directChunk(rects,rectangles.origin,c.packed);if(direct!==null)cacheStats.legacyFaceBuffersSkipped++;const out={...chunk,faces:direct!==null?null:faceBuffers(rects,rectangles.origin)};if(direct!==null)recordNative(out,direct);return out;}
const transfers=c=>[...(c.packed?previewTransfers(c.packed):[]),...faceTransfers(c.faces),...nativeTransfers(c.nativeMeshes)];
self.onmessage=async({data})=>{try{
 if(data.type==='plan'){
  cacheKey=null;capture=null;cached=null;nativeLayout=data.nativeLayout?nativeFaceLayout(data.nativeLayout):null;nativeMode=data.nativeMode;cacheStats={meshCacheStatus:'disabled',meshCacheReadMs:0,meshCacheWriteMs:0,nativeGeometryChunks:0,nativeGeometryFallbacks:0,nativeGeometryMs:0,directCompactChunks:0,directCompactMs:0,directIndexedChunks:0,directIndexedMs:0,rectangleCacheChunks:0,legacyFaceBuffersSkipped:0,nativeMixedChunks:0,nativeRejections:{},nativeEligibility:data.nativeEligibility??null};
  eligible=data.eligible?new Set(data.eligible):null;greedy=data.greedy;verifiedModels=!!data.verifiedModels;aliases=data.aliases?new Map(data.aliases):null;
  if(data.cache){const start=performance.now();try{cacheKey=await meshCacheKey(data);const record=await readProcessedMesh(cacheKey);if(record){cached=new Map(record.chunks.map(c=>[c.key,c]));manifest=record.manifest;cacheStats.meshCacheStatus='hit';cacheStats.meshCacheBytes=record.chunks.reduce((n,c)=>n+meshChunkBytes(c),0);cacheStats.meshCacheReadMs=performance.now()-start;self.postMessage({type:'manifest',chunks:manifest,cacheStats});return;}if(cacheKey&&globalThis.indexedDB){capture=new MeshCacheCapture();cacheStats.meshCacheStatus='miss';}}catch{}cacheStats.meshCacheReadMs=performance.now()-start;}
  let list=unpackPreview(data.packed);if(data.detail){list=list.filter(b=>outsideDetail(b,data.detail.box));for(const b of unpackPreview(data.detail.packed))list.push(b);}
  const chunks=planPreview(list,data.cull,false,null,data.wide==='dense'?'dense':data.wide==='large'?'large':!!data.wide,!!data.modelOcclusion,new Set(data.verifiedOpaque||[]));pending=new Map(chunks.map(c=>[c.key,c.items]));
  // Send a small manifest first. Only prepare the next few GPU buffers when
  // requested, so a complex schematic never queues every vertex at once.
  manifest=chunks.map(({key,items})=>({key,origin:[items[0].x,items[0].y,items[0].z],count:items.length,exact:items.reduce((n,b)=>n+(b.sx===1&&b.sy===1&&b.sz===1?1:0),0)}));self.postMessage({type:'manifest',chunks:manifest,cacheStats});
 }else if(cached){
  if(!Array.isArray(data.keys)||data.keys.length>4||new Set(data.keys).size!==data.keys.length||data.keys.some(k=>!cached.has(k)))throw Error('Invalid cached chunk request');
  if(data.type==='discard-chunks'){for(const k of data.keys)cached.delete(k);return;}
  let chunks;if(data.type==='inspect-chunks'){chunks=data.keys.map(key=>({key,packed:structuredClone(cached.get(key).packed)}));}else if(data.type==='finish-chunks'){if(!Array.isArray(data.missing)||data.missing.some(k=>!data.keys.includes(k)))throw Error('Invalid mesh selection');chunks=data.missing.map(key=>({key,faces:cachedFaces(cached.get(key))}));for(const k of data.keys)cached.delete(k);}else if(data.type==='chunks'){chunks=data.keys.map(key=>restoreCachedChunk(cached.get(key)));for(const k of data.keys)cached.delete(k);}else throw Error('Unknown mesh request');
  if(data.type==='chunks')nativeChunks(chunks);self.postMessage({type:'chunks',chunks,cacheStats},chunks.flatMap(transfers));
 }else if(data.type==='inspect-chunks'||data.type==='finish-chunks'){
  capture?.clear();
  if(!Array.isArray(data.keys)||data.keys.length>4||new Set(data.keys).size!==data.keys.length||data.keys.some(k=>!pending.has(k)))throw Error('Invalid chunk request');
  if(data.type==='inspect-chunks'){
   const chunks=data.keys.map(key=>({key,packed:packPreview(pending.get(key))}));self.postMessage({type:'chunks',chunks},chunks.flatMap(c=>previewTransfers(c.packed)));
  }else{
   if(!Array.isArray(data.missing)||new Set(data.missing).size!==data.missing.length||data.missing.some(k=>!data.keys.includes(k)))throw Error('Invalid mesh selection');
   const chunks=data.missing.map(key=>{const items=pending.get(key);const rects=greedy&&key.startsWith('e:')?greedyFaces(items,eligible,verifiedModels,aliases):null;return {key,faces:faceBuffers(rects,[items[0].x,items[0].y,items[0].z])};});
   for(const key of data.keys)pending.delete(key);self.postMessage({type:'chunks',chunks},chunks.flatMap(c=>faceTransfers(c.faces)));
  }
 }else if(data.type==='discard-chunks'){
  // Matching GPU buffers need no second worker response.
  for(const key of data.keys)pending.delete(key);
 }else if(data.type==='chunks'){
  if(!Array.isArray(data.keys)||data.keys.length>4)throw Error('Invalid chunk request');
  const chunks=data.keys.map(key=>{const items=pending.get(key);if(!items)throw Error('Unknown preview chunk');pending.delete(key);const rects=greedy&&key.startsWith('e:')?greedyFaces(items,eligible,verifiedModels,aliases):null;const origin=[items[0].x,items[0].y,items[0].z],packed=packPreview(items);const direct=directChunk(rects,origin,packed);if(direct!==null)cacheStats.legacyFaceBuffersSkipped++;if(capture&&rects)cacheStats.rectangleCacheChunks++;
   const out={key,faces:direct!==null?null:faceBuffers(rects,origin),packed,...(capture&&rects?{rectangles:packMeshRectangles(rects,origin)}:{})};if(direct!==null)recordNative(out,direct);return out;});
  if(capture){capture.add(chunks.map(({nativeMeshes,nativeResidual,...c})=>c.rectangles?{...c,faces:null}:c));if(!capture.enabled){cacheStats.meshCacheStatus='budget-exceeded';capture=null;}else if(!pending.size){const start=performance.now(),record=capture.record(cacheKey,manifest);cacheStats.meshCacheStatus=record&&await writeProcessedMesh(record)?'stored':'not-stored';cacheStats.meshCacheBytes=cacheStats.meshCacheStatus==='stored'?capture.bytes:0;cacheStats.meshCacheWriteMs=performance.now()-start;capture.clear();capture=null;}}
  for(const c of chunks){delete c.rectangles;if(c.nativeMeshes)c.faces=null;}nativeChunks(chunks);self.postMessage({type:'chunks',chunks,cacheStats},chunks.flatMap(transfers));
 }else throw Error('Unknown mesh request');
}catch(e){self.postMessage({error:e.message});}};
