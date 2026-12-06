import {persistentCache} from './persistent-cache.js';
// Bounded, versioned cache of worker outputs. Source preview bytes and
// every geometry-affecting worker option are hashed, not the filename.
export const MESH_CACHE_VERSION=2;
export const MESH_CACHE_LIMIT=128*1024*1024;
export async function meshCacheKey(data,subtle=globalThis.crypto?.subtle){
 if(!subtle||!data.cache||data.detail)return null;
 const {packed}=data;const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
 const arrays=[packed.coords,packed.names,packed.masks];
 const hashes=await Promise.all(arrays.map(async a=>[a.constructor.name,hex(await subtle.digest('SHA-256',a))]));
 // Geometry policy is unchanged; preserve existing render-ready keys.
 const policy=[1,packed.palette,hashes,data.cull,data.modelOcclusion,data.greedy,data.verifiedModels,data.aliases,data.verifiedOpaque,data.eligible,data.wide];
 return hex(await subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(policy))));
}
// Lossless rectangle stream; Float64 retains the original world coordinates.
export function packMeshRectangles(rects,origin){
 const palette=[],names=new Map(),values=new Float64Array(rects.length*7);let i=0;
 for(const r of rects){let n=names.get(r.name);if(n===undefined){n=palette.length;names.set(r.name,n);palette.push(r.name);}values[i++]=n;values[i++]=r.face;values[i++]=r.depth;values[i++]=r.u;values[i++]=r.v;values[i++]=r.w;values[i++]=r.h;}
 return {origin,palette,values};
}
export function validMeshRectangles(r){try{if(!Array.isArray(r.origin)||r.origin.length!==3||!r.origin.every(Number.isFinite)||!Array.isArray(r.palette)||!r.palette.every(n=>typeof n==='string')||!(r.values instanceof Float64Array)||r.values.length%7)return false;const a=r.values;for(let i=0;i<a.length;i+=7){if(!Number.isInteger(a[i])||a[i]<0||a[i]>=r.palette.length||!Number.isInteger(a[i+1])||a[i+1]<0||a[i+1]>5||!Number.isFinite(a[i+2])||!Number.isFinite(a[i+3])||!Number.isFinite(a[i+4])||!Number.isFinite(a[i+5])||!Number.isFinite(a[i+6])||a[i+5]<=0||a[i+6]<=0)return false;}return true;}catch{return false;}}
export function unpackMeshRectangles(r){const a=r.values,out=[];for(let i=0;i<a.length;i+=7)out.push({name:r.palette[a[i]],face:a[i+1],depth:a[i+2],u:a[i+3],v:a[i+4],w:a[i+5],h:a[i+6]});return out;}
export function meshChunkBytes(c){return c.packed.coords.byteLength+c.packed.names.byteLength+c.packed.masks.byteLength+2*JSON.stringify(c.packed.palette).length+(c.faces?.groups||[]).reduce((n,g)=>n+g.positions.byteLength+g.normals.byteLength+g.uvs.byteLength+2*g.name.length+128,0)+(c.rectangles?c.rectangles.values.byteLength+2*JSON.stringify(c.rectangles.palette).length+128:0)+256;}
export function validMeshRecord(record,key,limit=MESH_CACHE_LIMIT){
 try{if(record?.key!==key||![1,MESH_CACHE_VERSION].includes(record.version)||!Array.isArray(record.manifest)||!Array.isArray(record.chunks)||record.manifest.length!==record.chunks.length||record.chunks.length>512)return false;
 const seen=new Set(),byKey=new Map(record.manifest.map(m=>[m.key,m]));let bytes=0;
 for(const c of record.chunks){const m=byKey.get(c.key),p=c.packed;if(!m||seen.has(c.key)||!(p.coords instanceof Int32Array||p.coords instanceof Float64Array)||!(p.names instanceof Uint32Array)||!(p.masks instanceof Uint8Array)||!Array.isArray(p.palette)||p.coords.length!==p.names.length*6||p.masks.length!==p.names.length*2||m.count!==p.names.length)return false;seen.add(c.key);
 if(c.rectangles!==undefined&&(record.version!==MESH_CACHE_VERSION||c.faces!==null||!validMeshRectangles(c.rectangles)))return false;
 if(c.faces!==null){if(!Array.isArray(c.faces?.groups)||!Array.isArray(c.faces.origin)||c.faces.origin.length!==3)return false;for(const g of c.faces.groups)if(typeof g.name!=='string'||!Number.isInteger(g.face)||g.face<0||g.face>5||!(g.positions instanceof Float32Array)||!(g.normals instanceof Float32Array)||!(g.uvs instanceof Float32Array)||g.positions.length%12||g.normals.length!==g.positions.length||g.uvs.length*3!==g.positions.length*2)return false;}
 bytes+=meshChunkBytes(c);if(bytes>limit)return false;}return true;}catch{return false;}
}
export class MeshCacheCapture{
 constructor(limit=MESH_CACHE_LIMIT){this.limit=limit;this.bytes=0;this.chunks=[];this.enabled=true;}
 add(chunks){if(!this.enabled)return;try{const bytes=chunks.reduce((n,c)=>n+meshChunkBytes(c),0);if(this.bytes+bytes>this.limit||this.chunks.length+chunks.length>512){this.clear();return;}for(const c of chunks)this.chunks.push(structuredClone(c));this.bytes+=bytes;}catch{this.clear();}}
 clear(){this.enabled=false;this.chunks=[];this.bytes=0;}
 record(key,manifest){const record={key,version:MESH_CACHE_VERSION,manifest,chunks:this.chunks};return this.enabled&&validMeshRecord(record,key,this.limit)?record:null;}
}
const disk=persistentCache('overbuild-processed-mesh','mesh',MESH_CACHE_LIMIT,r=>r.chunks.reduce((n,c)=>n+meshChunkBytes(c),0));
export async function readProcessedMesh(key){if(!key)return null;const record=await disk.read(key);return validMeshRecord(record,key)?record:null;}
export async function writeProcessedMesh(record){if(!record||!validMeshRecord(record,record.key))return false;return !!await disk.write(record);}
export async function clearProcessedMesh(){return !!await disk.clear();}
