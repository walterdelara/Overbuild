import {boundaryMask} from './meshing.js';
// Only use faces whose GPU material, texture layer, tint and tile orientation
// are identical. Names remain unchanged in the packed source and picking data.
export function visualFaceAliases(eligible,register){
 const aliases=[],seen=new Map();let merged=0;
 for(const [name,mats] of eligible){const faces=[];for(let f=0;f<6;f++){const e=register(mats[f]);if(!e||e.page.alpha!==0){faces.push(name);continue;}
 const t=mats.tileTransforms?.[f]||[1,0,0,1,0,0];const key=JSON.stringify([e.page.material.uuid,e.layer,e.color.r,e.color.g,e.color.b,f,...t]);let representative=seen.get(key);if(representative===undefined){representative=name;seen.set(key,name);}else if(representative!==name)merged++;faces.push(representative);
 }aliases.push([name,faces]);}return {aliases,merged};
}
// Only verified full cubes with opaque pages are additional occluders. Source
// masks still account for interior known solids omitted by the surface scan.
// Coarse previews are deliberately excluded: a coarse voxel is not a source cell.
export function expandedOccupancy(list,verified){
 if(!verified?.size||list.some(b=>b.sx!==1||b.sy!==1||b.sz!==1||![b.x,b.y,b.z].every(Number.isInteger)))return null;
 const occupied=new Set(),seen=new Set();for(const b of list){const key=`${b.x},${b.y},${b.z}`;if(seen.has(key))return null;seen.add(key);if(verified.has(b.name))occupied.add(key);}return occupied;
}
export function expandedFaceMask(b,neighbors,verified){return neighbors&&verified?.has(b.name)?boundaryMask(b,neighbors):63;}
