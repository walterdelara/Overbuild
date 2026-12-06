import {samePreview,previewBytes} from './preview-buffer.js';
const entryBytes=entry=>{const meshes=entry.meshes;if(!meshes.length||!meshes.every(m=>m.userData.quadInstances>0||m.userData.calibratedIndexed===true))return Infinity;return previewBytes(entry.packed)+meshes.reduce((n,m)=>n+m.userData.greedyBufferBytes,0);};
// Reserve one exact full-height view separately from the ordinary inactive LRU.
// Active entries remain owned by the scene. Inactive reserved entries are owned
// by this cache and cannot be evicted or borrowed by asynchronous mesh builds.
export class RetainedChunks{
 constructor(dispose,limit=32*1024*1024,maxEntries=128,fullLimit=128*1024*1024){this.dispose=dispose;this.limit=limit;this.maxEntries=maxEntries;this.fullLimit=fullLimit;this.map=new Map();this.bytes=0;this.hits=0;this.serial=0;this.full=null;this.pinned=new Set();this.pinnedInactiveBytes=0;this.fullHits=0;this.fullPreviewHits=0;}
 reserveFullView(key,chunks,result,exact,count){if(this.full||!key||result.step!==1||!chunks.size||chunks.size>512)return false;const entries=new Map(chunks),bytes=previewBytes(result.packed)+[...entries.values()].reduce((n,e)=>n+entryBytes(e),0);if(!Number.isFinite(bytes)||bytes>this.fullLimit)return false;this.full={key,chunks:entries,result,exact,count,bytes};this.pinned=new Set(entries.values());return true;}
 resolveFullView(key,active){if(this.full?.key!==key)return null;const inactive=new Set([...this.map.values()].filter(i=>this.pinned.has(i.entry)).map(i=>i.entry));const claims=[];for(const [k,e] of this.full.chunks){if(active.get(k)===e)continue;if(!inactive.has(e))return null;claims.push(e);}return {...this.full,claims};}
 claimFullView(view,preview=false){for(const e of view.claims)this.takeEntry(e);if(preview)this.fullPreviewHits++;else this.fullHits++;}
 hasKey(key){for(const item of this.map.values())if(item.key===key)return true;return false;}
 matches(key,signature,packed){for(const item of this.map.values())if(item.key===key&&item.entry.signature===signature&&samePreview(item.entry.packed,packed))return true;return false;}
 // Borrow a pinned chunk without transferring ownership. A cancelled build
 // must never dispose it; claim only at synchronous scene commit.
 borrowPinned(key,signature,packed){for(const item of this.map.values())if(item.key===key&&this.pinned.has(item.entry)&&item.entry.signature===signature&&samePreview(item.entry.packed,packed))return item.entry;return null;}
 take(key,signature,packed){for(const [id,item] of this.map){if(item.key!==key||this.pinned.has(item.entry)||item.entry.signature!==signature||!samePreview(item.entry.packed,packed))continue;return this.extract(id);}return null;}
 extract(id){const item=this.map.get(id);if(!item)return null;this.map.delete(id);this.bytes-=item.bytes;if(this.pinned.has(item.entry))this.pinnedInactiveBytes-=item.bytes;this.hits++;return item.entry;}
 takeEntry(entry){for(const [id,item] of this.map){if(item.entry===entry)return this.extract(id);}return null;}
 keep(key,entry){const bytes=entryBytes(entry);if(this.pinned.has(entry)){for(const item of this.map.values())if(item.entry===entry)return;this.map.set(++this.serial,{key,entry,bytes});this.bytes+=bytes;this.pinnedInactiveBytes+=bytes;return;}if(!Number.isFinite(bytes)||bytes>this.limit){this.dispose(entry);return;}for(const [id,item] of this.map)if(!this.pinned.has(item.entry)&&item.key===key&&item.entry.signature===entry.signature&&samePreview(item.entry.packed,entry.packed)){if(item.entry===entry)return;this.drop(id);}const ordinary=()=>[...this.map].filter(([,item])=>!this.pinned.has(item.entry));let entries=ordinary();while(entries.length&&(this.bytes-this.pinnedInactiveBytes+bytes>this.limit||entries.length>=this.maxEntries)){this.drop(entries[0][0]);entries=ordinary();}this.map.set(++this.serial,{key,entry,bytes});this.bytes+=bytes;}
 drop(key){const item=this.map.get(key);if(!item)return;this.map.delete(key);this.bytes-=item.bytes;if(this.pinned.has(item.entry))this.pinnedInactiveBytes-=item.bytes;this.dispose(item.entry);}
 clear(){for(const key of this.map.keys())this.drop(key);this.full=null;this.pinned.clear();this.pinnedInactiveBytes=0;this.hits=0;this.fullHits=0;this.fullPreviewHits=0;}
}
