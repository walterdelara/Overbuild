export const materialId = name => name.split('[')[0].replace(/^minecraft:/,'');
export function filterBlocks(items, selected, mode) {return !selected || mode==='off' || mode==='highlight' ? items : items.filter(b=>(materialId(b.name)===selected)===(mode==='isolate'));}
export function findBlock(layers,x,y,z){return (layers.get(y)||[]).find(b=>b.x===x&&b.z===z);}
export function readChecklist(storage,key){try{return new Set(JSON.parse(storage.getItem(key+':materials')||'[]'));}catch{return new Set();}}
export function saveChecklist(storage,key,items){try{storage.setItem(key+':materials',JSON.stringify([...items]));}catch{}}
