// Pure policy: no device fingerprinting, no mutation of schematic data.
export function overviewBudget(cells, ceiling=300000){
 return ceiling; // never reduce detail solely because the source is large
}
// Automatic mode preserves the configured pixel density even during motion.
export function interactionScale(ceiling,triangles,calls){return ceiling;}
export function adaptScale(scale,ceiling,ms){return ceiling;}
// Reorder only index groups with identical material; vertices/UVs unchanged.
export function compactGroups(indices,groups,keys){
 const buckets=new Map();
 for(const g of groups){const key=keys[g.materialIndex];if(key===undefined)continue;let b=buckets.get(key);if(!b){b={materialIndex:g.materialIndex,indices:[]};buckets.set(key,b);}for(let i=g.start;i<g.start+g.count;i++)b.indices.push(indices[i]);}
 const out=[],result=[];for(const b of buckets.values()){result.push({start:out.length,count:b.indices.length,materialIndex:b.materialIndex});out.push(...b.indices);}
 return {indices:out,groups:result};
}
