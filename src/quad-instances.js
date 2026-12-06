import * as THREE from 'three';
// Exact greedy rectangles only. Encode coordinates in half-block units and
// integral UVs; refuse any non-affine or out-of-range surface.
export function quadGeometry(groups){
 const count=groups.reduce((n,g)=>n+g.positions.length/12,0);if(!count||!Number.isInteger(count))return null;
 const origins=new Int16Array(count*3),sizes=new Int16Array(count*2),normals=new Int8Array(count*3),uvStart=new Int16Array(count*2),uvDelta=new Int16Array(count*4),colors=new Float32Array(count*3),layers=new Uint8Array(count),box=new THREE.Box3().makeEmpty();
 const fits=v=>Number.isInteger(v)&&v>=-32768&&v<=32767;let k=0;const p=new THREE.Vector3();
 for(const g of groups){const axis=g.face>>1,u=(axis+1)%3,v=(axis+2)%3,sign=g.face%2?-1:1;const entry=g.entry;if(!entry||!Number.isInteger(entry.layer)||entry.layer<0||entry.layer>255||axis>2||g.positions.length%12||g.uvs.length!==g.positions.length/3*2)return null;
  for(let j=0;j<g.positions.length;j+=12,k++){const t=j/3*2,a=Array.from(g.positions.subarray(j,j+3)),w=g.positions[j+3+u]-a[u],h=g.positions[j+9+v]-a[v];if(w<=0||h<=0||![...a.map(x=>x*2),w*2,h*2].every(fits))return null;
   for(let c=0;c<4;c++){const expected=a.map((x,i)=>x+(i===u&&(c===1||c===2)?w:0)+(i===v&&c>=2?h:0));if(expected.some((x,i)=>x!==g.positions[j+c*3+i]))return null;box.expandByPoint(p.fromArray(expected));}
   const start=[g.uvs[t],g.uvs[t+1]],du=[g.uvs[t+2]-start[0],g.uvs[t+3]-start[1]],dv=[g.uvs[t+6]-start[0],g.uvs[t+7]-start[1]];if(![...start,...du,...dv].every(fits)||start.some((x,i)=>x+du[i]+dv[i]!==g.uvs[t+4+i]))return null;
   origins.set(a.map(x=>x*2),k*3);sizes.set([w*2,h*2],k*2);normals[k*3+axis]=sign*127;uvStart.set(start,k*2);uvDelta.set([...du,...dv],k*4);colors.set([entry.color.r,entry.color.g,entry.color.b],k*3);layers[k]=entry.layer;
  }
 }
 const geo=new THREE.InstancedBufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,1,0,0,1,1,0,0,1,0],3));geo.setIndex([0,1,2,0,2,3]);const attr=(name,data,size,normalized=false)=>geo.setAttribute(name,new THREE.InstancedBufferAttribute(data,size,normalized));attr('qOrigin',origins,3);attr('qSize',sizes,2);attr('normal',normals,3,true);attr('qUvStart',uvStart,2);attr('qUvDelta',uvDelta,4);attr('color',colors,3);attr('textureLayer',layers,1);geo.instanceCount=count;geo.boundingBox=box;geo.boundingSphere=box.getBoundingSphere(new THREE.Sphere());return geo;
}
export function installQuadShader(shader){
 shader.vertexShader='attribute vec3 qOrigin; attribute vec2 qSize; attribute vec2 qUvStart; attribute vec4 qUvDelta;\n'+shader.vertexShader;
 shader.vertexShader=shader.vertexShader.replace('void main() {',`void main() {
 vec2 qCorner = position.xy;
 if (normal.x + normal.y + normal.z < 0.0) qCorner = qCorner.yx;
 vec2 qExtent = qCorner * qSize * 0.5;
 vec3 qOffset = abs(normal.x) > 0.5 ? vec3(0.0,qExtent.x,qExtent.y) : (abs(normal.y) > 0.5 ? vec3(qExtent.y,0.0,qExtent.x) : vec3(qExtent.x,qExtent.y,0.0));
 `).replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed = qOrigin * 0.5 + qOffset;').replace('vBlockUv = uv;', 'vBlockUv = qUvStart + qCorner.x * qUvDelta.xy + qCorner.y * qUvDelta.zw;');
}
export class QuadMaterials{
 constructor(){this.map=new Map();}
 get(base){let mat=this.map.get(base);if(!mat){mat=base.clone();mat.onBeforeCompile=(shader,renderer)=>{base.onBeforeCompile(shader,renderer);installQuadShader(shader);};mat.customProgramCacheKey=()=>base.customProgramCacheKey()+'-quad-v1';this.map.set(base,mat);}return mat;}
 clear(){for(const m of this.map.values())m.dispose();this.map.clear();}
}
