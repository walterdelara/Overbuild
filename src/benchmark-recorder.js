// Bounded, local-only diagnostic history. Never changes rendering or cache policy.
export const BENCHMARK_KEY='overbuild-benchmark-v1';
export function cacheCondition(s={}){
 if(s.renderReadyStatus==='hit')return `${s.renderReadyMode||'unknown'}-ready-hit`;
 if(s.mixedModelCacheStatus==='hit')return 'mixed-model-hit';
 if(s.meshCacheStatus==='hit'||s.overviewDiskStatus==='hit'||s.mixedModelCacheHits>0)return 'partial-hit';
 if(s.overviewDiskStatus==='stored'||s.meshCacheStatus==='stored')return 'cold/miss';
 return 'unknown';
}
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const copy=v=>JSON.parse(JSON.stringify(v));
export function distribution(values){const a=values.filter(finite).sort((a,b)=>a-b);if(!a.length)return {samples:0,min:null,median:null,max:null,p95:null,p99:null};const n=a.length;return {samples:n,min:a[0],median:(a[Math.floor((n-1)/2)]+a[Math.floor(n/2)])/2,max:a[n-1],p95:a[Math.ceil(n*.95)-1],p99:a[Math.ceil(n*.99)-1]};}
export function frameSummary(values){const a=values.filter(v=>finite(v)&&v>0).sort((a,b)=>a-b),n=a.length;return {...distribution(a),fps:n?1000*n/a.reduce((s,v)=>s+v,0):null,onePercentLowFPS:n?1000/(a.slice(-Math.ceil(n*.01)).reduce((s,v)=>s+v,0)/Math.ceil(n*.01)):null};}
const round=v=>finite(v)?Math.round(v*10)/10:null;
export class BenchmarkRecorder{
 constructor({storage,limit=100,version='phase26',table=()=>{}}={}){this.storage=storage;this.limit=limit;this.version=version;this.table=table;this.rows=[];this.active=null;this.pending=null;this.sequence=0;this.storageStatus='memory-only';try{const data=JSON.parse(storage?.getItem(BENCHMARK_KEY)||'[]');if(Array.isArray(data))this.rows=data.filter(r=>r&&typeof r.file==='string'&&r.stages&&typeof r.stages==='object').slice(-limit);}catch{} const used=new Set();this.sequence=this.rows.reduce((max,r)=>Number.isSafeInteger(r.id)&&r.id>max?r.id:max,0);for(const r of this.rows){if(!Number.isSafeInteger(r.id)||r.id<=0||used.has(r.id))r.id=++this.sequence;used.add(r.id);} }
 begin(file,bytes=null){this.finish();this.pending={id:++this.sequence,file:String(file),fileBytes:bytes,version:this.version,at:new Date().toISOString()};return this.pending.id;}
 abandon(){this.pending=null;}
 commit(stages,meta={},id=this.pending?.id){if(!this.pending||id!==this.pending.id)return false;const row={...this.pending,stages:copy(stages),meta:copy(meta),diagnostics:{},frames:frameSummary([]),events:{selection:0,edit:0,contextLost:0}};this.pending=null;this.rows.push(row);this.rows=this.rows.slice(-this.limit);this.active={row,source:stages,samples:[],categories:{},dirty:true,signature:''};return true;}
 sample(ms,category='navigation'){if(!this.active||!finite(ms)||ms<=0)return;const a=this.active.samples;a.push(ms);if(a.length>600)a.shift();const key=['navigation','calibration','layer','import','uncalibrated'].includes(category)?category:'uncalibrated';const bucket=this.active.categories[key]??=[];bucket.push(ms);if(bucket.length>600)bucket.shift();this.active.dirty=true;}
 event(name){if(this.active&&Object.hasOwn(this.active.row.events,name)){this.active.row.events[name]++;this.active.dirty=true;}}
 update(snapshot){const a=this.active;if(!a)return;const signature=JSON.stringify(a.source);if(signature!==a.signature){a.row.stages=copy(a.source);a.signature=signature;a.dirty=true;a.print=true;}if(snapshot){const sig=JSON.stringify(snapshot);if(sig!==a.snapshotSignature){a.snapshotSignature=sig;a.row.diagnostics=copy(snapshot);a.dirty=true;}}if(a.dirty){a.row.frames=frameSummary(a.samples);a.row.frameCategories=Object.fromEntries(Object.entries(a.categories).map(([k,v])=>[k,frameSummary(v)]));}if(a.dirty){this.persist();a.dirty=false;}if(a.print){a.print=false;this.report();}}
 finish(snapshot){this.update(snapshot);this.active=null;}
 persist(){try{if(!this.storage)return;this.storage.setItem(BENCHMARK_KEY,JSON.stringify(this.rows));this.storageStatus='stored';}catch{this.storageStatus='memory-only';}}
 report(){const rows=this.rows.map(r=>({version:r.version,file:r.file,cache:cacheCondition(r.stages),importMs:round(r.stages.firstGeometryCommitMs),firstChunkMs:round(r.stages.firstChunkRenderMs),geometryMs:round(r.stages.geometryBuildMs),fps:round(r.frames?.fps),low1FPS:round(r.frames?.onePercentLowFPS),p95Ms:round(r.frames?.p95),p99Ms:round(r.frames?.p99),draws:r.diagnostics?.drawCalls??null,triangles:r.diagnostics?.triangles??null,layerP95Ms:round(r.diagnostics?.layerP95Ms),mixedHits:r.stages.mixedModelCacheHits??null,navFPS:round(r.frameCategories?.navigation?.fps),navSamples:r.frameCategories?.navigation?.samples??null,calibration:r.diagnostics?.rendererCalibration??null}));this.table(rows);return rows;}
 summary(){const groups=new Map();for(const r of this.rows){const cache=cacheCondition(r.stages),key=JSON.stringify([r.version,r.file,cache]);if(!groups.has(key))groups.set(key,{version:r.version,file:r.file,cache,values:[]});groups.get(key).values.push(r.stages.firstGeometryCommitMs);}const result=[...groups.values()].map(({values,...g})=>({...g,...distribution(values)}));this.table(result);return result;}
 goals(){const rows=this.summary().map(g=>{const matching=this.rows.filter(r=>r.file===g.file&&r.version===g.version&&cacheCondition(r.stages)===g.cache),policies=new Set(matching.map(r=>r.stages.nativeEligibility?.policy));const policy=policies.size===1?[...policies][0]:null;const targetMs=policy==='native-eligible'?(g.cache==='cold/miss'?3000: g.cache.endsWith('-ready-hit')?1000:null):policy==='mixed-legacy'?(g.cache==='cold/miss'?2500:g.cache==='mixed-model-hit'?1000:null):null;return {...g,targetMs,status:targetMs===null?'not evaluated':g.samples<5?'need more samples':g.median<=targetMs?'median meets target':'above target'};});this.table(rows);return rows;}
 data(){return copy({storageStatus:this.storageStatus,records:this.rows});}
 clear(){this.rows=[];this.active=null;this.pending=null;this.persist();}
}
