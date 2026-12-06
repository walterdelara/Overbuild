import {largeViewKey} from './large-view-state.js';
// Predict one adjacent level per idle period. Never change the active request.
export function nearbyLayer(options,min,max,direction=-1){
 if(!options||!['all','below','single'].includes(options.mode))return null;
 const y=options.mode==='all'?max:options.layer, candidates=[y+direction,y-direction];
 for(const layer of candidates){if(layer<min||layer>max)continue;const mode=options.mode==='single'?'single':layer===max?'all':'below';const next={...options,mode,layer};if(largeViewKey(next)!==largeViewKey(options))return next;}
 return null;
}
// Cooperatively run a scan; yielding allows foreground messages to supersede
// speculative work without terminating the source index worker.
export async function runLayerScan(iterator,valid,now=()=>performance.now(),pause=()=>new Promise(r=>setTimeout(r,0)),budget=8){
 let start=now();while(valid()){const step=iterator.next();if(step.done)return valid()?step.value:null;if(now()-start>=budget){await pause();start=now();}}iterator.return?.();return null;
}
export class LayerMetrics{
 constructor(){this.reset();}
 reset(){this.pending=null;this.samples=[];this.superseded=0;}
 request(key,now){if(this.pending?.key===key)return;if(this.pending)this.superseded++;this.pending={key,now};}
 commit(key,now){if(this.pending?.key!==key)return;this.samples.push(Math.max(0,now-this.pending.now));if(this.samples.length>32)this.samples.shift();this.pending=null;}
 stats(now){const a=[...this.samples].sort((a,b)=>a-b);return {layerTransitionSamples:a.length,layerLastMs:this.samples.at(-1)??null,layerP95Ms:a.length?a[Math.ceil(a.length*.95)-1]:null,layerRequestAgeMs:this.pending?Math.max(0,now-this.pending.now):null,layerSuperseded:this.superseded};}
}
// Bounded source-row cache. Records are immutable and independent of filters,
// material eligibility and Y mode. No per-block allocation for long air runs.
export class RowRunCache{
 constructor(maxRuns=250000,maxRows=32768,retainPrefix=false){this.retainPrefix=retainPrefix;this.maxRuns=maxRuns;this.maxRows=maxRows;this.map=new Map();this.runs=0;this.hits=0;}
 get(key){const item=this.map.get(key);if(!item)return null;this.map.delete(key);this.map.set(key,item);this.hits++;return item;}
 set(key,records){const count=records.length/3;if(count>this.maxRuns||this.maxRows<1)return;const old=this.map.get(key);if(old){this.runs-=old.length/3;this.map.delete(key);}if(this.retainPrefix&&(this.runs+count>this.maxRuns||this.map.size>=this.maxRows))return;while(this.map.size&&(this.runs+count>this.maxRuns||this.map.size>=this.maxRows)){const k=this.map.keys().next().value;this.runs-=this.map.get(k).length/3;this.map.delete(k);}this.map.set(key,records);this.runs+=count;}
}

// An exact row depends only on its immediate vertical neighbors, not on the
// total visible height. Region and filter policy are scoped by the caller.
export function surfaceRowKey(y,z,lo,hi){return `${y},${z},${Number(y>lo)},${Number(y<hi)}`;}
export function shouldCommitSlider(dragging){return !dragging;}
