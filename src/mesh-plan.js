import {occupancy,opaqueCube,boundaryMask} from './meshing.js';
import {expandedOccupancy,expandedFaceMask} from './greedy-optimization.js';
// Split in world-space chunks, with exact and coarse groups separate. Bound
// each upload batch even when a chunk contains many occupied cells.
// Bounded numeric occupancy for exact, reasonably compact previews. One byte
// per cell, including a one-cell empty halo for direct neighbor offsets.
// Duplicate coordinates and coarse previews retain the conservative path.
function densePreviewOccupancy(list,verified){
 if(!verified?.size||!list.length)return null;
 let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
 for(const b of list){const {x,y,z}=b;if(b.sx!==1||b.sy!==1||b.sz!==1||!Number.isSafeInteger(x)||!Number.isSafeInteger(y)||!Number.isSafeInteger(z)||Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>2**50)return null;
 minX=Math.min(minX,x);minY=Math.min(minY,y);minZ=Math.min(minZ,z);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);maxZ=Math.max(maxZ,z);}
 const sx=maxX-minX+3,sy=maxY-minY+3,sz=maxZ-minZ+3,plane=sx*sy,volume=plane*sz;
 if(volume>16*1024*1024||volume>list.length*64)return null;
 const cells=new Uint8Array(volume),index=b=>(b.x-minX+1)+(b.y-minY+1)*sx+(b.z-minZ+1)*plane;
 for(const b of list){const i=index(b);if(cells[i])return null;cells[i]=verified.has(b.name)?2:1;}
 return b=>{if(!verified.has(b.name))return 63;const i=index(b);return 63&~((cells[i+1]===2?1:0)|(cells[i-1]===2?2:0)|(cells[i+sx]===2?4:0)|(cells[i-sx]===2?8:0)|(cells[i+plane]===2?16:0)|(cells[i-plane]===2?32:0));};
}
export function planPreview(list,cull=true,greedy=false,eligible=null,wide=false,modelOcclusion=false,verifiedOpaque=null){
 const hasSourceMasks=cull&&list.every(b=>b.sourceMask!==undefined);
 const neighbors=cull&&!hasSourceMasks?occupancy(list):null,chunks=new Map();
 const dense=cull?densePreviewOccupancy(list,verifiedOpaque):null,expanded=cull&&!dense?expandedOccupancy(list,verifiedOpaque):null,types=new Map();
 const exactSize=(wide==='large'||wide==='dense')?64:wide?32:16;
 for(const b of list){const exact=b.sx===1&&b.sy===1&&b.sz===1;const size=exact?exactSize:Math.max(32,b.sx*8,b.sy*8,b.sz*8);const key=(exact?'e':'c')+':'+size+':'+`${Math.floor(b.x/size)},${Math.floor(b.y/size)},${Math.floor(b.z/size)}`;let chunk=chunks.get(key);if(!chunk)chunks.set(key,chunk=[]);
 if(!exact){chunk.push(b);continue;}
 let mask=63;if(neighbors){let opaque=modelOcclusion||types.get(b.name);if(opaque===undefined){opaque=opaqueCube(b);types.set(b.name,opaque);}if(opaque)mask=boundaryMask(b,neighbors);}
 chunk.push({...b,previewMask:mask&(cull?(b.sourceMask??63):63)&(dense?dense(b):expandedFaceMask(b,expanded,verifiedOpaque))});}
 const result=[];for(const [key,items] of chunks)for(let i=0,limit=wide&&key.startsWith('e:')?(wide==='dense'?16384:wide==='large'?8192:4096):1024;i<items.length;i+=limit){const batch=items.slice(i,i+limit);result.push({key:key+':'+i,items:batch,rects:greedy&&key.startsWith('e:')?greedyFaces(batch,eligible):null});};return result;
}
// Merge coplanar, adjacent faces of the same opaque block state. This path is
// used in read-only large previews for compatible materials; source data stays intact.
function legacyGreedyFaces(items,eligible=null,verifiedModels=false,aliases=null){
 const planes=new Map();for(const b of items){if((!opaqueCube(b)&&!(verifiedModels&&eligible?.has(b.name)))||(eligible&&!eligible.has(b.name)))continue;for(let face=0;face<6;face++){if(!(b.previewMask&(1<<face)))continue;const axis=face>>1,u=(axis+1)%3,v=(axis+2)%3,p=[b.x,b.y,b.z],depth=p[axis]+(face%2?-.5:.5),name=aliases?.get(b.name)?.[face]??b.name,key=JSON.stringify([name,face,depth]);let plane=planes.get(key);if(!plane){plane={name,face,depth,cells:new Map()};planes.set(key,plane);}plane.cells.set(`${p[u]},${p[v]}`,[p[u],p[v]]);}}
 const out=[];for(const {name,face,depth,cells} of planes.values()){
  const cover=(swap,sort)=>{const pending=new Set(cells.keys()),rects=[],ordered=[...cells.values()];if(sort)ordered.sort((a,b)=>swap?a[0]-b[0]||a[1]-b[1]:a[1]-b[1]||a[0]-b[0]);
   const key=(u,v)=>swap?`${v},${u}`:`${u},${v}`;
   for(const pair of ordered){const [x,y]=swap?[pair[1],pair[0]]:pair;if(!pending.has(key(x,y)))continue;let w=1,h=1;while(pending.has(key(x+w,y)))w++;outer:while(true){for(let i=0;i<w;i++)if(!pending.has(key(x+i,y+h)))break outer;h++;}for(let j=0;j<h;j++)for(let i=0;i<w;i++)pending.delete(key(x+i,y+j));rects.push({name,face,depth,u:(swap?y:x)-.5,v:(swap?x:y)-.5,w:swap?h:w,h:swap?w:h});}return rects;};
  let best=cover(false,false);if(aliases&&best.length>1){const a=cover(false,true);if(a.length<best.length)best=a;if(best.length>1){const b=cover(true,true);if(b.length<best.length)best=b;}}out.push(...best);
 }return out;
}

// Integer coordinates within a bounded span permit collision-free numeric keys.
// Retain the general implementation for fractional or unusually spread inputs.
export function greedyFaces(items,eligible=null,verifiedModels=false,aliases=null){
 if(!items.length)return [];
 let lo=Infinity,hi=-Infinity;
 for(const b of items){for(const p of [b.x,b.y,b.z]){if(!Number.isSafeInteger(p)||Math.abs(p)>2**50)return legacyGreedyFaces(items,eligible,verifiedModels,aliases);lo=Math.min(lo,p);hi=Math.max(hi,p);}}
 if(hi-lo>65533)return legacyGreedyFaces(items,eligible,verifiedModels,aliases);
 const stride=hi-lo+3,cellKey=(u,v)=>(u-lo+1)*stride+(v-lo+1),planes=[],byName=new Map(),accepted=new Map();
 for(const b of items){let ok=accepted.get(b.name);if(ok===undefined){ok=(!eligible||eligible.has(b.name))&&(verifiedModels&&eligible?.has(b.name)||opaqueCube({name:b.name}));accepted.set(b.name,ok);}if(!ok)continue;
  if((b.sx!==undefined&&b.sx!==1||b.sy!==undefined&&b.sy!==1||b.sz!==undefined&&b.sz!==1)&&!(verifiedModels&&eligible?.has(b.name)))continue;
  const p=[b.x,b.y,b.z],alias=aliases?.get(b.name);
  for(let face=0;face<6;face++){if(!(b.previewMask&(1<<face)))continue;const axis=face>>1,u=p[(axis+1)%3],v=p[(axis+2)%3],depth=p[axis]+(face%2?-.5:.5),name=alias?.[face]??b.name;
   let faces=byName.get(name);if(!faces)byName.set(name,faces=Array.from({length:6},()=>new Map()));let plane=faces[face].get(depth);if(!plane){plane={name,face,depth,cells:new Map()};faces[face].set(depth,plane);planes.push(plane);}plane.cells.set(cellKey(u,v),[u,v]);
  }
 }
 const out=[];
 for(const {name,face,depth,cells} of planes){
  if(cells.size===1){const [u,v]=cells.values().next().value;out.push({name,face,depth,u:u-.5,v:v-.5,w:1,h:1});continue;}
  const cover=(swap,sort)=>{const pending=new Set(cells.keys()),rects=[],ordered=[...cells.values()];if(sort)ordered.sort((a,b)=>swap?a[0]-b[0]||a[1]-b[1]:a[1]-b[1]||a[0]-b[0]);const dx=swap?1:stride,dy=swap?stride:1;
   for(const [u,v] of ordered){const k=cellKey(u,v);if(!pending.has(k))continue;let w=1,h=1;while(pending.has(k+w*dx))w++;outer:while(true){for(let i=0;i<w;i++)if(!pending.has(k+i*dx+h*dy))break outer;h++;}for(let j=0;j<h;j++)for(let i=0;i<w;i++)pending.delete(k+i*dx+j*dy);rects.push({name,face,depth,u:u-.5,v:v-.5,w:swap?h:w,h:swap?w:h});}return rects;};
  let best=cover(false,false);if(aliases&&best.length>1){const a=cover(false,true);if(a.length<best.length)best=a;if(best.length>1){const b=cover(true,true);if(b.length<best.length)best=b;}}for(const r of best)out.push(r);
 }return out;
}
