import {compactGroups} from './adaptive.js';
// Group repeated opaque material slots in an instanced model. Keep the exact
// vertices, normals, UVs, original material indices and triangle winding.
export class InstanceGroupCache{
 constructor(){this.cache=new Map();}
 geometry(source,materials,instanceCount=0,analysis=null){
  // For blended models, preserve submission order: only adjacent index runs
  // with the same material and a single instance can be joined.
  if(Array.isArray(materials)&&materials.some(m=>m?.transparent)){
   const groups=source.groups;
   if(analysis){analysis.blendedMeshes=(analysis.blendedMeshes||0)+1;analysis.blendedGroups=(analysis.blendedGroups||0)+groups.length;}
   if(instanceCount!==1||!source.index||source.drawRange.start!==0||source.drawRange.count<source.index.count||groups.length<2)return source;
   const merged=[];
   for(const g of groups){const m=materials[g.materialIndex];if(!m||!m.visible||(m.transparent&&m.side===2&&!m.forceSinglePass)||g.start<0||g.count<=0||g.start%3||g.count%3||g.start+g.count>source.index.count)return source;const last=merged[merged.length-1];if(last&&materials[last.materialIndex]===m&&last.start+last.count===g.start)last.count+=g.count;else merged.push({...g});}
   if(merged.length===groups.length)return source;
   if(analysis)analysis.blendedGroupsSaved=(analysis.blendedGroupsSaved||0)+groups.length-merged.length;
   let variants=this.cache.get(source);if(!variants)this.cache.set(source,variants=new Map());const key="ordered|"+materials.map(m=>m.uuid).join(",");if(variants.has(key))return variants.get(key);
   const g=source.clone();g.clearGroups();for(const part of merged)g.addGroup(part.start,part.count,part.materialIndex);variants.set(key,g);return g;
  }
  if(!Array.isArray(materials)||!source.index||source.drawRange.start!==0||source.drawRange.count<source.index.count||source.groups.length<2||materials.some(m=>!m||m.transparent||!m.visible||!m.depthWrite))return source;
  const keys=materials.map((m,i)=>materials.indexOf(m));
  const used=source.groups.map(g=>keys[g.materialIndex]);
  if(used.some(k=>k===undefined)||new Set(used).size===used.length)return source;
  let variants=this.cache.get(source);if(!variants)this.cache.set(source,variants=new Map());
  const key=keys.join(',');if(variants.has(key))return variants.get(key);
  const compact=compactGroups(source.index.array,source.groups,keys),g=source.clone();
  g.clearGroups();g.setIndex(compact.indices);for(const part of compact.groups)g.addGroup(part.start,part.count,part.materialIndex);
  variants.set(key,g);return g;
 }
 clear(){for(const variants of this.cache.values())for(const g of variants.values())g.dispose();this.cache.clear();}
}
