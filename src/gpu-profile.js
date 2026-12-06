// Keep benchmark results local to this browser and compatible GPU/shader revision.
export const PROFILE_VERSION=1;
const MAX_AGE=30*24*60*60*1000;
export function gpuProfileKey(gl){
 try{const ext=gl.getExtension('WEBGL_debug_renderer_info');if(!ext)return null;
 const vendor=gl.getParameter(ext.UNMASKED_VENDOR_WEBGL),renderer=gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),version=gl.getParameter(gl.VERSION),shader=gl.getParameter(gl.SHADING_LANGUAGE_VERSION);
 if(!vendor||!renderer||!version||!shader)return null;
 return 'blockview:gpu-profile:'+JSON.stringify([PROFILE_VERSION,vendor,renderer,version,shader]);}catch{return null;}
}
export function validSamples(a){return Array.isArray(a)&&a.length===5&&a.every(n=>Number.isFinite(n)&&n>0);}
export function profileChoice(compact,indexed){if(!validSamples(compact)||!validSamples(indexed))return null;const med=a=>[...a].sort((x,y)=>x-y)[2];return med(indexed)<med(compact)*.9?'indexed':'compact';}
export function readGpuProfile(storage,key,now=Date.now()){
 if(!key)return null;try{const p=JSON.parse(storage?.getItem(key)||'null');if(!p||p.version!==PROFILE_VERSION||!Number.isFinite(p.savedAt)||p.savedAt>now||now-p.savedAt>MAX_AGE||profileChoice(p.compact,p.indexed)!==p.choice||!p.choice)return null;return p;}catch{return null;}
}
export function writeGpuProfile(storage,key,samples,now=Date.now()){
 const choice=profileChoice(samples.compact,samples.indexed);if(!key||!choice)return false;
 try{if(!storage)return false;storage.setItem(key,JSON.stringify({version:PROFILE_VERSION,savedAt:now,choice,compact:samples.compact,indexed:samples.indexed}));return true;}catch{return false;}
}
export function browserProfileStorage(win){try{return win.localStorage;}catch{return null;}}
// Allow a bounded amount of progress even during continuous camera movement.
export function shouldDeferRefinement({active,hasPreview,elapsed,maxDelay=300}){return active&&hasPreview&&elapsed<maxDelay;}
