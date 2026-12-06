import * as THREE from 'three';
import {gpuProfileKey,readGpuProfile,writeGpuProfile,profileChoice} from './gpu-profile.js';
import {exactCompactAttribute} from './model-array.js';
export const geometryBytes=g=>Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0)+(g.index?.array.byteLength||0);
// Reconstruct the exact same rectangle corners, UVs, tint, layer and winding.
export function indexedFromQuad(g){
 const n=g.instanceCount, count=n*4, pos=new Float32Array(count*3),norm=new Float32Array(count*3),uv=new Float32Array(count*2),col=new Float32Array(count*3),layer=new Float32Array(count),idx=new (count<=65536?Uint16Array:Uint32Array)(n*6);
 const a=g.attributes;
 for(let i=0;i<n;i++){
  const j=i*3,k=i*2,l=i*4,normal=a.normal.array.subarray(j,j+3),axis=normal.findIndex(x=>x!==0),u=(axis+1)%3,v=(axis+2)%3,negative=normal[axis]<0;
  for(let c=0;c<4;c++){
   const x=+(c===1||c===2),y=+(c>=2),p=(l+c)*3,t=(l+c)*2;
   for(let d=0;d<3;d++){pos[p+d]=(a.qOrigin.array[j+d]+(d===u?x*a.qSize.array[k]:d===v?y*a.qSize.array[k+1]:0))*.5;norm[p+d]=normal[d]/127;col[p+d]=a.color.array[j+d];}
   for(let d=0;d<2;d++)uv[t+d]=a.qUvStart.array[k+d]+x*a.qUvDelta.array[l+d]+y*a.qUvDelta.array[l+2+d];
   layer[l+c]=a.textureLayer.array[i];
  }
  const pattern=negative?[0,2,1,0,3,2]:[0,1,2,0,2,3];for(let c=0;c<6;c++)idx[i*6+c]=l+pattern[c];
 }
 const out=new THREE.BufferGeometry();for(const [name,arr,size] of [['position',pos,3],['normal',norm,3],['uv',uv,2],['color',col,3],['textureLayer',layer,1]])out.setAttribute(name,exactCompactAttribute(name,arr,size));out.setIndex(new THREE.BufferAttribute(idx,1));out.boundingBox=g.boundingBox.clone();out.boundingSphere=g.boundingSphere.clone();return out;
}
export function chooseRenderer(compact,indexed){const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];return compact.length>=5&&indexed.length>=5&&median(indexed)<median(compact)*.9?'indexed':'compact';}
// Alternate identical full scene renders; never wait synchronously on the GPU.
export class RendererCalibration{
 constructor(gl,limit=96*1024*1024,storage=null){this.gl=gl;this.ext=gl.getExtension?.('EXT_disjoint_timer_query_webgl2');this.limit=limit;this.status=this.ext?'waiting':'unsupported';this.choice='compact';this.samples={compact:[],indexed:[]};this.entries=[];this.key=null;this.query=null;this.step=0;this.bytes=0;this.polls=0;this.needsRender=true;this.storage=storage;this.profileKey=gpuProfileKey(gl);this.profileSource='none';const saved=readGpuProfile(storage,this.profileKey);if(saved){this.choice=saved.choice;this.samples={compact:saved.compact,indexed:saved.indexed};this.status='complete';this.profileSource='stored';}}
 resetScene(){if(this.status==='complete')return;this.cancel();}
 cancel(status='waiting'){if(this.query)this.gl.deleteQuery(this.query);this.query=null;for(const e of this.entries)e.indexed?.dispose();this.entries=[];this.bytes=0;this.key=null;this.step=0;this.polls=0;this.needsRender=true;this.samples={compact:[],indexed:[]};this.status=this.ext?status:'unsupported';}
 prepare(meshes,key){if(!this.ext||this.status==='complete'||this.status==='budget'||this.status==='unsupported'||this.status==='timeout')return false;if(this.key!==key){this.cancel();this.key=key;this.entries=meshes.filter(m=>m.userData.quadInstances&&m.userData.indexedMaterial).map(m=>({m,compact:m.geometry,material:m.material,indexed:null}));if(!this.entries.length){this.cancel('waiting');return false;}const minimum=this.entries.reduce((n,e)=>n+e.compact.instanceCount* (4*(6+3+4+3+1)+12),0);if(minimum>this.limit){this.cancel('budget');return false;}this.status='preparing';}
 if(this.status==='preparing'){const e=this.entries.find(e=>!e.indexed);if(e){e.indexed=indexedFromQuad(e.compact);this.bytes+=geometryBytes(e.indexed);if(this.bytes>this.limit){this.cancel('budget');return false;}return true;}this.status='measuring';}return true;}
 frame(render){if(this.status==='preparing'){if(this.needsRender){this.needsRender=false;render();}return true;}if(this.status!=='measuring'){render();return false;}const gl=this.gl,ext=this.ext;if(gl.isContextLost?.()||gl.getParameter(ext.GPU_DISJOINT_EXT)){this.cancel();render();return false;}
 if(this.query){if(!gl.getQueryParameter(this.query,gl.QUERY_RESULT_AVAILABLE)){if(++this.polls>90){this.cancel('timeout');render();return false;}return true;}const ms=gl.getQueryParameter(this.query,gl.QUERY_RESULT)/1e6;gl.deleteQuery(this.query);this.query=null;this.polls=0;if(this.step>4&&Number.isFinite(ms)&&ms>0)this.samples[this.path].push(ms);if(this.step>=14){const choice=profileChoice(this.samples.compact,this.samples.indexed);if(!choice){this.cancel('waiting');render();return false;}this.choice=choice;for(const e of this.entries){if(this.choice==='indexed'){e.m.geometry=e.indexed;e.m.material=e.m.userData.indexedMaterial;e.m.userData.greedyBufferBytes=geometryBytes(e.indexed);e.m.userData.quadInstances=0;e.m.userData.calibratedIndexed=true;e.compact.dispose();}else e.indexed.dispose();}this.entries=[];this.bytes=0;this.status='complete';this.profileSource=writeGpuProfile(this.storage,this.profileKey,this.samples)?'measured-stored':'measured-session';render();return false;}}
 this.query=gl.createQuery();if(!this.query){this.cancel('unsupported');render();return false;}this.path=this.step%2?'indexed':'compact';this.step++;const indexed=this.path==='indexed';if(indexed)for(const e of this.entries){e.m.geometry=e.indexed;e.m.material=e.m.userData.indexedMaterial;}try{gl.beginQuery(ext.TIME_ELAPSED_EXT,this.query);try{render();}finally{gl.endQuery(ext.TIME_ELAPSED_EXT);}}finally{if(indexed)for(const e of this.entries){e.m.geometry=e.compact;e.m.material=e.material;}}return true;}
 stats(){return {rendererCalibration:this.status,gpuProfileSource:this.profileSource,gpuProfileIdentified:!!this.profileKey,selectedGeometryPath:this.choice,calibrationCompactMs:[...this.samples.compact],calibrationIndexedMs:[...this.samples.indexed],calibrationTemporaryBytes:this.bytes};}
}
