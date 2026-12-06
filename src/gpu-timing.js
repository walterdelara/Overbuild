// Optional asynchronous WebGL2 GPU timing. Never wait for the GPU, and never
// retain unbounded queries. CPU submission time remains a separate metric.
export class GpuTiming {
 constructor(gl){this.gl=gl;this.ext=gl.getExtension?.('EXT_disjoint_timer_query_webgl2')||null;this.pending=[];this.active=null;this.samples=[];this.frame=0;}
 reset(){for(const q of this.pending)this.gl.deleteQuery(q);this.pending=[];this.samples=[];this.frame=0;}
 poll(){if(!this.ext||this.gl.isContextLost?.())return;const gl=this.gl,e=this.ext;
  if(gl.getParameter(e.GPU_DISJOINT_EXT)){for(const q of this.pending)gl.deleteQuery(q);this.pending=[];this.samples=[];return;}
  while(this.pending.length&&gl.getQueryParameter(this.pending[0],gl.QUERY_RESULT_AVAILABLE)){const q=this.pending.shift(),ms=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;gl.deleteQuery(q);if(Number.isFinite(ms)&&ms>=0){this.samples.push(ms);if(this.samples.length>30)this.samples.shift();}}
 }
 begin(){if(!this.ext||this.active||this.gl.isContextLost?.())return;this.poll();if(++this.frame%4||this.pending.length>=4)return;const q=this.gl.createQuery();if(!q)return;this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT,q);this.active=q;}
 end(){if(!this.active)return;const q=this.active;this.active=null;if(this.gl.isContextLost?.())return;this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);this.pending.push(q);}
 stats(){this.poll();const a=[...this.samples].sort((x,y)=>x-y);return {gpuTimingSupported:!!this.ext,gpuFrameSamples:a.length,gpuFrameMs:this.samples.at(-1)??null,gpuFrameP95Ms:a.length?a[Math.ceil(a.length*.95)-1]:null};}
}
