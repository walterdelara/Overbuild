// Store only chunk identities, not geometry or packed preview arrays. A view
// can be restored only if every exact chunk is still active or in the bounded
// inactive geometry cache. Missing/evicted chunks fall back to the normal plan.
export class ViewManifests {
 constructor(limit=8,maxChunks=512){this.limit=limit;this.maxChunks=maxChunks;this.map=new Map();this.identities=new WeakMap();this.serial=0;this.hits=0;}
 id(entry){let id=this.identities.get(entry);if(id===undefined){id=++this.serial;this.identities.set(entry,id);}return id;}
 clear(){this.map.clear();this.identities=new WeakMap();this.serial=0;this.hits=0;}
 capture(key,chunks,result,exact,count){if(!key||result.step!==1||chunks.size>this.maxChunks)return;this.map.delete(key);this.map.set(key,{items:[...chunks].map(([k,entry])=>[k,this.id(entry)]),occupied:result.occupied,sourceCount:result.packed.names.length,surfaceOnly:result.surfaceOnly,exact,count});while(this.map.size>this.limit)this.map.delete(this.map.keys().next().value);}
 resolve(key,result,active,retained){const manifest=this.map.get(key);if(!manifest||result.step!==1||manifest.occupied!==result.occupied||manifest.sourceCount!==result.packed.names.length||manifest.surfaceOnly!==result.surfaceOnly)return null;const available=new Map();for(const [k,entry] of active)available.set(this.id(entry),{k,entry,cached:false});for(const item of retained.map.values())available.set(this.id(item.entry),{k:item.key,entry:item.entry,cached:true});const resolved=new Map(),claims=[];for(const [k,id] of manifest.items){const item=available.get(id);if(!item||item.k!==k)return null;resolved.set(k,item.entry);if(item.cached)claims.push(item.entry);}return {chunks:resolved,claims,exact:manifest.exact,count:manifest.count};}
 claim(key,resolved,retained){for(const entry of resolved.claims)retained.takeEntry(entry);const view=this.map.get(key);if(view){this.map.delete(key);this.map.set(key,view);}this.hits++;}
}
// A chunk's cache signature depends on its own types and any actual alias
// representative it uses, not the full visible palette of unrelated bands.
export function chunkPolicySignature(base,palette,materials,aliases){return JSON.stringify([base,[...new Set(palette)].sort().map(name=>{const targets=aliases?.get(name)||null;return [name,materials.get(name)??null,targets,targets?.map(target=>materials.get(target)??null)??null];})]);}
