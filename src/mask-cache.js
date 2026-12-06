import {faceMask,opaqueCube} from './meshing.js';
// An opaque cell's full-neighborhood mask is independent of the selected layer.
// Cutting a vertical interval only reveals its top/bottom faces. Cache lazily
// within a fixed entry limit; a new source/filter creates a new cache.
export class LayerMaskCache{
 constructor(occupied,limit=500000){this.occupied=occupied;this.limit=limit;this.masks=new Map();}
 mask(b,min,max){if(!opaqueCube(b))return 63;const key=`${b.x},${b.y},${b.z}`;let mask=this.masks.get(key);if(mask===undefined){mask=faceMask(b,this.occupied);if(this.masks.size<this.limit)this.masks.set(key,mask);}if(b.y<=min)mask|=8;if(b.y>=max)mask|=4;return mask;}
}
