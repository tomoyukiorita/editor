import { DEFAULT_WALL_THICKNESS, getScaledDimensions } from '@pascal-app/core'
import type { PlanLevel, PlanPrimitive } from './types'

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
  return out
}
