// Lossless palette-based transport for preview geometry. Use doubled coordinates
// to retain half-block centers; fall back to Float64 for very distant regions.
export function packPreview(blocks){
 const palette=[],ids=new Map(),n=blocks.length;
 const fits=v=>Number.isInteger(v)&&v>=-2147483648&&v<=2147483647;
 const compact=blocks.every(b=>fits(b.x*2)&&fits(b.y*2)&&fits(b.z*2)&&fits(b.sx)&&fits(b.sy)&&fits(b.sz));
 const coords=compact?new Int32Array(n*6):new Float64Array(n*6),names=new Uint32Array(n),masks=new Uint8Array(n*2);masks.fill(255);
 for(let i=0;i<n;i++){const b=blocks[i];let id=ids.get(b.name);if(id===undefined){id=palette.length;ids.set(b.name,id);palette.push(b.name);}names[i]=id;const p=i*6;coords[p]=b.x*2;coords[p+1]=b.y*2;coords[p+2]=b.z*2;coords[p+3]=b.sx;coords[p+4]=b.sy;coords[p+5]=b.sz;if(b.sourceMask!==undefined)masks[i*2]=b.sourceMask;if(b.previewMask!==undefined)masks[i*2+1]=b.previewMask;}
 return {palette,coords,names,masks};
}
export function unpackPreview(p){const out=new Array(p.names.length);for(let i=0;i<out.length;i++){const k=i*6,c=p.coords,b={x:c[k]/2,y:c[k+1]/2,z:c[k+2]/2,name:p.palette[p.names[i]],sx:c[k+3],sy:c[k+4],sz:c[k+5]};if(p.masks[i*2]!==255)b.sourceMask=p.masks[i*2];if(p.masks[i*2+1]!==255)b.previewMask=p.masks[i*2+1];out[i]=b;}return out;}
export const previewTransfers=p=>[p.coords.buffer,p.names.buffer,p.masks.buffer];
export const previewBytes=p=>p.coords.byteLength+p.names.byteLength+p.masks.byteLength;
export function copyPreview(p){return {...p,coords:p.coords.slice(),names:p.names.slice(),masks:p.masks.slice()};}
// LRU cache bounded by bytes, not merely number of entries.
export class PreviewCache{
 constructor(limit=32*1024*1024){this.limit=limit;this.bytes=0;this.map=new Map();}
 clear(){this.map.clear();this.bytes=0;}
 get(key){const entry=this.map.get(key);if(!entry)return;this.map.delete(key);this.map.set(key,entry);return entry.value;}
 set(key,value){const bytes=previewBytes(value.packed)+2*JSON.stringify([value.packed.palette,value.counts]).length;const old=this.map.get(key);if(old){this.bytes-=old.bytes;this.map.delete(key);}if(bytes>this.limit)return;while((this.bytes+bytes>this.limit||this.map.size>=8)&&this.map.size){const k=this.map.keys().next().value;this.bytes-=this.map.get(k).bytes;this.map.delete(k);}this.map.set(key,{value,bytes});this.bytes+=bytes;}
}

// Compare compact chunks without materializing individual block objects.
export function samePreview(a,b){if(a.names.length!==b.names.length||a.palette.length!==b.palette.length||a.coords.length!==b.coords.length)return false;for(let i=0;i<a.palette.length;i++)if(a.palette[i]!==b.palette[i])return false;for(let i=0;i<a.names.length;i++)if(a.names[i]!==b.names[i]||a.masks[i*2]!==b.masks[i*2]||a.masks[i*2+1]!==b.masks[i*2+1])return false;for(let i=0;i<a.coords.length;i++)if(a.coords[i]!==b.coords[i])return false;return true;}
