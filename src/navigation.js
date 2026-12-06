// Shared navigation math, independent of WebGL. The floor is anchored to the
// schematic, never the orbit target. Grid density is bounded by the footprint.
export function gridLayout(b){
 const extent=Math.max(b.maxX-b.minX+1,b.maxZ-b.minZ+1,10);
 const spacing=2**Math.max(0,Math.ceil(Math.log2(extent/120)));
 const half=Math.ceil((extent*.65+2)/spacing);
 return {spacing,half,x:(b.minX+b.maxX)/2,z:(b.minZ+b.maxZ)/2,y:b.minY-.51};
}
export function fitDistance(size,aspect,fov=45){return Math.max(2,Math.sqrt(3)*size*.5/Math.sin(Math.atan(Math.tan(fov*Math.PI/360)*Math.min(1,Math.max(.01,aspect))))*1.15);}
export function viewSpan(distance,fov=45){return 2*distance*Math.tan(fov*Math.PI/360);}

// Hysteresis avoids flicker near the zoom threshold; CSS pixels, not GPU pixels.
export function gridVisibleAtZoom(span,height,wasVisible=true){return Number.isFinite(span)&&span>0&&height/span>=(wasVisible?2.5:4);}
