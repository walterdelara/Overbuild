// A bounded, per-format LRU. Metadata lives separately so eviction never
// deserializes the large geometry records. Version 1 records migrate in place.
export function evictionKeys(entries,key,bytes,limit,maxEntries=8){
 if(!Number.isSafeInteger(bytes)||bytes<0||bytes>limit)return null;
 const others=entries.filter(e=>e.key!==key).sort((a,b)=>a.used-b.used||String(a.key).localeCompare(String(b.key)));
 let total=bytes+others.reduce((n,e)=>n+e.bytes,0),count=others.length+1;const remove=[];
 for(const e of others){if(total<=limit&&count<=maxEntries)break;remove.push(e.key);total-=e.bytes;count--;}
 return remove;
}
export function persistentCache(name,storeName,limit,sizeOf,timeout=5000){
 const metaName='lru';
 function run(operation){if(!globalThis.indexedDB)return Promise.resolve(null);return new Promise(resolve=>{let db,tx,done=false,value=null;const finish=v=>{if(done)return;done=true;clearTimeout(timer);db?.close();resolve(v);};const fail=()=>{try{tx?.abort();}catch{}finish(null);};const timer=setTimeout(fail,timeout);
 try{const req=indexedDB.open(name,2);req.onblocked=req.onerror=()=>finish(null);req.onupgradeneeded=()=>{db=req.result;if(done){req.transaction.abort();return;}const store=db.objectStoreNames.contains(storeName)?req.transaction.objectStore(storeName):db.createObjectStore(storeName,{keyPath:'key'});const meta=db.createObjectStore(metaName,{keyPath:'key'});const cur=store.openCursor();cur.onsuccess=()=>{const c=cur.result;if(!c)return;try{const bytes=sizeOf(c.value);if(Number.isSafeInteger(bytes)&&bytes>=0&&bytes<=limit)meta.put({key:c.key,bytes,used:0});else c.delete();}catch{c.delete();}c.continue();};};req.onsuccess=()=>{db=req.result;if(done){db.close();return;}try{tx=db.transaction([storeName,metaName],'readwrite');tx.oncomplete=()=>finish(value);tx.onerror=tx.onabort=()=>finish(null);operation(tx.objectStore(storeName),tx.objectStore(metaName),v=>{value=v;},fail);}catch{fail();}};}catch{fail();}});}
 return {
  read(key){if(!key)return Promise.resolve(null);return run((store,meta,set,fail)=>{const r=store.get(key);r.onsuccess=()=>{try{if(!r.result)return;const bytes=sizeOf(r.result);if(!Number.isSafeInteger(bytes)||bytes<0||bytes>limit){store.delete(key);meta.delete(key);return;}meta.put({key,bytes,used:Date.now()});set(r.result);}catch{fail();}};});},
  write(record){let bytes;try{bytes=sizeOf(record);}catch{return Promise.resolve(null);}if(evictionKeys([],record.key,bytes,limit)===null)return Promise.resolve(null);return run((store,meta,set,fail)=>{const r=meta.getAll();r.onsuccess=()=>{try{const remove=evictionKeys(r.result,record.key,bytes,limit);for(const key of remove){store.delete(key);meta.delete(key);}store.put(record);meta.put({key:record.key,bytes,used:Date.now()});set(true);}catch{fail();}};});},
  clear(){return run((store,meta,set)=>{store.clear();meta.clear();set(true);});}
 };
}
