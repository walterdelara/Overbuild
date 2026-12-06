// Only remove pixels when every source texel is reproduced exactly by nearest sampling.
export function exactDownscale(data,width,height,min=16){let w=width,h=height,p=data;while(w===h&&w%2===0&&w/2>=min){const n=w/2,out=new Uint8Array(n*n*4);let ok=true;outer:for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=(y*2*w+x*2)*4;for(let k=0;k<4;k++){const v=p[a+k];if(v!==p[a+4+k]||v!==p[a+w*4+k]||v!==p[a+w*4+4+k]){ok=false;break outer;}out[(y*n+x)*4+k]=v;}}if(!ok)break;p=out;w=h=n;}return {data:p,w,h};}
// Pick the cell just inside a merged face, including negative coordinates.
export function mergedCell(point,normal){return ['x','y','z'].map(k=>Math.floor(point[k]-normal[k]*1e-5+.5));}
// Hash is just a lookup accelerator; byte equality is required for deduplication.
export function pixelHash(data){let h=2166136261;for(const v of data)h=Math.imul(h^v,16777619);return h>>>0;}
export function equalPixels(a,b){return a.length===b.length&&a.every((v,i)=>v===b[i]);}
// Lambert irradiance for the fixed hemisphere + directional lighting used by
// Blockview, evaluated once per face direction instead of per fragment.
export function faceLighting(normal,sky,ground,sun,direction){const mix=(normal[1]+1)*.5,dot=Math.max(0,normal.reduce((n,v,i)=>n+v*direction[i],0));return sky.map((s,i)=>(ground[i]*(1-mix)+s*mix+sun[i]*dot)/Math.PI);}
export function installFaceLighting(shader,uniforms){shader.uniforms.blockFaceShade=uniforms;shader.vertexShader='uniform vec3 blockFaceShade[6]; varying vec3 vBlockShade;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBlockShade = abs(normal.x) * (normal.x > 0.0 ? blockFaceShade[0] : blockFaceShade[1]) + abs(normal.y) * (normal.y > 0.0 ? blockFaceShade[2] : blockFaceShade[3]) + abs(normal.z) * (normal.z > 0.0 ? blockFaceShade[4] : blockFaceShade[5]);');shader.fragmentShader='varying vec3 vBlockShade;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight *= vBlockShade;\n#include <opaque_fragment>');}
