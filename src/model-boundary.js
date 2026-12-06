// Remove only triangles on a cell's outward boundary when a verified opaque
// adjacent cube covers that entire boundary. Never infer occlusion from a
// bounding box alone or modify inset/diagonal geometry.
export class ModelBoundaryCache {
 constructor(){this.cache=new Map();}
 info(g){let e=this.cache.get(g);if(e)return e;const p=g.attributes.position,n=g.attributes.normal,ix=g.index;let faces=null,contained=false;
  if(p&&n&&ix&&ix.count%3===0&&g.drawRange.start===0&&g.drawRange.count>=ix.count&&!Object.keys(g.morphAttributes).length){
   contained=true;for(let i=0;i<p.count;i++)for(const v of [p.getX(i),p.getY(i),p.getZ(i)])if(!Number.isFinite(v)||Math.abs(v)>.5)contained=false;
   const covered=new Uint8Array(ix.count/3);let valid=true;for(const q of g.groups){if(q.start%3||q.count%3||q.start<0||q.start+q.count>ix.count){valid=false;break;}for(let i=q.start;i<q.start+q.count;i+=3)if(covered[i/3]++)valid=false;}
   if(valid&&covered.every(v=>v===1)){faces=new Int8Array(ix.count/3);faces.fill(-1);const near=(a,b)=>Math.abs(a-b)<1e-6;
    for(let i=0;i<ix.count;i+=3){const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];if(ids.some(v=>v>=p.count||v>=n.count))continue;const points=ids.map(v=>[p.getX(v),p.getY(v),p.getZ(v)]),normals=ids.map(v=>[n.getX(v),n.getY(v),n.getZ(v)]);
     if(points.some(a=>a.some(v=>!Number.isFinite(v)||Math.abs(v)>.5)))continue;
     for(let face=0;face<6;face++){const axis=face>>1,sign=face%2?-1:1;if(points.every(a=>a[axis]===sign*.5)&&normals.every(a=>a.every((v,k)=>near(v,k===axis?sign:0)))){faces[i/3]=face;break;}}
    }
   }
  }
  e={faces,contained,variants:new Map()};this.cache.set(g,e);return e;
 }
 geometry(g,mask){if(mask===63)return g;const e=this.info(g);if(!e.faces)return g;if(mask===0&&e.contained)return null;if(e.variants.has(mask))return e.variants.get(mask);
  const ix=g.index,indices=[],groups=[];for(const q of g.groups){const start=indices.length;for(let i=q.start;i<q.start+q.count;i+=3){const face=e.faces[i/3];if(face>=0&&!(mask&(1<<face)))continue;indices.push(ix.getX(i),ix.getX(i+1),ix.getX(i+2));}if(indices.length>start)groups.push({...q,start,count:indices.length-start});}
  if(indices.length===ix.count){e.variants.set(mask,g);return g;}if(!indices.length){e.variants.set(mask,null);return null;}const out=g.clone();out.clearGroups();for(const q of groups)out.addGroup(q.start,q.count,q.materialIndex);out.setIndex(indices);e.variants.set(mask,out);return out;
 }
 clear(){for(const [g,e] of this.cache)for(const v of e.variants.values())if(v&&v!==g)v.dispose();this.cache.clear();}
}
