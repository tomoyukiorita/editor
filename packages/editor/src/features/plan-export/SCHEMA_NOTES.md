# Plan Export – Schema Notes

Source: `packages/core/src/schema/nodes/*` and `packages/core/src/store/use-scene.ts`.

## Scene shape
- Flat dictionary: `useScene.nodes: Record<AnyNodeId, AnyNode>` with `rootNodeIds` (Site → Building → Level(s)).
- Parent/child is expressed via `parentId` and each node's `children: string[]` of ids.
- No single "Level contains walls/items" aggregate type; you must filter `nodes` by `parentId === levelId` (walls, zones, slabs, ...) and then items by `parentId === wallId` (or placed on a level/ceiling).

## Level (`LevelNode`, type = 'level')
- `id: \`level_${string}\``, `level: number`, `children: AnyNodeId[]`, `name?: string`.
- Container for WallNode, FenceNode, ZoneNode, SlabNode, CeilingNode, RoofNode, StairNode, ScanNode, GuideNode.
- Currently-selected level id: `useViewer.getState().selection.levelId` (from `@pascal-app/viewer`).

## Wall (`WallNode`, type = 'wall')
- `start: [number, number]`, `end: [number, number]` – 2D points in the level's local coordinate system (XZ plane projected to 2D; units = meters).
- `thickness?: number` (meters, optional — treat missing as default ~0.1).
- `height?: number` (meters).
- `children: ItemNode.id[]` — items placed on the wall. Doors/windows are NOT wall children; they reference a wall via `wallId`.

## Door (`DoorNode`, type = 'door')
- `position: [x, y, z]` in wall-local space; `rotation: [x, y, z]` radians.
- `wallId?: string` links to parent wall; `side?: 'front' | 'back'`.
- `width` (m), `height` (m).
- Swing: `hingesSide: 'left' | 'right'` and `swingDirection: 'inward' | 'outward'`. For the PlanPrimitive `swing` field we use `hingesSide` (maps to left/right).

## Window (`WindowNode`, type = 'window')
- Same pattern as door: `position`, `rotation`, `wallId`, `width`, `height`. No swing.

## Item (`ItemNode`, type = 'item')
- `position: [x, y, z]`, `rotation: [x, y, z]` radians, `scale: [x, y, z]`.
- Size: use `getScaledDimensions(item) => [w, h, d]` (meters). Exported from `@pascal-app/core`.
- `asset.name` (display label), `asset.category` (category field), `asset.tags?`.

## Coordinate system & units
- Three.js standard: Y-up, XZ = ground plane. Units are meters throughout.
- Plan view uses (x, z) as 2D (x, y). Wall `start`/`end` are already 2D in that plane.

## Building a `PlanLevel` from the store (for downstream projection.ts)
```
const levelId = useViewer.getState().selection.levelId
const nodes = useScene.getState().nodes
const level = nodes[levelId] as LevelNode
const walls = level.children.map(id => nodes[id]).filter(n => n?.type === 'wall')
const items = Object.values(nodes).filter(n => n.type === 'item' /* filter to this level via walk-up */)
const doors = Object.values(nodes).filter(n => n.type === 'door' && wallIdsOnLevel.has(n.wallId))
const windows = Object.values(nodes).filter(n => n.type === 'window' && wallIdsOnLevel.has(n.wallId))
```
