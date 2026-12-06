import {occupancy} from './meshing.js';
import {filterBlocks} from './tools.js';
// Cache full vertical bands; only the band containing the cut and its neighbor
// need different geometry. Never use hidden cells as occluders.
export function createLayerStream(layers,selected,filter,cull,size=32){
 const filtered=new Map(),bands=new Map();let count=0;const names=new Set();
 for(const [y,items] of layers){const arr=filterBlocks(items,selected,filter);if(!arr.length)continue;filtered.set(y,arr);count+=arr.length;for(const b of arr)names.add(b.name);const k=Math.floor(y/size);if(!bands.has(k))bands.set(k,[]);for(const b of arr)bands.get(k).push(b);}
 let occupied=null;const getOccupied=()=>occupied??=occupancy((function*(){for(const items of filtered.values())yield* items;})());
 return {filtered,bands,count,names,neighbors(min,max){return cull?{has(key){const first=key.indexOf(',');const y=Number(key.slice(first+1,key.indexOf(',',first+1)));return y>=min&&y<=max&&getOccupied().has(key);}}:null;},plan(y,mode){const wanted=new Map();let count=0;if(mode==='below'||mode==='all'){for(const [k,items] of bands){const lo=k*size,hi=lo+size-1;if(lo>y)continue;const end=Math.min(hi,y),arr=end===hi?items:items.filter(b=>b.y<=end);if(!arr.length)continue;const key=`band:${k}:${end}:${y>hi?'open':'cut'}`;wanted.set(key,{items:arr,ghost:false,whole:true});count+=arr.length;}}else if(mode==='single'){const items=filtered.get(y)||[];if(items.length)wanted.set(`single:${y}`,{items,ghost:false,whole:true});count=items.length;}return {wanted,count};}};
}
