import {RowRunCache,surfaceRowKey} from './predictive-layers.js';
import {opaqueCube} from './meshing.js';
// Compact Litematic random-access index. No per-cell objects until a window is requested.
const air = n => /^(minecraft:)?(air|cave_air|void_air)(\[|$)/.test(n);
export function indexLarge(root){
 if(!root.Regions) return indexOther(root);
 const regions=Object.values(root.Regions).map(r=>{
  const size=['x','y','z'].map(k=>Math.abs(r.Size[k]));
  const min=['x','y','z'].map(k=>r.Position[k]+Math.min(0,r.Size[k]+1));
  const count=size.reduce((a,b)=>a*b,1);if(!size.every(n=>Number.isSafeInteger(n)&&n>0)||!Number.isSafeInteger(count)||!min.every(Number.isSafeInteger))throw Error('Invalid region dimensions');
  const palette=r.BlockStatePalette.map(p=>p.Name+(p.Properties?'['+Object.entries(p.Properties).map(([k,v])=>k+'='+v).join(',')+']':''));
  if(!palette.length)throw Error('Empty palette');const bits=Math.max(2,Math.ceil(Math.log2(palette.length))), words=r.BlockStates;
  if(!Number.isSafeInteger(count*bits)||words.length<Math.ceil(count*bits/64))throw Error('Truncated or oversized packed array');
  return {size,min,count,palette,bits,words};
 });if(!regions.length)throw Error('No regions');
 const min=[0,1,2].map(i=>Math.min(...regions.map(r=>r.min[i]))),max=[0,1,2].map(i=>Math.max(...regions.map(r=>r.min[i]+r.size[i]-1)));
 const cells=regions.reduce((a,r)=>a+r.count,0);if(!Number.isSafeInteger(cells))throw Error('Too many cells');return {regions,min,max,cells};
}
export function at(r,x,y,z){if(r.lookup)return r.lookup(x,y,z);const [w,h,d]=r.size;const j=(y-r.min[1])*w*d+(z-r.min[2])*w+x-r.min[0];const bit=j*r.bits,k=Math.floor(bit/64),shift=bit%64;const word=i=>BigInt.asUintN(64,typeof r.words.get==='function'?r.words.get(i):r.words[i]);let v=word(k)>>BigInt(shift);if(shift+r.bits>64)v|=word(k+1)<<BigInt(64-shift);const n=r.palette[Number(v&((1n<<BigInt(r.bits))-1n))];if(n===undefined)throw Error('Invalid palette index');return n;}
export function windowBlocks(index,center,radius=32,layer=null){if(!center.every(Number.isSafeInteger)||!Number.isInteger(radius)||radius<1||radius>48||!(layer===null||Number.isSafeInteger(layer)))throw Error('Invalid window');const min=center.map(v=>v-radius),max=center.map(v=>v+radius-1);if(layer!==null){min[1]=layer;max[1]=layer;}const result=new Map();for(const r of index.regions){const lo=min.map((v,i)=>Math.max(v,r.min[i])),hi=max.map((v,i)=>Math.min(v,r.min[i]+r.size[i]-1));for(let y=lo[1];y<=hi[1];y++)for(let z=lo[2];z<=hi[2];z++)for(let x=lo[0];x<=hi[0];x++){const n=at(r,x,y,z),key=`${x},${y},${z}`;if(!air(n))result.set(key,{x,y,z,name:n});else result.delete(key);}}return [...result.values()];}

// Sponge uses variable-length palette indices. Keep the original byte array and a
// sparse offset table rather than allocating a block object for every cell.
export function indexOther(root){
 const r=root.Schematic||root;
 const size=Array.isArray(r.size)?r.size:[r.Width,r.Height,r.Length];
 const [w,h,d]=size,count=w*h*d,min=[0,0,0];
 if(size.length!==3||!size.every(n=>Number.isSafeInteger(n)&&n>0)||!Number.isSafeInteger(count))throw Error('Invalid structure dimensions');
 const linear=(x,y,z)=>(y*w*d+z*w+x);
 let lookup,scanRow,sparseRows;
 if(Array.isArray(r.palette)&&Array.isArray(r.blocks)){
  const palette=r.palette.map(p=>p.Name+(p.Properties?'['+Object.entries(p.Properties).map(([k,v])=>k+'='+v).join(',')+']':''));const map=new Map();
  for(const b of r.blocks){if(!Array.isArray(b.pos)||b.pos.length!==3||!b.pos.every((v,i)=>Number.isInteger(v)&&v>=0&&v<size[i])||palette[b.state]===undefined)throw Error('Invalid structure block');map.set(linear(...b.pos),palette[b.state]);}
  sparseRows=new Map();for(const [j,n] of map){if(air(n))continue;const row=Math.floor(j/w);let entries=sparseRows.get(row);if(!entries)sparseRows.set(row,entries=[]);entries.push([j%w,n]);}for(const entries of sparseRows.values())entries.sort((a,b)=>a[0]-b[0]);map.clear();
  lookup=(x,y,z)=>{const entries=sparseRows.get(y*d+z);if(!entries)return 'minecraft:air';let lo=0,hi=entries.length;while(lo<hi){const mid=(lo+hi)>>>1;if(entries[mid][0]<x)lo=mid+1;else hi=mid;}return entries[lo]?.[0]===x?entries[lo][1]:'minecraft:air';};
  scanRow=(y,z,push)=>{let x=0;for(const [next,n] of sparseRows.get(y*d+z)||[]){if(next>x)push('minecraft:air',next-x);push(n,1);x=next+1;}if(x<w)push('minecraft:air',w-x);};
 }else if((r.Blocks?.Palette||r.Palette)&&(r.Blocks?.Data||r.BlockData)){
  const data=r.Blocks?.Data||r.BlockData,palette=[];for(const [name,id] of Object.entries(r.Blocks?.Palette||r.Palette)){if(!Number.isInteger(id)||id<0||id>2147483647)throw Error('Invalid palette');palette[id]=name;}
  if(count>data.length)throw Error('Truncated schematic data');const stride=4096, offsets=new Uint32Array(Math.ceil(count/stride));let p=0;
  function read(){let id=0,shift=0,b;do{if(p>=data.length||shift>28)throw Error('Invalid schematic varint');b=data[p++];id+=(b&127)*2**shift;shift+=7;}while(b&128);if(palette[id]===undefined)throw Error('Invalid palette index');return id;}
  for(let j=0;j<count;j++){if(j%stride===0)offsets[j/stride]=p;read();}if(p!==data.length)throw Error('Unexpected trailing schematic block data');
  const cache=new Map();function getPage(k){let page=cache.get(k);if(!page){p=offsets[k];page=new Uint32Array(Math.min(stride,count-k*stride));for(let i=0;i<page.length;i++)page[i]=read();if(cache.size>=64)cache.delete(cache.keys().next().value);}else cache.delete(k);cache.set(k,page);return page;}
  lookup=(x,y,z)=>{const j=linear(x,y,z);return palette[getPage(Math.floor(j/stride))[j%stride]];};
  // Decode each palette page at most once per row, aggregate adjacent numeric
  // IDs before mapping them to strings, and retain a bounded page cache.
  scanRow=(y,z,push)=>{let j=linear(0,y,z),end=j+w,last=-1,len=0;while(j<end){const page=getPage(Math.floor(j/stride)),start=j%stride,take=Math.min(end-j,page.length-start);for(let i=start;i<start+take;i++){const id=page[i];if(id!==last&&len){push(palette[last],len);len=0;}last=id;len++;}j+=take;}if(len)push(palette[last],len);};
 }else if(r.Blocks instanceof Uint8Array){if(r.Blocks.length<count)throw Error('Truncated legacy schematic');const legacy={0:'air',1:'stone',2:'grass_block',3:'dirt',4:'cobblestone',5:'oak_planks',12:'sand',13:'gravel',17:'oak_log',18:'oak_leaves',20:'glass',35:'white_wool',45:'bricks',50:'torch',53:'oak_stairs',79:'ice',98:'stone_bricks'};lookup=(x,y,z)=>{const j=linear(x,y,z),hi=r.AddBlocks?.[Math.floor(j/2)]||0,id=r.Blocks[j]|(((j%2?hi>>4:hi)&15)<<8);return 'minecraft:'+(legacy[id]||'legacy_'+id);};}
 else throw Error('Unsupported schematic format');
 return {regions:[{size,min,count,lookup,scanRow,sparseRows}],min,max:size.map(v=>v-1),cells:count};
}

// Iterate row runs. Packed words containing a repeated palette index can be
// consumed in one operation; mixed words still preserve every source cell.
export function rowRuns(r,y,z,emit){
 const cache=r.rowRunCache;if(!cache){decodeRowRuns(r,y,z,emit);return;}
 const key=(y-r.min[1])*r.size[2]+z-r.min[2],records=cache.get(key);if(records){for(let i=0;i<records.length;i+=3)emit(records[i],records[i+1],records[i+2]);return;}
 let fresh=[];decodeRowRuns(r,y,z,(n,x,len)=>{if(fresh){if(fresh.length/3>=cache.maxRuns)fresh=null;else fresh.push(n,x,len);}emit(n,x,len);});if(fresh)cache.set(key,fresh);
}
function decodeRowRuns(r,y,z,emit){
 const [w,h,d]=r.size, start=(y-r.min[1])*w*d+(z-r.min[2])*w;
 let x=0,last=null,first=0;
 const push=(n,len)=>{if(n!==last){if(x>first)emit(last,r.min[0]+first,x-first);first=x;last=n;}x+=len;};
 if(r.scanRow){r.scanRow(y,z,push);}
 else if(r.lookup){while(x<w)push(r.lookup(r.min[0]+x,y,z),1);}
 else if(typeof r.words.getLimb==='function'&&r.bits<=30){
 // NBT longs are big-endian, but packed palette IDs start at the low bits.
 // Read 32-bit limbs directly; only cross-limb values need a second read.
 const bits=r.bits,mask=2**bits-1,limb=r.words.getLimb;let k=-1,v=0;
 const uniformStride=32%bits===0?0xffffffff/mask:0;
 while(x<w){const bit=(start+x)*bits,i=Math.floor(bit/32),shift=bit%32;if(i!==k){k=i;v=limb(i);}
  let id=(v>>>shift)&mask,len=1;
  if(v===0&&shift+bits<=32){len=Math.min(w-x,Math.floor((32-shift)/bits));}
  else if(uniformStride&&v===(v&mask)*uniformStride){len=Math.min(w-x,Math.floor((32-shift)/bits));}
  else if(shift+bits>32)id=((v>>>shift)|(limb(i+1)<<(32-shift)))&mask;
  const n=r.palette[id];if(n===undefined)throw Error('Invalid palette index');push(n,len);
 }
 }
 else {
 const bits=r.bits,mask=(1n<<BigInt(bits))-1n,patterns=new Map();
 const word=i=>BigInt.asUintN(64,typeof r.words.get==='function'?r.words.get(i):r.words[i]);
 let k=-1,v=0n;
 while(x<w){const bit=(start+x)*bits,i=Math.floor(bit/64),shift=bit%64;if(i!==k){k=i;v=word(i);}
  let id,len=1;
  if(64%bits===0){let uniform=patterns.get(v);if(uniform===undefined){const digit=v&mask;uniform=v===digit*((((1n<<64n)-1n)/mask))?Number(digit):-1;if(patterns.size<1024)patterns.set(v,uniform);}
   if(uniform>=0){id=uniform;len=Math.min(w-x,Math.floor((64-shift)/bits));}}
  if(id===undefined){let n=v>>BigInt(shift);if(shift+bits>64)n|=word(i+1)<<BigInt(64-shift);id=Number(n&mask);}
  const n=r.palette[id];if(n===undefined)throw Error('Invalid palette index');push(n,len);
 }
 }
 if(x>first)emit(last,r.min[0]+first,x-first);
}
// Build a bounded, immutable index of non-air packed runs. Keep original
// packed data for random access and fall back for dense/fragmented sources.
export function* preparePackedRows(index,{maxRuns=750000,maxRows=65536,maxCells=32000000,progress=()=>{}}={}){
 if(index.packedRowsAttempted)return;let runs=0,rows=0,scanned=0,done=0,nextProgress=1000000;const staged=[];
 for(const r of index.regions){
  if(!r.words||typeof r.words.getLimb!=='function'||r.bits>30||r.count>maxCells-scanned)continue;
  scanned+=r.count;const records=new Map();let localRuns=0,overflow=false;const [w,h,d]=r.size;
  for(let y=0;y<h&&!overflow;y++)for(let z=0;z<d;z++){
   const row=[];decodeRowRuns(r,r.min[1]+y,r.min[2]+z,(n,x,len)=>{if(!air(n))row.push(n,x,len);});
   if(row.length){localRuns+=row.length/3;if(runs+localRuns>maxRuns||rows+records.size+1>maxRows){overflow=true;break;}records.set(y*d+z,row);}
   done+=w;if(done>=nextProgress){progress(done);nextProgress=done+1000000;}yield;
  }
  if(!overflow){staged.push([r,records]);runs+=localRuns;rows+=records.size;}
 }
 for(const [r,records] of staged)r.packedRows=records;
 index.packedRowsAttempted=true;
}
function visibleRowRuns(r,y,z,emit){
 if(!r.packedRows){rowRuns(r,y,z,emit);return;}
 const records=r.packedRows.get((y-r.min[1])*r.size[2]+z-r.min[2]);if(!records)return;
 for(let i=0;i<records.length;i+=3)emit(records[i],records[i+1],records[i+2]);
}
// Skip empty rows in sparse vanilla structures without traversing the bounding volume.
function* occupiedRows(r,lo,hi){const [w,h,d]=r.size;if(r.packedRows||r.sparseRows){for(const key of r.packedRows?r.packedRows.keys():[...r.sparseRows.keys()].sort((a,b)=>a-b)){const y=r.min[1]+Math.floor(key/d),z=r.min[2]+key%d;if(y>=lo&&y<=hi)yield [y,z];}return;}for(let y=lo;y<=hi;y++)for(let z=r.min[2];z<r.min[2]+d;z++)yield [y,z];}
// Reuse immutable, bounded per-height material summaries for large exact
// surface views. The original region/row encounter order preserves count ties.
function layerSummary(index,mode,layer,material,filter){
 if(!index.layerCounts)return null;const counts=new Map();let occupied=0;
 for(const region of index.layerCounts)for(const [y,names] of region){if(mode==='single'?y!==layer:mode!=='all'?y>layer:false)continue;for(const [name,len] of names){if(filter==='isolate'&&name!==material||filter==='hide'&&name===material)continue;occupied+=len;counts.set(name,(counts.get(name)||0)+len);}}
 return {occupied,counts:[...counts].sort((a,b)=>b[1]-a[1])};
}
// Aggregate runs instead of allocating keys and splitting names for each cell.
export function* overviewSteps(index,{mode='all',layer=0,material='',filter='off',budget=120000,surfaceBudget=0,modelOcclusion=false,forceCoarse=false}={},progress=()=>{}){
 let reported=0;const report=done=>{if(done>reported){reported=done;progress(done);}};
 if(surfaceBudget>0)yield* preparePackedRows(index,{progress:report});
 const summary=surfaceBudget>0?layerSummary(index,mode,layer,material,filter):null;const attemptedSurface=!forceCoarse&&!!summary&&summary.occupied>budget;if(attemptedSurface){const surface=yield* exactSurfaceSteps(index,{mode,layer,material,filter,surfaceBudget,modelOcclusion});if(surface)return {blocks:surface,surfaceOnly:true,counts:summary.counts,occupied:summary.occupied,step:1};}
 const dims=index.max.map((v,i)=>v-index.min[i]+1);let step=1;
 const height=mode==='single'?1:mode==='all'?dims[1]:Math.max(1,Math.min(dims[1],layer-index.min[1]+1));
 while(Math.ceil(dims[0]/step)*Math.ceil(height/step)*Math.ceil(dims[2]/step)>budget)step*=2;
 const deferCoarse=!forceCoarse&&surfaceBudget>0&&index.regions.every(r=>r.packedRows);
 const cells=new Map(),counts=new Map(),names=new Map();let occupied=0,done=0,nextProgress=1000000;let exact=[];let layerCounts=!index.layerCounts&&mode==='all'&&filter==='off'&&surfaceBudget>0?[]:null,summaryEntries=0;
 const originY=mode==='single'?layer:index.min[1],top=mode==='all'?index.max[1]:Math.min(layer,index.max[1]);
 for(const r of index.regions){const regionCounts=layerCounts?new Map():null;if(layerCounts)layerCounts.push(regionCounts);const [w,h,d]=r.size;const ymax=mode==='all'?r.min[1]+h-1:Math.min(layer,r.min[1]+h-1), ymin=mode==='single'?Math.max(layer,r.min[1]):r.min[1];
 for(const [y,z] of occupiedRows(r,ymin,ymax)){
 const b=Math.floor((y-originY)/step),c=Math.floor((z-index.min[2])/step);
 visibleRowRuns(r,y,z,(n,x,len)=>{
 if(!names.has(n))names.set(n,air(n)?null:n.split('[')[0].replace(/^minecraft:/,''));const name=names.get(n);
 if(name===null||filter==='isolate'&&name!==material||filter==='hide'&&name===material)return;
 occupied+=len;counts.set(name,(counts.get(name)||0)+len);
 if(layerCounts){let row=regionCounts.get(y);if(!row){row=new Map();regionCounts.set(y,row);}if(!row.has(name)&&++summaryEntries>100000)layerCounts=null;else row.set(name,(row.get(name)||0)+len);}
 if(exact){if(occupied>budget)exact=null;else if(!deferCoarse){for(let j=x;j<x+len;j++)exact.push({x:j,y,z,name:n,sx:1,sy:1,sz:1});}}
 if(deferCoarse)return;
 const a0=Math.floor((x-index.min[0])/step),a1=Math.floor((x+len-1-index.min[0])/step);
 for(let a=a0;a<=a1;a++){const key=`${a},${b},${c}`;if(!cells.has(key)){const x0=index.min[0]+a*step,y0=originY+b*step,z0=index.min[2]+c*step;const sx=Math.min(step,index.max[0]-x0+1),sy=Math.min(step,top-y0+1),sz=Math.min(step,index.max[2]-z0+1);cells.set(key,{x:x0+(sx-1)/2,y:y0+(sy-1)/2,z:z0+(sz-1)/2,name:n,sx,sy,sz});}}
 });done+=w;if(done>=nextProgress){report(done);nextProgress=done+1000000;}
 yield;
 }}
 // Packed rows are already indexed: do not allocate a partial exact view that
 // will be discarded when its occupied count exceeds the preview budget.
 if(deferCoarse&&exact){for(const r of index.regions){const lo=mode==='single'?Math.max(layer,r.min[1]):r.min[1],hi=mode==='all'?r.min[1]+r.size[1]-1:Math.min(layer,r.min[1]+r.size[1]-1);for(const [y,z] of occupiedRows(r,lo,hi)){visibleRowRuns(r,y,z,(n,x,len)=>{const name=names.get(n);if(name===null||filter==='isolate'&&name!==material||filter==='hide'&&name===material)return;for(let j=x;j<x+len;j++)exact.push({x:j,y,z,name:n,sx:1,sy:1,sz:1});});yield;}}}
 const surface=!forceCoarse&&!attemptedSurface&&!exact&&surfaceBudget>0?yield* exactSurfaceSteps(index,{mode,layer,material,filter,surfaceBudget,modelOcclusion}):null;if(surface&&layerCounts)index.layerCounts=layerCounts;if(deferCoarse&&!exact&&!surface)return yield* overviewSteps(index,{mode,layer,material,filter,budget,surfaceBudget,modelOcclusion,forceCoarse:true},report);return {blocks:exact||surface||[...cells.values()],surfaceOnly:!!surface,counts:[...counts].sort((a,b)=>b[1]-a[1]),occupied,step:exact||surface?1:step};
}

// An exact surface contains all visible source cells; only fully enclosed,
// known opaque cubes are discarded. Never drop non-cubes or transparent blocks.
// Limit retained cells, not the bounding-box volume. Fall back atomically if
// the surface exceeds the limit. Overlapping regions retain legacy semantics.
export function* exactSurfaceSteps(index,{mode='all',layer=0,material='',filter='off',surfaceBudget=600000,modelOcclusion=false}={}){
 const regions=index.regions;
 if(regions.length>128)return null;
 for(let i=0;i<regions.length;i++)for(let j=0;j<i;j++)if(regions[i].min.every((v,k)=>v<regions[j].min[k]+regions[j].size[k]&&regions[j].min[k]<v+regions[i].size[k]))return null;
 const out=[],types=new Map();
 const type=n=>{if(!types.has(n)){const name=n.split('[')[0].replace(/^minecraft:/,'');const visible=!air(n)&&!(filter==='hide'&&name===material)&&!(filter==='isolate'&&name!==material);types.set(n,{visible,opaque:visible&&opaqueCube({name:n})});}return types.get(n);};
 for(const r of regions){const [w,h,d]=r.size,[rx,ry,rz]=r.min;
  const lo=mode==='single'?Math.max(layer,ry):ry,hi=mode==='all'?ry+h-1:Math.min(layer,ry+h-1),cache=new Map(),empty={runs:[],solid:[]};
  if(r.surfaceRowCache){const policy=JSON.stringify([material,filter,modelOcclusion]);if(r.surfaceRowPolicy!==policy){r.surfaceRowCache=new RowRunCache(r.surfaceRowCache.maxRuns,r.surfaceRowCache.maxRows,r.surfaceRowCache.retainPrefix);r.surfaceRowPolicy=policy;}}
  function row(y,z){if(y<lo||y>hi||z<rz||z>=rz+d)return empty;const key=(y-ry)*d+z-rz;let v=cache.get(key);if(v)return v;const runs=[],solid=[];visibleRowRuns(r,y,z,(n,x,len)=>{const t=type(n);if(!t.visible)return;const end=x+len;if(t.opaque){const last=solid.at(-1);if(last&&last[1]===x)last[1]=end;else solid.push([x,end]);}runs.push({n,x,end,opaque:t.opaque});});v={runs,solid};cache.set(key,v);if(cache.size>128)cache.delete(cache.keys().next().value);return v;}
  function intersect(a,b){const out=[];let i=0,j=0;while(i<a.length&&j<b.length){const l=Math.max(a[i][0],b[j][0]),h=Math.min(a[i][1],b[j][1]);if(l<h)out.push([l,h]);if(a[i][1]<b[j][1])i++;else j++;}return out;}
  for(const [y,z] of occupiedRows(r,lo,hi)){
   yield;const cacheKey=surfaceRowKey(y,z,lo,hi),cached=r.surfaceRowCache?.get(cacheKey);
   if(cached){if(out.length+cached.length/3>surfaceBudget)return null;for(let i=0;i<cached.length;i+=3)out.push({x:cached[i+1],y,z,name:cached[i],sx:1,sy:1,sz:1,sourceMask:cached[i+2]});continue;}
   const cur=row(y,z);if(!cur.runs.length){r.surfaceRowCache?.set(cacheKey,[]);continue;}const rowStart=out.length;
   const adjacent=[[1,0],[-1,0],[0,1],[0,-1]].map(([dy,dz])=>row(y+dy,z+dz).solid);
   let hidden=cur.solid.filter(([a,b])=>b-a>2).map(([a,b])=>[a+1,b-1]);
   for(const solid of adjacent){if(!hidden.length)break;hidden=intersect(hidden,solid);}
   let k=0;
   // Emitted x coordinates are strictly increasing within a row, including
   // across gaps left by enclosed cells. Six independent monotone cursors
   // replace six binary searches per visible block.
   const intervals=[cur.solid,cur.solid,...adjacent],cursor=[0,0,0,0,0,0];
   function emit(n,a,b){if(out.length+b-a>surfaceBudget)return false;const solid=type(n).opaque;for(let x=a;x<b;x++){let sourceMask=63;if(solid||modelOcclusion){for(let i=0;i<6;i++){const p=x+(i===0?1:i===1?-1:0),list=intervals[i];let j=cursor[i];while(j<list.length&&list[j][1]<=p)j++;cursor[i]=j;if(j<list.length&&list[j][0]<=p)sourceMask&=~(1<<i);}}out.push({x,y,z,name:n,sx:1,sy:1,sz:1,sourceMask});}return true;}
   for(const run of cur.runs){let x=run.x;while(k<hidden.length&&hidden[k][1]<=x)k++;if(!run.opaque){if(!emit(run.n,x,run.end))return null;continue;}let j=k;while(j<hidden.length&&hidden[j][0]<run.end){const [a,b]=hidden[j];if(a>x&&!emit(run.n,x,Math.min(a,run.end)))return null;x=Math.max(x,b);if(x>=run.end)break;j++;}if(x<run.end&&!emit(run.n,x,run.end))return null;}
   if(r.surfaceRowCache){const records=[];for(let i=rowStart;i<out.length;i++){const b=out[i];records.push(b.name,b.x,b.sourceMask);}r.surfaceRowCache.set(cacheKey,records);}
  }
 }
 return out;
}

// Replace whole coarse cells with exact source blocks, keeping all other overview cells.
export function detailBox(index,center,step,mode,layer,targetSpan=32){
 if(!Number.isInteger(step)||step<2||step>64)return null;
 const origin=index.min.slice();if(mode==='single')origin[1]=layer;
 const span=Math.max(step,Math.floor(Math.min(64,Math.max(16,targetSpan))/step)*step);
 const lo=center.map((v,i)=>origin[i]+Math.floor((v-origin[i])/span)*span);
 const hi=lo.map(v=>v+span-1);if(mode==='single'){lo[1]=hi[1]=layer;}
 return {lo,hi};
}
export function detailBlocks(index,box,{mode='all',layer=0,material='',filter='off'}={}){
 const out=new Map();for(const r of index.regions){const lo=box.lo.map((v,i)=>Math.max(v,r.min[i])),hi=box.hi.map((v,i)=>Math.min(v,r.min[i]+r.size[i]-1));if(mode!=='all')hi[1]=Math.min(hi[1],layer);if(mode==='single')lo[1]=Math.max(lo[1],layer);
 for(let y=lo[1];y<=hi[1];y++)for(let z=lo[2];z<=hi[2];z++)for(let x=lo[0];x<=hi[0];x++){const n=at(r,x,y,z),key=`${x},${y},${z}`,base=n.split('[')[0].replace(/^minecraft:/,'');if(air(n)||filter==='hide'&&base===material||filter==='isolate'&&base!==material){out.delete(key);continue;}out.set(key,{x,y,z,name:n,sx:1,sy:1,sz:1});}}return [...out.values()];
}
export function outsideDetail(b,box){return ![b.x,b.y,b.z].every((v,i)=>v>=box.lo[i]&&v<=box.hi[i]);}

// Synchronous API retained for existing callers and tests.
function finishScan(it){let step;do{step=it.next();}while(!step.done);return step.value;}
export function overview(...args){return finishScan(overviewSteps(...args));}
export function exactSurface(...args){return finishScan(exactSurfaceSteps(...args));}
