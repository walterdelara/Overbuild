// A bundled, known-opaque cube may use rotated UVs or reordered vertices.
// Validate its actual six square faces before removing any hidden triangles.
// Unlike greedy meshing this retains all original vertex attributes and UVs.
function classify(g,maps){
 const p=g.attributes.position,n=g.attributes.normal,ix=g.index;
 if(!p||!n||!ix||ix.count!==36||g.drawRange.start!==0||g.drawRange.count<36)return null;
 const groups=g.groups,covered=new Uint8Array(12),faces=Array.from({length:6},()=>[]),triFaces=new Uint8Array(12);
 for(const group of groups){
  if(group.start%3||group.count%3||group.start<0||group.start+group.count>36||maps[group.materialIndex]===undefined)return null;
  for(let k=group.start;k<group.start+group.count;k+=3){if(covered[k/3]++)return null;}
 }
 if(covered.some(v=>v!==1))return null;
 const near=(a,b)=>Math.abs(a-b)<1e-5;
 for(let k=0;k<36;k+=3){
  const points=[],ns=[];
  for(let j=0;j<3;j++){const v=ix.getX(k+j);if(v>=p.count||v>=n.count)return null;points.push([p.getX(v),p.getY(v),p.getZ(v)]);ns.push([n.getX(v),n.getY(v),n.getZ(v)]);}
  const normal=ns[0],axis=normal.findIndex(v=>near(Math.abs(v),1));if(axis<0||ns.some(v=>v.some((a,i)=>!near(a,i===axis?Math.sign(normal[axis]):0))))return null;
  const sign=Math.sign(normal[axis]),face=axis*2+(sign<0?1:0),u=(axis+1)%3,v=(axis+2)%3;
  if(points.some(a=>!near(a[axis],sign*.5)||a.some(t=>!near(Math.abs(t),.5))))return null;
  const corners=points.map(a=>(a[u]>0?1:0)+(a[v]>0?2:0));if(new Set(corners).size!==3)return null;
  const a=points[1].map((t,i)=>t-points[0][i]),b=points[2].map((t,i)=>t-points[0][i]);
  if(!near((a[u]*b[v]-a[v]*b[u])*sign,1))return null;
  faces[face].push(corners);triFaces[k/3]=face;
 }
 for(const f of faces){if(f.length!==2||new Set(f.flat()).size!==4)return null;const diagonal=f[0].filter(v=>f[1].includes(v));if(diagonal.length!==2||(diagonal[0]^diagonal[1])!==3)return null;}
 return triFaces;
}
export class CubeMaskCache{
 constructor(){this.cache=new Map();}
 info(g,maps){let entry=this.cache.get(g);if(!entry){entry={faces:classify(g,maps),variants:new Map()};this.cache.set(g,entry);}return entry;}
 canMask(g,maps){return !!this.info(g,maps).faces;}
 geometry(g,maps,mask){if(mask===63)return g;const e=this.info(g,maps);if(!e.faces)return g;if(e.variants.has(mask))return e.variants.get(mask);
  const out=g.clone(),indices=[];out.clearGroups();for(const group of g.groups){const start=indices.length;for(let k=group.start;k<group.start+group.count;k+=3){if(!(mask&(1<<e.faces[k/3])))continue;for(let j=0;j<3;j++)indices.push(g.index.getX(k+j));}if(indices.length>start)out.addGroup(start,indices.length-start,group.materialIndex);}out.setIndex(indices);e.variants.set(mask,out);return out;
 }
 clear(){for(const e of this.cache.values())for(const g of e.variants.values())g.dispose();this.cache.clear();}
}
