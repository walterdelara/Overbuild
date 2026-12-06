import {indexLayers} from './performance.js';
import {materialId} from './tools.js';
// Preserve the existing checklist hash and bounds exactly, but compute them
// before returning the parsed schematic to the UI thread.
export function importMetadata(blocks){
 let hash=2166136261;const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],counts=new Map();
 for(const q of blocks){for(const c of `${q.x},${q.y},${q.z},${q.name};`)hash=Math.imul(hash^c.charCodeAt(0),16777619);const coords=[q.x,q.y,q.z];for(let i=0;i<3;i++){min[i]=Math.min(min[i],coords[i]);max[i]=Math.max(max[i],coords[i]);}const n=materialId(q.name);counts.set(n,(counts.get(n)||0)+1);}
 return {hash:hash>>>0,min,max,layers:indexLayers(blocks),counts:[...counts].sort((a,b)=>b[1]-a[1])};
}
