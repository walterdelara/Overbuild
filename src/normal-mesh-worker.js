import {occupancy} from './meshing.js';
import {LayerMaskCache} from './mask-cache.js';
import {filterBlocks} from './tools.js';
import {greedyFaces} from './mesh-plan.js';
import {faceBuffers,faceTransfers} from './face-buffer.js';
let occupied=null,maskCache=null;
self.onmessage=({data})=>{try{
 if(data.type==='init'){occupied=occupancy(filterBlocks(data.blocks,data.selected,data.filter));maskCache=new LayerMaskCache(occupied);return;}
 if(data.type!=='batch'||!occupied)throw Error('Normal mesh worker not initialized');
 const {items,min,max,eligible,id}=data;
 const masks=new Uint8Array(items.length);const exact=items.map((b,i)=>({...b,sx:1,sy:1,sz:1,previewMask:masks[i]=maskCache.mask(b,min,max)}));
 const faces=faceBuffers(greedyFaces(exact,new Set(eligible)),[items[0].x,items[0].y,items[0].z]);
 self.postMessage({id,masks,faces},[masks.buffer,...faceTransfers(faces)]);
}catch(e){self.postMessage({id:data.id,error:e.message});}};
