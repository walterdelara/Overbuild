// Recognize complete unit cubes with full-tile UVs in any of the eight
// rotations/reflections. Reject cropped UVs, non-affine mappings, missing
// surfaces and mixed face materials: those stay on the original model path.
import {CubeMaskCache} from './cube-mask.js';
const near=(a,b)=>Math.abs(a-b)<=1e-6;
const axes=(face,x,y,z)=>[[-z,y],[z,y],[x,-z],[x,z],[x,y],[-x,y]][face].map(v=>v+.5);
export function exactCubeTiles(g,maps){
 const info=new CubeMaskCache().info(g,maps),p=g.attributes.position,uv=g.attributes.uv;
 if(!info.faces||!uv||uv.count!==p.count)return null;
 const faces=Array.from({length:6},()=>({mapIndex:null,corners:new Map()}));
 for(const group of g.groups)for(let i=group.start;i<group.start+group.count;i+=3){
  const f=info.faces[i/3],face=faces[f];if(face.mapIndex!==null&&face.mapIndex!==group.materialIndex)return null;face.mapIndex=group.materialIndex;
  for(let j=0;j<3;j++){const k=g.index.getX(i+j),q=axes(f,p.getX(k),p.getY(k),p.getZ(k)),a=q.map(Math.round),b=[uv.getX(k),uv.getY(k)],c=b.map(Math.round);if(q.some((v,l)=>!near(v,a[l]))||b.some((v,l)=>!near(v,c[l])||c[l]<0||c[l]>1))return null;const key=a[0]+2*a[1],old=face.corners.get(key);if(old&&old.some((v,l)=>v!==c[l]))return null;face.corners.set(key,c);}
 }
 const result=[];for(const {mapIndex,corners} of faces){if(corners.size!==4||mapIndex===null)return null;const o=corners.get(0),a=corners.get(1),b=corners.get(2),d=corners.get(3);if(!o||!a||!b||!d)return null;const u=a.map((v,i)=>v-o[i]),v=b.map((n,i)=>n-o[i]);if(Math.abs(u[0])+Math.abs(u[1])!==1||Math.abs(v[0])+Math.abs(v[1])!==1||u[0]*v[0]+u[1]*v[1]!==0||d.some((n,i)=>n!==o[i]+u[i]+v[i]))return null;result.push({map:maps[mapIndex],transform:[u[0],v[0],u[1],v[1],o[0],o[1]]});}
 return result;
}
export function transformTileUV(uvs,t){if(!t||t[0]===1&&t[1]===0&&t[2]===0&&t[3]===1&&t[4]===0&&t[5]===0)return uvs;const out=new Float32Array(uvs.length);for(let i=0;i<uvs.length;i+=2){const u=uvs[i],v=uvs[i+1];out[i]=t[0]*u+t[1]*v+t[4];out[i+1]=t[2]*u+t[3]*v+t[5];}return out;}
// Texture-only resource packs use the existing fallback box shapes. A single
// exact unit box can use tiled greedy meshing without altering its shape.
export function isUnitBoxShape(parts){return parts.length===1&&['x','y','z'].every(k=>parts[0][k]===0)&&['w','h','d'].every(k=>parts[0][k]===1);}
const extents=p=>[[p.x-p.w/2,p.x+p.w/2],[p.y-p.h/2,p.y+p.h/2],[p.z-p.d/2,p.z+p.d/2]];
// Caller must establish that ALL sibling materials are opaque. Drop only a
// boundary face covered by a source neighbor, or a whole face covered by an
// exactly touching sibling. Never trim a partially covered rectangle.
export function fallbackBoxMask(parts,index,sourceMask=63){
 const boxes=parts.map(extents),box=boxes[index];if(!box||boxes.some(b=>b.some(([lo,hi])=>!Number.isFinite(lo)||!Number.isFinite(hi)||lo<-.5||hi>.5||hi<=lo)))return 63;
 if(sourceMask===0)return 0;
 let mask=63;for(let face=0;face<6;face++){const axis=face>>1,side=face%2?0:1,plane=box[axis][side];if(!(sourceMask&(1<<face))&&plane===(side?.5:-.5)){mask&=~(1<<face);continue;}if(boxes.some((other,i)=>i!==index&&other[axis][1-side]===plane&&[0,1,2].every(a=>a===axis||other[a][0]<=box[a][0]&&other[a][1]>=box[a][1]))){mask&=~(1<<face);}}
 return mask;
}
