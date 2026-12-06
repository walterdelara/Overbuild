// Pick at most one completed cached mesh per vertical band. Prefer the exact
// cache key, then the widest available section for a temporary clipped view.
export function cachedLayerPreview(cache,y,size=32){
 const bands=new Map();
 for(const [key,entry] of cache){
  if(!entry.complete)continue;
  const m=/^band:(-?\d+):(-?\d+):(open|cut)$/.exec(key);
  if(!m)continue;
  const band=Number(m[1]),end=Number(m[2]),lo=band*size,hi=lo+size-1;
  if(lo>y)continue;
  const exact=end===Math.min(hi,y)&&m[3]===(y>hi?'open':'cut');
  const old=bands.get(band);
  if(!old||Number(exact)>Number(old.exact)||(exact===old.exact&&end>old.end))bands.set(band,{key,end,exact});
 }
 return new Set([...bands.values()].map(b=>b.key));
}

// A replacement becomes visible only when every requested entry is complete.
// The synchronous switch never yields a partially replaced scene to the renderer.
export function commitLayerEntries(cache,wanted,setActive){
 for(const key of wanted.keys())if(!cache.get(key)?.complete)return false;
 for(const [key,entry] of cache)setActive(entry,wanted.has(key));
 return true;
}
