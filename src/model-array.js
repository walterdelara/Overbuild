import * as THREE from 'three';
// Convert a model's material groups to a small number of shared texture pages,
// retaining exact positions, normals, UVs and triangle winding. Each result
// remains instanced, so a frequently repeated block still costs one matrix.
export class ModelArrayCache{
 constructor(batcher){this.batcher=batcher;this.cache=new Map();this.shared=new Map();}
 parts(source,material){
  if(!source.index||!source.attributes.position||!source.attributes.normal||!source.attributes.uv||source.drawRange.start!==0||source.drawRange.count<source.index.count||Object.keys(source.morphAttributes).length)return null;
  const materials=Array.isArray(material)?material:[material],key=materials.map(m=>m?.uuid).join(',')+'|'+Number(Array.isArray(material));
  let variants=this.cache.get(source);if(!variants)this.cache.set(source,variants=new Map());if(variants.has(key))return variants.get(key);
  const groups=Array.isArray(material)?source.groups:[{start:0,count:source.index.count,materialIndex:0}],resolved=[];
  for(const g of groups){const m=materials[g.materialIndex];if(!m||g.start%3||g.count%3||g.start<0||g.start+g.count>source.index.count){variants.set(key,null);return null;}if(!m.visible||!g.count)continue;const entry=this.batcher.register(m);if(!entry){variants.set(key,null);return null;}resolved.push({g,entry});}
  const pages=new Map(),{position:p,normal:n,uv}=source.attributes;
  for(const {g,entry} of resolved){let b=pages.get(entry.page);if(!b){b={position:[],normal:[],uv:[],color:[],textureLayer:[],index:[],remaps:new Map()};pages.set(entry.page,b);}let remap=b.remaps.get(entry);if(!remap)b.remaps.set(entry,remap=new Map());for(let k=g.start;k<g.start+g.count;k++){const old=source.index.getX(k);let i=remap.get(old);if(i===undefined){i=b.position.length/3;remap.set(old,i);b.position.push(p.getX(old),p.getY(old),p.getZ(old));b.normal.push(n.getX(old),n.getY(old),n.getZ(old));b.uv.push(uv.getX(old),uv.getY(old));b.color.push(entry.color.r,entry.color.g,entry.color.b);b.textureLayer.push(entry.layer);}b.index.push(i);}}
  const result=[];for(const [page,b] of pages){const g=new THREE.BufferGeometry();for(const [attr,size] of [['position',3],['normal',3],['uv',2],['color',3],['textureLayer',1]])g.setAttribute(attr,new THREE.Float32BufferAttribute(b[attr],size));g.setIndex(b.index);g.computeBoundingSphere();result.push({geometry:this.intern(g,page.material),material:page.material});}
  variants.set(key,result);return result;
 }
 // Share byte-identical templates even when distinct Minecraft states produced them.
 intern(g,material){const arrays=[...Object.values(g.attributes).map(a=>a.array),g.index.array];let hash=2166136261;for(const array of arrays){const bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);for(const v of bytes)hash=Math.imul(hash^v,16777619);hash=Math.imul(hash^bytes.length,16777619);}const key=material.uuid+'|'+(hash>>>0);let list=this.shared.get(key);if(!list)this.shared.set(key,list=[]);for(const old of list){const oldArrays=[...Object.values(old.attributes).map(a=>a.array),old.index.array];if(arrays.length===oldArrays.length&&arrays.every((a,i)=>a.constructor===oldArrays[i].constructor&&a.length===oldArrays[i].length&&a.every((v,j)=>v===oldArrays[i][j]))){g.dispose();return old;}}list.push(g);return g;}
 clear(){for(const list of this.shared.values())for(const g of list)g.dispose();this.shared.clear();this.cache.clear();}
}
// Additional expanded model buffers have an independent global ceiling. A
// model which would exceed it remains instanced with its shared texture page.
export class ModelMergeBudget{
 constructor(limit=64*1024*1024){this.limit=limit;this.used=0;}
 reserve(bytes){if(!Number.isSafeInteger(bytes)||bytes<0||this.used+bytes>this.limit)return false;this.used+=bytes;return true;}
 release(bytes){this.used=Math.max(0,this.used-bytes);}
}
const attrs=[['position',3],['normal',3],['uv',2],['color',3],['textureLayer',1]];
function cost(m){return {vertices:m.geometry.attributes.position.count*m.count,indices:m.geometry.index.count*m.count,instances:m.count};}
function add(a,b){return {vertices:a.vertices+b.vertices,indices:a.indices+b.indices,instances:a.instances+b.instances};}
const empty=()=>({vertices:0,indices:0,instances:0});
// Lower bound: half-float positions and UVs, byte normals/colors/layers.
function minimumBytes(c){return c.vertices*17+c.indices*(c.vertices<=65536?2:4)+c.instances*12;}
// All half-block coordinates in this range are exactly representable in binary16.
const halfBlockBits=Uint16Array.from({length:4097},(_,i)=>THREE.DataUtils.toHalfFloat((i-2048)/2));
export function exactCompactAttribute(name,array,size){
 const normalized=name==='normal'||name==='color';
 const Type=name==='normal'?Int8Array:Uint8Array,scale=name==='normal'?127:255;
 if(normalized){const out=new Type(array.length);for(let i=0;i<array.length;i++){const v=array[i],q=Math.round(v*scale);if(!Number.isFinite(v)||q<(name==='normal'?-127:0)||q>scale||Math.fround(q/scale)!==v)return new THREE.BufferAttribute(array,size);out[i]=q;}return new THREE.BufferAttribute(out,size,true);}
 if(name==='textureLayer'){let max=0;for(const v of array){if(!Number.isInteger(v)||v<0||v>65535)return new THREE.BufferAttribute(array,size);max=Math.max(max,v);}return new THREE.BufferAttribute(max<=255?new Uint8Array(array):new Uint16Array(array),size);}
 if(name==='position'||name==='uv'){const out=new Uint16Array(array.length);for(let i=0;i<array.length;i++){const v=array[i],k=v*2; if(Number.isInteger(k)&&k>=-2048&&k<=2048){out[i]=halfBlockBits[k+2048];continue;}if(!Number.isFinite(v)||Math.abs(v)>65504)return new THREE.BufferAttribute(array,size);const h=THREE.DataUtils.toHalfFloat(v);if(THREE.DataUtils.fromHalfFloat(h)!==v)return new THREE.BufferAttribute(array,size);out[i]=h;}return new THREE.Float16BufferAttribute(out,size);}
 return new THREE.BufferAttribute(array,size);
}
function mergedBytes(mesh){const g=mesh.geometry;return Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0)+g.index.array.byteLength+mesh.userData.triangleEnds.byteLength+mesh.userData.triangleBlocks.length*8;}
// Merge identical templates with a single instance matrix buffer; this costs
// no expanded vertices and retains exact block selection. Only fresh, default
// local-transform meshes from buildChunk are eligible.
export function shareModelInstances(meshes){
 const buckets=new Map(),removed=new Set(),combined=[];
 for(const m of meshes){if(!m.isInstancedMesh||!m.userData.modelArray||m.parent||m.instanceColor||m.morphTexture||!m.count||m.userData.blocks?.length!==m.count||m.position.lengthSq()!==0||m.quaternion.x!==0||m.quaternion.y!==0||m.quaternion.z!==0||m.quaternion.w!==1||m.scale.x!==1||m.scale.y!==1||m.scale.z!==1)continue;const key=m.geometry.uuid+'|'+m.material.uuid+'|'+Number(!!m.userData.ghost);let list=buckets.get(key);if(!list)buckets.set(key,list=[]);list.push(m);}
 for(const list of buckets.values()){if(list.length<2)continue;const total=list.reduce((n,m)=>n+m.count,0),first=list[0],out=new THREE.InstancedMesh(first.geometry,first.material,total);out.userData.modelArray=true;out.userData.ghost=first.userData.ghost;out.userData.blocks=[];let offset=0;for(const m of list){out.instanceMatrix.array.set(m.instanceMatrix.array.subarray(0,m.count*16),offset*16);for(const b of m.userData.blocks)out.userData.blocks.push(b);offset+=m.count;removed.add(m);}out.instanceMatrix.needsUpdate=true;out.computeBoundingSphere();combined.push(out);}
 for(const m of removed)m.dispose();return [...meshes.filter(m=>!removed.has(m)),...combined];
}
// Fresh model transforms contain only translation and diagonal scale. Store six
// Float32 values rather than sixteen, expanding only surviving instanced meshes.
export function stageModelInstances(geometry,material,parts,blocks,ghost,modelArray){
 const array=new Float32Array(parts.length*6);
 for(let i=0;i<parts.length;i++){const {b,part:p}=parts[i],o=i*6;array[o]=b.x+p.x;array[o+1]=b.y+p.y;array[o+2]=b.z+p.z;array[o+3]=p.w;array[o+4]=p.h;array[o+5]=p.d;}
 return stagedRecord(geometry,material,array,blocks,ghost,modelArray);
}
function stagedRecord(geometry,material,array,blocks,ghost,modelArray){return {geometry,material,count:blocks.length,transforms:array,userData:{blocks,ghost,modelArray},isInstancedMesh:true,staged:true,getMatrixAt(i,m){const o=i*6;const x=array[o+3],y=array[o+4],z=array[o+5];return m.set(x,0*y,0*z,array[o],0*x,y,0*z,array[o+1],0*x,0*y,z,array[o+2],0,0,0,1);},dispose(){}};}
function materializeStaged(m){if(!m.staged)return m;const out=new THREE.InstancedMesh(m.geometry,m.material,m.count),matrix=new THREE.Matrix4();for(let i=0;i<m.count;i++){m.getMatrixAt(i,matrix);out.setMatrixAt(i,matrix);}Object.assign(out.userData,m.userData);out.instanceMatrix.needsUpdate=true;out.computeBoundingSphere();return out;}
function shareStagedTemplates(meshes){const buckets=new Map(),removed=new Set(),combined=[];
 for(const m of meshes){if(!m.staged||!m.userData.modelArray||!m.count)continue;const key=m.geometry.uuid+'|'+m.material.uuid+'|'+Number(!!m.userData.ghost);let list=buckets.get(key);if(!list)buckets.set(key,list=[]);list.push(m);}
 for(const list of buckets.values()){if(list.length<2)continue;const first=list[0],total=list.reduce((n,m)=>n+m.count,0),array=new Float32Array(total*6),blocks=[];let offset=0;for(const m of list){array.set(m.transforms,offset*6);for(const b of m.userData.blocks)blocks.push(b);offset+=m.count;removed.add(m);}combined.push(stagedRecord(first.geometry,first.material,array,blocks,first.userData.ghost,true));}
 return [...meshes.filter(m=>!removed.has(m)),...combined];
}
export function consolidateStagedModels(meshes,budget,options={}){
 const shared=options.shareTemplates?shareStagedTemplates(meshes):meshes;
 return mergeModelInstances(shared,budget,{...options,shareTemplates:false}).map(materializeStaged);
}
// Merge only small, compatible models within the existing spatial upload batch.
// Preserve original block identity by recording the triangle range of each
// instance. Keep large repeated meshes instanced to avoid geometry expansion.
export function mergeModelInstances(meshes,budget,{maxMeshVertices=16384,maxVertices=65536,shareTemplates=false,fastTranslation=true,modelCache=null,analysis=null}={}){
 if(shareTemplates)meshes=shareModelInstances(meshes);
 const buckets=new Map(),removed=new Set(),combined=[];
 const tally=(key,n=1)=>{if(analysis)analysis[key]=(analysis[key]||0)+n;};
 tally('spatialBatches');tally('inputAfterSharing',meshes.length);
 for(const m of meshes){const reason=!m.userData.modelArray?'notArrayModel':!m.isInstancedMesh?'notInstanced':!m.geometry.index?'notIndexed':!m.count?'empty':cost(m).vertices>maxMeshVertices?'vertexLimit':null;if(reason){tally(reason);continue;}tally('eligible');const list=buckets.get(m.material)||[];list.push(m);buckets.set(m.material,list);}
 function flush(list,total){if(list.length<2){tally('singletonGroups');modelCache?.skip();return;}if(budget.used+minimumBytes(total)>budget.limit){tally('minimumBudgetRejectedGroups');tally('budgetRejectedMeshes',list.length);modelCache?.skip();return;}let out;try{out=modelCache?.restore(list)||merge(list,total,fastTranslation);}catch(e){tally('mergeErrors');modelCache?.skip();return;}const actual=mergedBytes(out);if(!budget.reserve(actual)){tally('actualBudgetRejectedGroups');tally('budgetRejectedMeshes',list.length);out.geometry.dispose();modelCache?.skip();return;}tally('mergedGroups');tally('mergedInputMeshes',list.length);modelCache?.capture(list,out);out.userData.consolidatedBytes=actual;combined.push(out);for(const m of list)removed.add(m);}
 tally('materialBuckets',buckets.size);for(const list of buckets.values()){list.sort((a,b)=>cost(a).vertices-cost(b).vertices);let pending=[],total=empty();for(const m of list){const c=cost(m);if(total.vertices+c.vertices>maxVertices){tally('vertexCapacitySplits');flush(pending,total);pending=[];total=empty();}pending.push(m);total=add(total,c);}flush(pending,total);}
 for(const m of removed)m.dispose();return [...meshes.filter(m=>!removed.has(m)),...combined];
}
function merge(list,total,fastTranslation){
 const arrays=Object.fromEntries(attrs.map(([a,n])=>[a,new Float32Array(total.vertices*n)])),indices=new (total.vertices<=65536?Uint16Array:Uint32Array)(total.indices),ends=new Uint32Array(total.instances),blocks=[];
 const matrix=new THREE.Matrix4(),normalMatrix=new THREE.Matrix3(),p=new THREE.Vector3(),n=new THREE.Vector3(),origin=new THREE.Vector3(),normalTemplates=new Map();list[0].getMatrixAt(0,matrix);origin.setFromMatrixPosition(matrix);let offset=0,ix=0,instance=0;
 for(const m of list){const g=m.geometry,a=g.attributes;for(let i=0;i<m.count;i++){const t=m.staged?m.transforms:null,o=i*6;const simple=t&&t[o+3]===1&&t[o+4]===1&&t[o+5]===1;if(!simple||!fastTranslation)m.getMatrixAt(i,matrix);const e=matrix.elements,translation=fastTranslation&&(simple||(!t&&e[0]===1&&e[5]===1&&e[10]===1&&e[15]===1&&e[1]===0&&e[2]===0&&e[3]===0&&e[4]===0&&e[6]===0&&e[7]===0&&e[8]===0&&e[9]===0&&e[11]===0))&&!a.position.normalized&&!a.normal.normalized&&a.position.array instanceof Float32Array&&a.normal.array instanceof Float32Array;
 if(translation){const pa=a.position.array,na=a.normal.array,base=offset*3;
 // The normal transform is identical for every translation of a template.
 // Cache only within this merge, so template mutation cannot stale the result.
 let normals=normalTemplates.get(a.normal);if(!normals){normals=new Float32Array(na.length);for(let v=0;v<na.length;v+=3){const x=na[v],y=na[v+1],z=na[v+2],inv=1/(Math.sqrt(x*x+y*y+z*z)||1);normals[v]=x*inv;normals[v+1]=y*inv;normals[v+2]=z*inv;}normalTemplates.set(a.normal,normals);}
 const dst=arrays.position,tx=t?t[o]:e[12],ty=t?t[o+1]:e[13],tz=t?t[o+2]:e[14],ox=origin.x,oy=origin.y,oz=origin.z;
 for(let v=0;v<pa.length;v+=3){dst[base+v]=(pa[v]+tx)-ox;dst[base+v+1]=(pa[v+1]+ty)-oy;dst[base+v+2]=(pa[v+2]+tz)-oz;}arrays.normal.set(normals,base);}
 else{if(simple&&fastTranslation)m.getMatrixAt(i,matrix);if(matrix.determinant()<=0)throw Error('Unsupported instance transform');normalMatrix.getNormalMatrix(matrix);for(let v=0;v<a.position.count;v++){p.fromBufferAttribute(a.position,v).applyMatrix4(matrix).sub(origin);n.fromBufferAttribute(a.normal,v).applyMatrix3(normalMatrix).normalize();p.toArray(arrays.position,(offset+v)*3);n.toArray(arrays.normal,(offset+v)*3);}}arrays.uv.set(a.uv.array,offset*2);arrays.color.set(a.color.array,offset*3);arrays.textureLayer.set(a.textureLayer.array,offset);for(let j=0;j<g.index.count;j++)indices[ix++]=offset+g.index.getX(j);offset+=a.position.count;ends[instance++]=ix/3;blocks.push(m.userData.blocks[i]);}}
 const g=new THREE.BufferGeometry();for(const [a,n] of attrs)g.setAttribute(a,exactCompactAttribute(a,arrays[a],n));g.setIndex(new THREE.BufferAttribute(indices,1));g.computeBoundingSphere();const m=new THREE.Mesh(g,list[0].material);m.position.copy(origin);m.userData.ownedGeometry=true;m.userData.modelArray=true;m.userData.triangleEnds=ends;m.userData.triangleBlocks=blocks;return m;
}
export function modelBlockAt(mesh,faceIndex){const ends=mesh.userData.triangleEnds;if(!ends||!Number.isInteger(faceIndex)||faceIndex<0||faceIndex>=ends[ends.length-1])return undefined;let lo=0,hi=ends.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(faceIndex<ends[mid])hi=mid;else lo=mid+1;}return mesh.userData.triangleBlocks[lo];}
