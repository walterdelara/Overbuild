// Match the browser's device-pixel density, not a performance-dependent scale.
// Only physical WebGL drawing-buffer dimension limits can reduce this target.
export function nativePixelRatio(dpr,width,height,limits){
 const native=Number.isFinite(dpr)&&dpr>0?dpr:1;
 const w=Math.max(1,width||1),h=Math.max(1,height||1);
 const maxW=limits?.width>0?limits.width:Infinity,maxH=limits?.height>0?limits.height:Infinity;
 return Math.min(native,maxW/w,maxH/h);
}
export function drawingBufferLimits(gl){
 const viewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS),buffer=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
 return {width:Math.min(viewport[0],buffer),height:Math.min(viewport[1],buffer)};
}
export function syncNativeResolution(renderer,viewport,dpr,limits){
 const target=nativePixelRatio(dpr,viewport.clientWidth,viewport.clientHeight,limits);
 if(Math.abs(renderer.getPixelRatio()-target)>1e-7)renderer.setPixelRatio(target);
 return target;
}
// Moving a window between displays or changing browser zoom may change DPR
// without changing the viewport's CSS size. Re-arm the media query on change.
export function watchPixelDensity(win,onChange){
 let query;
 const changed=()=>{query?.removeEventListener('change',changed);query=win.matchMedia(`(resolution: ${win.devicePixelRatio}dppx)`);query.addEventListener('change',changed);onChange();};
 if(typeof win.matchMedia==='function')changed();
 return ()=>query?.removeEventListener('change',changed);
}
