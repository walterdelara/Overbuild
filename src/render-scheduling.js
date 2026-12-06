// Keep large compatible batches spatially bounded, with a fixed upload ceiling.
export function normalBatchSettings(count){return count>=100000?{size:64,limit:8192}:count>50000?{size:32,limit:4096}:{size:16,limit:2048};}
// A task boundary lets input and rendering run before further CPU preparation.
export const yieldTask=()=>new Promise(resolve=>setTimeout(resolve,0));
export class NormalMeshClient{
 constructor(worker){this.worker=worker;this.next=0;this.pending=new Map();this.closed=false;worker.onmessage=({data})=>{if(data.id===undefined&&data.error){this.close(data.error);return;}const p=this.pending.get(data.id);if(!p)return;this.pending.delete(data.id);data.error?p.reject(Error(data.error)):p.resolve(data);};worker.onerror=()=>this.close('Normal mesh worker failed');worker.onmessageerror=()=>this.close('Invalid normal mesh response');}
 init(blocks,selected,filter){this.worker.postMessage({type:'init',blocks,selected,filter});}
 batch(items,min,max,eligible){if(this.closed)return Promise.reject(Error('Worker closed'));const id=++this.next;return new Promise((resolve,reject)=>{this.pending.set(id,{resolve,reject});try{this.worker.postMessage({type:'batch',id,items,min,max,eligible});}catch(e){this.pending.delete(id);reject(e);}});}
 close(reason='Superseded'){if(this.closed)return;this.closed=true;this.worker.terminate();for(const p of this.pending.values())p.reject(Error(reason));this.pending.clear();}
}
// Count only privately owned GPU buffers; shared model/material resources are
// managed independently. Active geometry is never evicted by this policy.
export function entryBufferBytes(entry){let bytes=0;for(const m of entry.meshes){if(m.userData.ownedGeometry){for(const a of Object.values(m.geometry.attributes))bytes+=a.array.byteLength;bytes+=m.geometry.index?.array.byteLength||0;}else{bytes+=m.instanceMatrix?.array.byteLength||0;bytes+=m.instanceColor?.array.byteLength||0;}}return bytes;}
export function layerEvictions(cache,wanted,{maxBytes=64*1024*1024,maxWeight=400000}={}){let bytes=0,weight=0;const inactive=[];for(const [key,entry] of cache){if(wanted.has(key))continue;const b=entryBufferBytes(entry);bytes+=b;weight+=entry.weight;inactive.push({key,b,weight:entry.weight,full:/^band:.*:open$/.test(key)});} // Preserve reusable complete bands before one-off cuts; LRU within each class.
 inactive.sort((a,b)=>Number(a.full)-Number(b.full));const keys=[];for(const x of inactive){if(bytes<=maxBytes&&weight<=maxWeight)break;keys.push(x.key);bytes-=x.b;weight-=x.weight;}return keys;}
