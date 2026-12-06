import * as THREE from 'three';
import {combineIndexedFaceBuffers,groupFaceRectangles} from './face-buffer.js';
import {transformTileUV} from './exact-cube.js';
import {exactCompactAttribute} from './model-array.js';
import {quadGeometry} from './quad-instances.js';

// Material descriptors contain only structured-cloneable page IDs, layer IDs,
// exact color values and tile transforms. No textures or GL objects cross threads.
export function nativeFaceLayout(layout){return new Map(layout.map(([name,transforms,entries])=>[name,{transforms,entries}]));}
function indexedGeometry(groups){
 const {positions,normals,uvs,indices,colors,layers,normalCompact,colorCompact}=combineIndexedFaceBuffers(groups),g=new THREE.BufferGeometry();
 g.setAttribute('position',exactCompactAttribute('position',positions,3));
 g.setAttribute('normal',new THREE.BufferAttribute(normals,3,normalCompact));
 g.setAttribute('uv',exactCompactAttribute('uv',uvs,2));
 g.setAttribute('color',new THREE.BufferAttribute(colors,3,colorCompact));
 g.setAttribute('textureLayer',new THREE.BufferAttribute(layers,1));
 g.setIndex(new THREE.BufferAttribute(indices,1));g.computeBoundingSphere();g.computeBoundingBox();return g;
}
function describe(g,page,origin,compact){return {page,origin,compact,instanceCount:compact?g.instanceCount:0,index:g.index.array,
 attributes:Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,{array:a.array,size:a.itemSize,normalized:a.normalized,half:!!a.isFloat16BufferAttribute,instanced:!!a.isInstancedBufferAttribute}])),
 sphere:[...g.boundingSphere.center.toArray(),g.boundingSphere.radius],box:[...g.boundingBox.min.toArray(),...g.boundingBox.max.toArray()]};}
// All-or-nothing per chunk. Missing or invalid material mappings use the old
// path, never a partially rendered chunk. The packed preview is kept unchanged.
export function prepareNativeMeshes(faces,layout,mode){
 if(!faces||!layout||!['indexed','compact'].includes(mode))return null;
 try{const pages=new Map();for(const g of faces.groups){const material=layout.get(g.name),e=material?.entries[g.face];if(!e||!Number.isInteger(e[0])||e[0]<0||!Number.isInteger(e[1])||e[1]<0||e.slice(2).some(v=>!Number.isFinite(v)))return null;
 const [page,layer,r,gg,b]=e;let groups=pages.get(page);if(!groups)pages.set(page,groups=[]);groups.push({...g,uvs:transformTileUV(g.uvs,material.transforms?.[g.face]),entry:{layer,color:{r,g:gg,b}}});}
 return [...pages].map(([page,groups])=>{const compact=mode==='compact'?quadGeometry(groups):null;return describe(compact||indexedGeometry(groups),page,faces.origin,!!compact);});}catch{return null;}
}
export function nativeTransfers(meshes){return meshes?meshes.flatMap(m=>[m.index.buffer,...Object.values(m.attributes).map(a=>a.array.buffer)]):[];}
export function restoreNativeMesh(data,pages,quadMaterials){
 const g=data.compact?new THREE.InstancedBufferGeometry():new THREE.BufferGeometry();
 for(const [k,a] of Object.entries(data.attributes)){let attr;if(a.half)attr=new THREE.Float16BufferAttribute(a.array,a.size);else if(a.instanced)attr=new THREE.InstancedBufferAttribute(a.array,a.size,a.normalized);else attr=new THREE.BufferAttribute(a.array,a.size,a.normalized);g.setAttribute(k,attr);}
 g.setIndex(new THREE.BufferAttribute(data.index,1));if(data.compact)g.instanceCount=data.instanceCount;
 g.boundingSphere=new THREE.Sphere(new THREE.Vector3(...data.sphere.slice(0,3)),data.sphere[3]);g.boundingBox=new THREE.Box3(new THREE.Vector3(...data.box.slice(0,3)),new THREE.Vector3(...data.box.slice(3)));
 const mat=pages[data.page].material,m=new THREE.Mesh(g,data.compact?quadMaterials.get(mat):mat);m.position.set(...data.origin);m.userData.ownedGeometry=true;m.userData.greedyBufferBytes=Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0)+g.index.array.byteLength;
 if(data.compact){m.userData.quadInstances=g.instanceCount;m.userData.indexedMaterial=mat;}else m.userData.calibratedIndexed=true;return m;
}

// Exact compact rectangles need no expanded position, normal or UV streams.
// Preserve face-group ordering, Float32 UV rounding and the legacy page layout.
export function prepareDirectCompact(rects,origin,layout){
 if(!rects||!layout)return null;
 try{
 const pages=new Map();
 for(const list of groupFaceRectangles(rects)){
  const {name,face}=list[0],material=layout.get(name),e=material?.entries[face];
  if(!e||!Number.isInteger(e[0])||e[0]<0||!Number.isInteger(e[1])||e[1]<0||e[1]>255||e.slice(2).some(v=>!Number.isFinite(v)))return null;
  let p=pages.get(e[0]);if(!p)pages.set(e[0],p={count:0,groups:[]});p.count+=list.length;p.groups.push({list,e,t:material.transforms?.[face]});
 }
 const result=[],fits=x=>Number.isInteger(x)&&x>=-32768&&x<=32767;
 for(const [page,{count,groups}] of pages){
  const origins=new Int16Array(count*3),sizes=new Int16Array(count*2),normals=new Int8Array(count*3),uvStart=new Int16Array(count*2),uvDelta=new Int16Array(count*4),colors=new Float32Array(count*3),layers=new Uint8Array(count),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];let k=0;
  for(const {list,e,t} of groups){const face=list[0].face,axis=face>>1,u=(axis+1)%3,v=(axis+2)%3,ua=[2,2,0,0,0,0][face],us=[-1,1,1,1,1,-1][face],va=[1,1,2,2,1,1][face],vs=[1,1,-1,1,1,1][face];
   for(const r of list){
    const a=[0,0,0];a[axis]=Math.fround(r.depth-origin[axis]);a[u]=Math.fround(r.u-origin[u]);a[v]=Math.fround(r.v-origin[v]);const endU=Math.fround(r.u+r.w-origin[u]),endV=Math.fround(r.v+r.h-origin[v]),w=endU-a[u],h=endV-a[v];
    if(w<=0||h<=0||!fits(a[0]*2)||!fits(a[1]*2)||!fits(a[2]*2)||!fits(w*2)||!fits(h*2))return null;
    const su=Math.floor(us*(ua===axis?r.depth:ua===u?r.u:r.v)+.5),sv=Math.floor(vs*(va===axis?r.depth:va===u?r.u:r.v)+.5);
    const uv=(x,y)=>{const s=Math.fround(us*(ua===axis?r.depth:ua===u?x:y)+.5-su),q=Math.fround(vs*(va===axis?r.depth:va===u?x:y)+.5-sv);return t?[Math.fround(t[0]*s+t[1]*q+t[4]),Math.fround(t[2]*s+t[3]*q+t[5])]:[s,q];};
    const s=uv(r.u,r.v),b=uv(r.u+r.w,r.v),c=uv(r.u+r.w,r.v+r.h),d=uv(r.u,r.v+r.h),du0=b[0]-s[0],du1=b[1]-s[1],dv0=d[0]-s[0],dv1=d[1]-s[1];
    if(!fits(s[0])||!fits(s[1])||!fits(du0)||!fits(du1)||!fits(dv0)||!fits(dv1)||s[0]+du0+dv0!==c[0]||s[1]+du1+dv1!==c[1])return null;
    for(let j=0;j<3;j++){origins[k*3+j]=a[j]*2;lo[j]=Math.min(lo[j],a[j]);hi[j]=Math.max(hi[j],j===u?endU:j===v?endV:a[j]);}
    sizes[k*2]=w*2;sizes[k*2+1]=h*2;normals[k*3+axis]=face%2?-127:127;uvStart[k*2]=s[0];uvStart[k*2+1]=s[1];uvDelta[k*4]=du0;uvDelta[k*4+1]=du1;uvDelta[k*4+2]=dv0;uvDelta[k*4+3]=dv1;colors[k*3]=e[2];colors[k*3+1]=e[3];colors[k*3+2]=e[4];layers[k]=e[1];k++;
   }
  }
  const box=new THREE.Box3(new THREE.Vector3(...lo),new THREE.Vector3(...hi)),sphere=box.getBoundingSphere(new THREE.Sphere());const attr=(array,size,normalized=false,instanced=true)=>({array,size,normalized,half:false,instanced});
  result.push({page,origin,compact:true,instanceCount:count,index:new Uint16Array([0,1,2,0,2,3]),attributes:{position:attr(new Float32Array([0,0,0,1,0,0,1,1,0,0,1,0]),3,false,false),qOrigin:attr(origins,3),qSize:attr(sizes,2),normal:attr(normals,3,true),qUvStart:attr(uvStart,2),qUvDelta:attr(uvDelta,4),color:attr(colors,3),textureLayer:attr(layers,1)},sphere:[...sphere.center.toArray(),sphere.radius],box:[...lo,...hi]});
 }
 return result;
 }catch{return null;}
}

// Write indexed attributes once per texture page, not once per face group
// followed by a merge. Preserve the legacy Float32 rounding and compaction.
export function prepareDirectIndexed(rects,origin,layout){
 if(!rects||!layout)return null;
 try{
 const pages=new Map();for(const list of groupFaceRectangles(rects)){
  const {name,face}=list[0],m=layout.get(name),e=m?.entries[face];if(!e||!Number.isInteger(e[0])||e[0]<0||!Number.isInteger(e[1])||e[1]<0||e.slice(2).some(v=>!Number.isFinite(v)))return null;
  let p=pages.get(e[0]);if(!p)pages.set(e[0],p={count:0,groups:[]});p.count+=list.length*4;p.groups.push({list,e,t:m.transforms?.[face]});
 }
 const out=[],exactByte=v=>{v=Math.fround(v);const q=Math.round(v*255);return q>=0&&q<=255&&Math.fround(q/255)===v;};
 for(const [page,{count,groups}] of pages){
  const positions=new Float32Array(count*3),uvs=new Float32Array(count*2),normals=new Int8Array(count*3),indices=new (count<=65536?Uint16Array:Uint32Array)(count/4*6),colorCompact=groups.every(({e})=>e.slice(2).every(exactByte)),layerCompact=groups.every(({e})=>Number.isInteger(Math.fround(e[1]))&&Math.fround(e[1])<=65535),colors=new (colorCompact?Uint8Array:Float32Array)(count*3),layers=new (layerCompact?(groups.every(({e})=>Math.fround(e[1])<=255)?Uint8Array:Uint16Array):Float32Array)(count);let i=0,ix=0;
  for(const {list,e,t} of groups){const face=list[0].face,axis=face>>1,u=(axis+1)%3,v=(axis+2)%3,ua=[2,2,0,0,0,0][face],us=[-1,1,1,1,1,-1][face],va=[1,1,2,2,1,1][face],vs=[1,1,-1,1,1,1][face],rev=face%2,cr=colorCompact?Math.round(Math.fround(e[2])*255):e[2],cg=colorCompact?Math.round(Math.fround(e[3])*255):e[3],cb=colorCompact?Math.round(Math.fround(e[4])*255):e[4],layer=Math.fround(e[1]),transform=t&&!(t[0]===1&&t[1]===0&&t[2]===0&&t[3]===1&&t[4]===0&&t[5]===0);
   for(const r of list){const su=Math.floor(us*(ua===axis?r.depth:ua===u?r.u:r.v)+.5),sv=Math.floor(vs*(va===axis?r.depth:va===u?r.u:r.v)+.5);indices[ix++]=i;indices[ix++]=i+(rev?2:1);indices[ix++]=i+(rev?1:2);indices[ix++]=i;indices[ix++]=i+(rev?3:2);indices[ix++]=i+(rev?2:3);
    for(let k=0;k<4;k++,i++){const a=k===1||k===2?r.u+r.w:r.u,b=k>=2?r.v+r.h:r.v,j=i*3;positions[j+axis]=r.depth-origin[axis];positions[j+u]=a-origin[u];positions[j+v]=b-origin[v];normals[j+axis]=rev?-127:127;const s=Math.fround(us*(ua===axis?r.depth:ua===u?a:b)+.5-su),q=Math.fround(vs*(va===axis?r.depth:va===u?a:b)+.5-sv);uvs[i*2]=transform?t[0]*s+t[1]*q+t[4]:s;uvs[i*2+1]=transform?t[2]*s+t[3]*q+t[5]:q;colors[j]=cr;colors[j+1]=cg;colors[j+2]=cb;layers[i]=layer;}
   }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',exactCompactAttribute('position',positions,3));g.setAttribute('normal',new THREE.BufferAttribute(normals,3,true));g.setAttribute('uv',exactCompactAttribute('uv',uvs,2));g.setAttribute('color',new THREE.BufferAttribute(colors,3,colorCompact));g.setAttribute('textureLayer',new THREE.BufferAttribute(layers,1));g.setIndex(new THREE.BufferAttribute(indices,1));g.computeBoundingSphere();g.computeBoundingBox();out.push(describe(g,page,origin,false));
 }
 return out;
 }catch{return null;}
}

// Mixed residual rendering remains on the established legacy path until profiled.
export function nativeImportPolicy(palette,eligible){return palette.every(name=>eligible.has(name))?'native-eligible':'mixed-legacy';}
