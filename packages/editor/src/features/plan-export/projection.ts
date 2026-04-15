import { DEFAULT_WALL_THICKNESS, getScaledDimensions } from '@pascal-app/core'
import type { WallNode } from '@pascal-app/core'
import type { PlanLevel, PlanPrimitive } from './types'

function wallAngle(wall: WallNode): number {
  return Math.atan2(wall.end[1] - wall.start[1], wall.end[0] - wall.start[0])
}

/**
 * Pure projection from a `PlanLevel` (scene-graph view) into flat
 * `PlanPrimitive` entries suitable for SVG/PDF rendering.
 *
 * Coordinates are preserved in meters in the level's local XZ plane.
 * Unit conversion (m -> mm) is handled downstream in the svg-builder.
 */
export function projectLevelToPlan(level: PlanLevel): PlanPrimitive[] {
  const out: PlanPrimitive[] = []
  for (const w of level.walls) {
    out.push({
      type: 'wall',
      x1: w.start[0],
      y1: w.start[1],
      x2: w.end[0],
      y2: w.end[1],
      thickness: w.thickness ?? DEFAULT_WALL_THICKNESS,
    })
  }
  for (const it of level.items) {
    const [w, , d] = getScaledDimensions(it)
    out.push({
      type: 'item',
      x: it.position[0],
      y: it.position[2],
      w,
      d,
      rotation: it.rotation[1],
      label: it.asset.name,
      category: it.asset.category,
    })
  }
  const wallById = new Map<string, WallNode>(level.walls.map((w) => [w.id, w]))
  for (const d of level.doors) {
    const wall = d.wallId ? wallById.get(d.wallId) : undefined
    if (!wall) continue
    const angle = wallAngle(wall)
    const x = wall.start[0] + d.position[0] * Math.cos(angle)
    const y = wall.start[1] + d.position[0] * Math.sin(angle)
    out.push({
      type: 'door',
      x,
      y,
      width: d.width,
      rotation: angle,
      swing: d.hingesSide,
    })
  }
  for (const win of level.windows) {
    const wall = win.wallId ? wallById.get(win.wallId) : undefined
    if (!wall) continue
    const angle = wallAngle(wall)
    const x = wall.start[0] + win.position[0] * Math.cos(angle)
    const y = wall.start[1] + win.position[0] * Math.sin(angle)
    out.push({
      type: 'window',
      x,
      y,
      width: win.width,
      rotation: angle,
    })
  }
  return out
}
