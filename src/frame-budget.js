// Keep CPU preparation out of the remaining interactive frame budget. A single
// indivisible geometry operation can still exceed this budget; callers yield
// between operations, rather than shrinking render batches and adding draws.
export function preparationBudget(submitMs,moving=false){
 const submit=Number.isFinite(submitMs)?Math.max(0,submitMs):0;
 return Math.max(1,Math.min(moving?2:6,16.67-submit-3));
}
// Coalesce timing samples into a bounded diagnostic history; do not count long
// gaps when the on-demand renderer is idle as slow frames.
export class FrameHistory{
 constructor(limit=120){this.limit=limit;this.samples=[];this.ratios=[];this.previous=null;}
 add(ms){if(Number.isFinite(ms)&&ms>0&&ms<250){this.samples.push(ms);if(this.samples.length>this.limit)this.samples.shift();}}
 reset(){this.samples=[];this.ratios=[];this.previous=null;}
 observe(now,active,ratio){if(!active||!Number.isFinite(now)){this.previous=null;return null;}const ms=this.previous===null?null:now-this.previous;this.previous=now;if(ms===null||ms<=0)return null;this.samples.push(ms);this.ratios.push(ratio);if(this.samples.length>this.limit)this.samples.shift();if(this.ratios.length>this.limit)this.ratios.shift();return ms;}
 meanFPS(){return this.samples.length?Math.round(1000*this.samples.length/this.samples.reduce((a,b)=>a+b,0)):null;}
 resolutionStats(){const a=this.ratios.filter(Number.isFinite);return {samplePixelRatioMin:a.length?Math.min(...a):null,samplePixelRatioMax:a.length?Math.max(...a):null};}
 stats(){const a=[...this.samples].sort((x,y)=>x-y);return {frameSamples:a.length,frameP95Ms:a.length?a[Math.ceil(a.length*.95)-1]:null,framesOver33Ms:a.filter(v=>v>33.34).length};}
}
