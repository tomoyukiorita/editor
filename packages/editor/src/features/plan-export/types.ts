import type {
  DoorNode,
  ItemNode,
  LevelNode,
  WallNode,
  WindowNode,
} from '@pascal-app/core'

/**
 * Stable alias for the pascalorg level-equivalent type.
 *
 * In this codebase, a "level" is represented by `LevelNode` but it does NOT
 * directly contain walls/items/doors/windows as nested objects — those live in
 * the flat `useScene.nodes` dictionary and are linked via `parentId` / `wallId`.
 *
 * `PlanLevel` is therefore an input interface that downstream modules
 * (projection.ts, svg-builder.ts) consume. See SCHEMA_NOTES.md for how to
 * compose it from the store.
 */
export interface PlanLevel {
  /** The underlying level node (for id/level number). */
  node: LevelNode
  /** Display name for the level (falls back from `node.name` or `Level N`). */
  name: string
  /** All walls that belong to this level. */
  walls: WallNode[]
  /** All furniture/items placed on this level (including wall-attached items). */
  items: ItemNode[]
  /** All doors whose `wallId` references a wall on this level. */
  doors: DoorNode[]
  /** All windows whose `wallId` references a wall on this level. */
  windows: WindowNode[]
}

/**
 * Normalized, 2D plan-space primitive for SVG/PDF rendering.
 *
 * All coordinates are in meters, in the level's local XZ plane
 * (x = Three.js x, y = Three.js z). Rotations are radians unless noted.
 */
export type PlanPrimitive =
  | {
      type: 'wall'
      x1: number
      y1: number
      x2: number
      y2: number
      thickness: number
    }
  | {
      type: 'door'
      x: number
      y: number
      width: number
      rotation: number
      swing: 'left' | 'right'
    }
  | {
      type: 'window'
      x: number
      y: number
      width: number
      rotation: number
    }
  | {
      type: 'item'
      x: number
      y: number
      w: number
      d: number
      rotation: number
      label: string
      category: string
    }

export interface SvgOptions {
  paperSize: 'A3'
  orientation: 'landscape'
  showDimensions: boolean
  title: string
  levelName: string
  date: string
}

export interface PaperBounds {
  widthMm: number
  heightMm: number
  marginMm: number
}

export const A3_LANDSCAPE: PaperBounds = {
  widthMm: 420,
  heightMm: 297,
  marginMm: 20,
}
