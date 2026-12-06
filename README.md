# Blockview V9 — Local schematic editor

Run `npm install` then `npm run dev`. No Supabase or Minecraft installation. Faithful pack retained.

## Editing
Choose a tool in Schematic Editor. Place uses the clicked face in 3D or an empty cell within the blueprint bounds. Paint replaces a block; Remove deletes a block. Enter a namespaced block ID with optional state properties. Select a material in Building Tools before using Replace selected material. Undo/redo retains up to 12 prior edit snapshots. Rotate and mirror adjust common directional states. Save current file in Local library to persist edited structures, or export a .schem backup.

## Limitations
Export uses gzip-compressed Sponge V2 block-only NBT with a fixed DataVersion (3953). Coordinates are normalized to the occupied bounding box; entities, block entities, original metadata and empty margins are not preserved. External Minecraft tool compatibility is not tested. Editing rebuilds the viewer and may be slow for large builds. Region copy/paste is not included. Browser integration is not tested. Progress is keyed by structure contents and may reset on edits.

## Tests
Run `npm test` (Node 22 recommended).

Faithful assets retain their included license; check the license before public distribution.

## V9 interface update
Workspace modes filter the tool sections, with All tools restoring all controls. Viewer and Builder switch the editor tool to Inspect. Toggle either sidebar, drag the desktop dividers (or use arrow keys when focused), collapse individual tool sections, switch the UI theme, and use the floating viewer toolbar. Drop a schematic directly onto the viewport. The block ID field shows matching IDs from the existing palette and a small built-in list. UI preferences are saved locally. No new dependencies or backend. The light theme changes the interface, not the scene lighting. Browser integration remains unverified.

## V10 — Performance and stability (local edition)
- On-demand 3D frames: camera changes, viewport resizing, lighting, grid, layer changes and block inspection request a redraw. The renderer sleeps when idle, hidden or in blueprint mode.
- Recently reused layer meshes are moved to the end of the inactive-cache eviction order. Visible geometry is never evicted by this budget.
- Undo/redo history retains at most 12 snapshots and approximately one million block references per stack, keeping at least the newest snapshot even if it exceeds the budget.
- Cancel imports during worker parsing; a two-minute worker timeout and stale-result guard prevent an older import from replacing a newer one. A failed parse leaves the current file unchanged. Mesh construction is still synchronous and cannot be canceled once it starts.
- WebGL context-loss and recovery status messages; no guaranteed automatic recovery after a browser crash.
- No accounts, cloud backend or new dependencies. Bundled Faithful retained.
- Known limitations: no hidden-face removal, no incremental mesh construction, no browser performance benchmark; 2 million cell parser limit remains. Browser/WebGL integration not verified in this environment.

## V11 — Local format conversion and region tools

Run `npm install` then `npm run dev`. In Editor or All tools mode, open Edit → Region & export. Choose Sponge V2 `.schem`, single-region `.litematic`, or Java structure `.nbt`; choose entire structure, current Y layer, or inclusive coordinate region. Use whole structure bounds to populate the region fields. Exports normalize occupied bounds to zero; blank margins, entities, block entities, original metadata and source region subdivisions are not preserved. The DataVersion field labels the output; it does not upgrade/downgrade block IDs. Java structure NBT imports support a single palette. Region copy/paste copies occupied blocks only, overwrites occupied destination cells, and is undoable; crop is undoable. Clipboard is in memory only. The two-million-cell limit remains. Large NBT structures may exceed Minecraft structure block limits. External editor compatibility and browser UI have not been verified. All 42 Node tests passed, including internal compressed format round trips. No new dependencies or cloud features.

## V12 experimental large workspace
Open the **Large schematic mode** link in the standard header. Import a `.litematic`, select X/Y/Z and a window width, then load a window. Single-layer mode and navigation are available. This read-only preview uses approximate solid colors. The standard editor, Faithful textures, library and original two-million-cell limit are unchanged. The new worker reads compressed data in chunks but assembles the decompressed NBT in memory (512 MiB cap, potentially substantially higher peak RAM); it retains packed long arrays as views and decodes only the requested window. No OPFS persistence, greedy meshing, automatic camera chunk loading or large-format editing yet. The synthetic billion-cell test uses virtual words, not a real billion-cell file. Actual browser capacity is unverified. Run npm install then npm run dev; npm run build includes both pages.

## V12.1 — Automatic large imports
The normal import button, drag-and-drop, and local library automatically transfer the original file to the optimized viewer when the standard parser hits its capacity limit. No second file selection is needed. Large mode supports Litematica packed arrays, Sponge V2/V3 varints (with bounded page cache), legacy schematic IDs (partial), and sparse single-palette NBT. Return to the standard editor using the overlay button. Large mode remains read-only and uses colored cubes, not Faithful textures; the standard workspace is unchanged. Source NBT still has a 512 MiB compressed/decompressed safety cap; disk streaming and actual billion-block imports have not been verified. Standard imports may do an initial parse before falling back. No new dependencies.

## V13 unified viewport fix
Use the original import button. Large files no longer open an iframe or another page. The worker scans every source cell in the selected scope and creates bounded occupancy-based preview voxels across the whole structure. Coarse voxels use a representative block texture; this is not exact geometry, and overlapping regions may be counted more than once. Layer and cumulative previews work; ghost uses cumulative preview. Large-file editing and converted export are disabled to protect the source. Original file can be saved to the local library. The 512 MiB compressed/decompressed safety cap remains; source data is held in memory. No automatic close-up LOD or disk streaming yet. Scan time depends on source volume. Browser end-to-end testing and real billion-block testing have not been performed.

## V13.1 detail and texture fix
The main editor now retains exact geometry for views with at most 120,000 occupied cells, even when the source dimensions exceed the standard limit. Larger views retain a coarse full-extent overview; zoom and pan to load a nearby aligned region of exact blocks with the standard block-model renderer. The nearby region is at most 64 cells per axis; detail is available when the overview step is 2–64. The viewport reports exact blocks and coarse voxels separately. Faithful texture preparation runs before large meshes are painted; missing assets still use procedural fallback. This is not an exact simultaneous renderer for every block in huge schematics. Browser and real user-file testing are still required.

## V13.2 — Shared ground grid and navigation
- Both standard and large import paths now rebuild a common adaptive grid under the lowest source layer. Grid spacing increases by powers of two when zoomed out and returns to one block when close. The visible grid follows the orbit target, with bounded geometry, X/Z color indicators when the origin is in range, and adjustable opacity. The ground plane stays at the base rather than following the selected layer.
- Use the View panel's Camera projection selector for perspective or orthographic viewing. The viewport's orientation buttons snap to six axial views or an isometric-style diagonal view. These are buttons rather than a rendered 3D orientation cube. Coordinate readout shows the camera target, not a picked block.
- The previous large-mode rendering limitations remain, including coarse distant geometry and read-only large structures. No new dependencies. Browser interaction and visual rendering have not been tested in this environment.

## V14 — Chunk rendering and conservative hidden-face removal
- Both rendering paths use shared face-mask geometry for a conservative allowlist of known opaque full cubes. Faces shared with another eligible visible opaque cube are omitted; entirely enclosed eligible cubes need no mesh. Transparent blocks, partial shapes, unknown blocks, ghost layers, and coarse preview voxels are never used as occluders. Culling is disabled with custom model packs while textures are enabled. Disable the option under Performance if a custom texture pack has unexpected transparency.
- The standard editor retains its layer cache, with neighboring visible solid layers included in cache keys so faces are restored when slicing. The exact large-preview blocks are batched spatially in 32×32×32 sections. Coarse preview batches also have spatial bounds for frustum culling. Camera movement continues to request aligned exact detail around the orbit target.
- Under Performance, select a large preview budget of 120,000 (default), 300,000 or 600,000 cells and a close-up width of 32, 48 or 64 blocks. Higher settings can cause substantial additional memory/CPU/GPU usage; these are preview budgets, not import limits. Exact occupied blocks are preserved when the selected view fits its budget. Larger views still use representative coarse voxels outside the close-up region. The entire extent remains in the original editor.
- No new dependencies, online services or changes to the resource pack. The source data remains RAM-based with the previous decompression limit. Large-mode editing, full exact rendering of arbitrary-size structures, greedy meshing, and disk streaming are not implemented. Browser/WebGL integration and real large-file benchmarks were not run. Node unit tests cover face masks, transparent/partial geometry exclusions, chunk boundaries, and preview detail settings.

## V14.1 — Large schematic performance hotfix

- Packed Litematic rows are scanned as material runs; uniform packed words can be consumed together when the palette bit width divides 64. Mixed words and other formats still require individual decoding, but repeated materials are aggregated by runs.
- Two recent overview results are cached in the worker, avoiding repeat scans for identical display options. Cache entries are reset on new imports.
- Added a 30,000-voxel low-memory preview setting and an option to disable automatic close-up detail. Balanced rendering resolution is the default.
- The same standard editor, original Faithful resource pack and adaptive grid remain in place.
- Synthetic 10-million-cell uniform stone fixture: V14 3,941 ms, V14.1 189 ms, both returned 10,000,000 occupied cells and 21,125 preview voxels. Single local Node run, not a browser benchmark or a guarantee for complex structures.
- Limitations: packed source stays in RAM, 512 MiB decompression limit remains, mixed materials may scan slowly, large overviews are still simplified, close-up updates still rebuild preview meshes. No real billion-block file or browser FPS test performed. Large editing remains disabled.
