export function indexLayers(blocks){const layers=new Map();for(const b of blocks){if(!layers.has(b.y))layers.set(b.y,[]);layers.get(b.y).push(b)}return new Map([...layers].sort((a,b)=>a[0]-b[0]));}
export function layerKind(y,selected,mode){return mode==='all'?'solid':mode==='single'?(y===selected?'solid':null):y>selected?null:mode==='ghost'&&y<selected?'ghost':'solid';}
export function chunkKey(b){return `${Math.floor(b.x/32)},${Math.floor(b.z/32)}`;}
export function splitChunks(blocks){const chunks=new Map();for(const b of blocks){const key=chunkKey(b);if(!chunks.has(key))chunks.set(key,[]);chunks.get(key).push(b)}return chunks;}
// Keep only as much inactive geometry as the budget allows, oldest first.
export function evictionKeys(cache,wanted,budget=100000){let weight=0;for(const [k,e] of cache)if(!wanted.has(k))weight+=e.weight;const keys=[];for(const [k,e] of cache){if(weight<=budget)break;if(!wanted.has(k)){keys.push(k);weight-=e.weight;}}return keys;}
export function historyTrim(stack,budget=1000000,max=12){let count=stack.reduce((n,b)=>n+b.length,0);while(stack.length>1&&(stack.length>max||count>budget))count-=stack.shift().length;return stack;}

// A cumulative view at the top is geometrically identical to an all-layer view.
export function effectiveLayerMode(mode,selected,maxY){return mode==='below'&&selected>=maxY?'all':mode;}
