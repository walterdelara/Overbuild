import {persistentCache} from './persistent-cache.js';
import {previewBytes} from './preview-buffer.js';
import {largeViewKey} from './large-view-state.js';
export const OVERVIEW_CACHE_VERSION=1, OVERVIEW_CACHE_LIMIT=32*1024*1024;
export async function overviewFingerprint(bytes,subtle=globalThis.crypto?.subtle){
 if(!subtle||bytes.byteLength>64*1024*1024)return null;
 try{return Array.from(new Uint8Array(await subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}catch{return null;}
}
export function overviewStorageKey(fingerprint,options){return fingerprint&&options?.mode==='all'?JSON.stringify([OVERVIEW_CACHE_VERSION,fingerprint,largeViewKey(options)]):null;}
export function overviewRecordBytes(value){return previewBytes(value.packed)+2*JSON.stringify([value.packed.palette,value.counts]).length;}
export function validOverviewRecord(record,key,cells,limit=OVERVIEW_CACHE_LIMIT){
 try{if(!key||record?.key!==key||record.version!==OVERVIEW_CACHE_VERSION)return false;const v=record.value,p=v.packed;
 if(v.step!==1||typeof v.surfaceOnly!=='boolean'||!Number.isSafeInteger(v.occupied)||v.occupied<0||v.occupied>cells||!Array.isArray(v.counts)||!Array.isArray(p.palette)||!p.palette.every(n=>typeof n==='string')||!(p.coords instanceof Int32Array||p.coords instanceof Float64Array)||!(p.names instanceof Uint32Array)||!(p.masks instanceof Uint8Array)||p.coords.length!==p.names.length*6||p.masks.length!==p.names.length*2||p.names.length>v.occupied||(!v.surfaceOnly&&p.names.length!==v.occupied)||overviewRecordBytes(v)>limit)return false;
 let sum=0;for(const c of v.counts){if(!Array.isArray(c)||typeof c[0]!=='string'||!Number.isSafeInteger(c[1])||c[1]<0)return false;sum+=c[1];}if(sum!==v.occupied)return false;
 for(let i=0;i<p.names.length;i++){if(p.names[i]>=p.palette.length)return false;for(let j=0;j<6;j++)if(!Number.isFinite(p.coords[i*6+j])||(j>=3&&p.coords[i*6+j]!==1))return false;for(let j=0;j<2;j++){const m=p.masks[i*2+j];if(m>63&&m!==255)return false;}}return true;
 }catch{return false;}
}
const disk=persistentCache('overbuild-processed-overview','overview',OVERVIEW_CACHE_LIMIT,r=>overviewRecordBytes(r.value),3000);
export async function readOverview(key,cells){if(!key)return null;const r=await disk.read(key);return validOverviewRecord(r,key,cells)?r.value:null;}
export async function writeOverview(key,value,cells){const r={key,version:OVERVIEW_CACHE_VERSION,value};if(!validOverviewRecord(r,key,cells))return false;return !!await disk.write(r);}
