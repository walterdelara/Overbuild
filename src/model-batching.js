import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {compactGroups} from './adaptive.js';
// Merge elements of a single non-blended resource model. Keep geometry and
// UVs unchanged, regroup only index runs that sample the same texture.
// Each instance still represents one source block, preserving picking.
export function mergeModelParts(parts){
 if(parts.length<2)return parts;
 const geometry=mergeGeometries(parts.map(p=>p.g),false);if(!geometry)return parts;
 const maps=[],slots=new Map(),groups=[];let offset=0;
 for(const {g,maps:source} of parts){for(const group of g.groups){const map=source[group.materialIndex];if(map===undefined)continue;if(!slots.has(map)){slots.set(map,maps.length);maps.push(map);}groups.push({start:offset+group.start,count:group.count,materialIndex:slots.get(map)});}offset+=g.index.count;}
 if(!groups.length){geometry.dispose();return parts;}
 const merged=compactGroups(geometry.index.array,groups,maps);geometry.clearGroups();geometry.setIndex(merged.indices);for(const group of merged.groups)geometry.addGroup(group.start,group.count,group.materialIndex);
 for(const {g} of parts)g.dispose();return [{g:geometry,maps}];
}
