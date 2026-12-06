// Near-first opaque sorting encourages depth rejection. Keep explicit render
// ordering and material locality for equal depth; never reorder transparents.
export function nearFirstOpaque(a,b){return a.groupOrder-b.groupOrder||a.renderOrder-b.renderOrder||a.z-b.z||a.material.id-b.material.id||a.id-b.id;}
export function fullyOpaquePixels(data){if(!data||data.length%4)return false;for(let i=3;i<data.length;i+=4)if(data[i]!==255)return false;return data.length>0;}
export function queryEligible(mesh){const m=mesh.material;return mesh.isMesh&&mesh.visible&&mesh.geometry?.index&&!Array.isArray(m)&&m?.visible&&m.transparent===false&&m.depthTest&&m.depthWrite&&m.colorWrite&&m.depthFunc===3&&!m.stencilWrite&&!m.polygonOffset&&!m.alphaHash&&!m.transmission&&!m.wireframe&&!m.alphaToCoverage;}
// Only reuse zero-sample results for the exact same view AND ordered geometry.
// Query actual draws (not proxies), so no extra depth pass or draw calls.
// A zero-result draw wrote no samples; removing it cannot change later depth.
export class StableOcclusion {
 constructor(gl,{limit=8,maxPending=16,enabled=true}={}){this.gl=gl;this.enabled=enabled;this.limit=limit;this.maxPending=maxPending;this.key=null;this.pending=[];this.known=new Map();this.hooks=[];this.hidden=[];this.supported=typeof gl.createQuery==='function'&&typeof gl.ANY_SAMPLES_PASSED_CONSERVATIVE==='number';this.skipped=0;this.skippedTriangles=0;}
 reset(){for(const {q} of this.pending)this.gl.deleteQuery(q);this.pending=[];this.known.clear();this.key=null;}
 poll(){const gl=this.gl;this.pending=this.pending.filter(({q,id})=>{if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))return true;this.known.set(id,!!gl.getQueryParameter(q,gl.QUERY_RESULT));gl.deleteQuery(q);return false;});}
 prepare(key,meshes){this.skipped=0;this.skippedTriangles=0;if(!this.enabled||!this.supported||this.gl.isContextLost?.()||key===null){if(this.key!==null)this.reset();return;}
  if(key!==this.key){this.reset();this.key=key;return;} // never query first frame of a new view
  this.poll();const gl=this.gl,target=gl.ANY_SAMPLES_PASSED_CONSERVATIVE;let remaining=Math.min(this.limit,this.maxPending-this.pending.length);const pendingIds=new Set(this.pending.map(x=>x.id));
  for(const mesh of meshes){if(!queryEligible(mesh))continue;const triangles=mesh.geometry.index.count/3*(mesh.isInstancedMesh?mesh.count:1);if(this.known.get(mesh.id)===false){mesh.visible=false;this.hidden.push(mesh);this.skipped++;this.skippedTriangles+=triangles;continue;}if(remaining<=0||triangles<1024||this.known.has(mesh.id)||pendingIds.has(mesh.id))continue;remaining--;const before=mesh.onBeforeRender,after=mesh.onAfterRender;let active=null;mesh.onBeforeRender=function(...args){before.apply(this,args);const q=gl.createQuery();if(q){gl.beginQuery(target,q);active=q;}};const self=this;mesh.onAfterRender=function(...args){if(active){gl.endQuery(target);self.pending.push({q:active,id:mesh.id});active=null;}after.apply(this,args);};this.hooks.push(()=>{if(active){gl.endQuery(target);gl.deleteQuery(active);active=null;}mesh.onBeforeRender=before;mesh.onAfterRender=after;});}
 }
 finish(){for(const restore of this.hooks)restore();this.hooks=[];for(const m of this.hidden)m.visible=true;this.hidden=[];}
 stats(){return {occlusionSupported:this.supported,occlusionEnabled:this.enabled,occlusionStableView:this.key!==null,occlusionSkippedMeshes:this.skipped,occlusionSkippedTriangles:this.skippedTriangles,occlusionPendingQueries:this.pending.length};}
}
