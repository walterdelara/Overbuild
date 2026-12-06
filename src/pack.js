// Resource pack resolution, independent of the renderer.
export const location=(s,ns='minecraft')=>s.includes(':')?s:`${ns}:${s}`;
export function matches(rule,p){return Object.entries(rule||{}).every(([k,v])=>k==='OR'?v.some(r=>matches(r,p)):k==='AND'?v.every(r=>matches(r,p)):String(v).split('|').includes(p[k]));}
export function variants(data,p){if(!data)return [];const first=x=>Array.isArray(x)?x[0]:x; if(data.variants){const keys=Object.keys(data.variants);const key=keys.find(k=>k&&k.split(',').every(t=>{const [a,b]=t.split('=');return p[a]===b}))??(keys.includes('')?'':undefined);return key===undefined?[]:[first(data.variants[key])];}return (data.multipart||[]).filter(x=>matches(x.when,p)).map(x=>first(x.apply));}
export function resolveModel(id,models,seen=new Set()){id=location(id);if(seen.has(id)||!models.has(id))return null;const m=models.get(id),ns=id.split(':')[0];const parent=m.parent?resolveModel(location(m.parent,ns),models,new Set([...seen,id])):null;return {...parent,...m,textures:{...parent?.textures,...Object.fromEntries(Object.entries(m.textures||{}).map(([k,v])=>[k,v.startsWith('#')?v:location(v,ns)]))},elements:m.elements??parent?.elements};}
export function textureRef(s,textures){const seen=new Set();while(s?.startsWith('#')){if(seen.has(s))return null;seen.add(s);s=textures[s.slice(1)];}return s?location(s):null;}

// Texture-only packs need aliases for shapes whose texture is named after the base block.
export function fallbackFaces(name,p={}) {
 const [ns,id]=location(name).split(':');
 let side=id,top=id,bottom=id;
 const wood=id.match(/^(oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry|bamboo|crimson|warped|pale_oak)_(stairs|slab|fence|fence_gate|button|pressure_plate)$/);
 if(id==='water'||id==='lava'){side=id+'_flow';top=bottom=id+'_still';}
 else if(wood) side=top=bottom=wood[1]+'_planks';
 else if(id.endsWith('_carpet')) side=top=bottom=id.replace('_carpet','_wool');
 else if(id.endsWith('_pane')) side=top=bottom=id.replace('_pane','');
 else if(id.endsWith('_door')) side=top=bottom=id+'_'+(p.half==='upper'?'top':'bottom');
 else if(id.endsWith('_wood')) side=top=bottom=id.replace('_wood','_log');
 else if(/_(log|stem)$/.test(id)){top=bottom=id+'_top';}
 else if(id==='grass_block'){side='grass_block_side';top='grass_block_top';bottom='dirt';}
 else if(/_(stairs|slab|wall)$/.test(id)){side=top=bottom=id.replace(/_(stairs|slab|wall)$/,'');const aliases={stone_brick:'stone_bricks',brick:'bricks',nether_brick:'nether_bricks',quartz:'quartz_block_side',smooth_stone:'smooth_stone',polished_blackstone_brick:'polished_blackstone_bricks',deepslate_brick:'deepslate_bricks',deepslate_tile:'deepslate_tiles'};side=top=bottom=aliases[side]||side;}
 let faces=[side,side,top,bottom,side,side];
 if(p.axis==='x')faces=[top,bottom,side,side,side,side];
 if(p.axis==='z')faces=[side,side,side,side,top,bottom];
 return faces.map(x=>ns+':block/'+x);
}
