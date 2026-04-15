import { describe, it, expect } from 'vitest'
import type { DoorNode, ItemNode, LevelNode, WallNode, WindowNode } from '@pascal-app/core'
import { projectLevelToPlan } from '../projection'
import type { PlanLevel } from '../types'

function makeLevel(walls: WallNode[]): PlanLevel {
  return {
    node: { id: 'level_1', type: 'level', level: 1, children: [] } as unknown as LevelNode,
    name: 'L1',
    walls,
    items: [],
    doors: [],
    windows: [],
  }
}

function wall(start: [number, number], end: [number, number], thickness?: number): WallNode {
  return {
    id: 'wall_x', type: 'wall', parentId: 'level_1', children: [],
    start, end, thickness,
    frontSide: 'unknown', backSide: 'unknown',
  } as unknown as WallNode
}

describe('projectLevelToPlan - walls', () => {
  it('projects a single straight wall (meters preserved, XZ plane)', () => {
    const level = makeLevel([wall([0, 0], [5, 0], 0.15)])
    expect(projectLevelToPlan(level)).toEqual([
      { type: 'wall', x1: 0, y1: 0, x2: 5, y2: 0, thickness: 0.15 },
    ])
  })

  it('preserves both endpoints', () => {
    const level = makeLevel([wall([1, 2], [3, 4], 0.1)])
    expect(projectLevelToPlan(level)).toEqual([
      { type: 'wall', x1: 1, y1: 2, x2: 3, y2: 4, thickness: 0.1 },
    ])
  })

  it('falls back to DEFAULT_WALL_THICKNESS when thickness is missing', async () => {
    const { DEFAULT_WALL_THICKNESS } = await import('@pascal-app/core')
    const level = makeLevel([wall([0, 0], [1, 0])])
    expect(projectLevelToPlan(level)).toEqual([
      { type: 'wall', x1: 0, y1: 0, x2: 1, y2: 0, thickness: DEFAULT_WALL_THICKNESS },
    ])
  })
})

function item(opts: {
  position: [number, number, number]
  rotation?: [number, number, number]
  scale?: [number, number, number]
  asset: { name: string; category: string; width: number; height: number; depth: number }
}): ItemNode {
  return {
    id: 'item_x', type: 'item', parentId: 'level_1', children: [],
    position: opts.position,
    rotation: opts.rotation ?? [0, 0, 0],
    scale: opts.scale ?? [1, 1, 1],
    asset: {
      name: opts.asset.name,
      category: opts.asset.category,
      dimensions: [opts.asset.width, opts.asset.height, opts.asset.depth],
      offset: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    },
  } as unknown as ItemNode
}

describe('projectLevelToPlan - items', () => {
  it('projects an item using getScaledDimensions and Y-axis rotation', () => {
    const level: PlanLevel = {
      node: { id: 'level_1', type: 'level', level: 1, children: [] } as unknown as LevelNode,
      name: 'L1', walls: [], doors: [], windows: [],
      items: [item({
        position: [2, 0, 3],
        rotation: [0, Math.PI / 2, 0],
        asset: { name: 'Desk-L', category: 'desk', width: 1.4, height: 0.72, depth: 0.7 },
      })],
    }
    expect(projectLevelToPlan(level)).toEqual([
      { type: 'item', x: 2, y: 3, w: 1.4, d: 0.7, rotation: Math.PI / 2, label: 'Desk-L', category: 'desk' },
    ])
  })

  it('applies scale via getScaledDimensions', () => {
    const level: PlanLevel = {
      node: { id: 'level_1', type: 'level', level: 1, children: [] } as unknown as LevelNode,
      name: 'L1', walls: [], doors: [], windows: [],
      items: [item({
        position: [0, 0, 0],
        scale: [2, 1, 3],
        asset: { name: 'Chair', category: 'chair', width: 0.5, height: 0.45, depth: 0.5 },
      })],
    }
    const [p] = projectLevelToPlan(level)
    expect(p).toMatchObject({ type: 'item', w: 1.0, d: 1.5, rotation: 0, label: 'Chair', category: 'chair' })
  })
})

function doorOn(wallId: string, localX: number, width: number, hingesSide: 'left' | 'right' = 'left'): DoorNode {
  return {
    id: 'door_x', type: 'door', parentId: wallId, children: [],
    position: [localX, 1.05, 0], rotation: [0, 0, 0],
    width, height: 2.1, wallId, hingesSide, swingDirection: 'inward',
    frameThickness: 0.05, frameDepth: 0.07, threshold: true, thresholdHeight: 0.02,
    segments: [], handle: true, handleHeight: 1.05, handleSide: 'right',
    contentPadding: [0.04, 0.04], doorCloser: false, panicBar: false, panicBarHeight: 1.0,
  } as unknown as DoorNode
}

function windowOn(wallId: string, localX: number, width: number): WindowNode {
  return {
    id: 'window_x', type: 'window', parentId: wallId, children: [],
    position: [localX, 1.0, 0], rotation: [0, 0, 0],
    width, height: 1.5, wallId,
    frameThickness: 0.05, frameDepth: 0.07,
    columnRatios: [1], rowRatios: [1],
    columnDividerThickness: 0.03, rowDividerThickness: 0.03,
    sill: true, sillDepth: 0.08, sillThickness: 0.03,
  } as unknown as WindowNode
}

describe('projectLevelToPlan - doors/windows', () => {
  it('projects a door on a horizontal wall using wall-local X', () => {
    const w = wall([0, 0], [5, 0], 0.15)
    w.id = 'wall_h' as any
    const level: PlanLevel = {
      node: { id: 'level_1', type: 'level', level: 1, children: [] } as unknown as LevelNode,
      name: 'L1', walls: [w], items: [], windows: [],
      doors: [doorOn('wall_h', 2, 0.9, 'left')],
    }
    expect(projectLevelToPlan(level)).toEqual([
      { type: 'wall', x1: 0, y1: 0, x2: 5, y2: 0, thickness: 0.15 },
      { type: 'door', x: 2, y: 0, width: 0.9, rotation: 0, swing: 'left' },
    ])
  })

  it('projects a window on a vertical wall (rotation = π/2)', () => {
    const w = wall([3, 0], [3, 4], 0.15)
    w.id = 'wall_v' as any
    const level: PlanLevel = {
      node: { id: 'level_1', type: 'level', level: 1, children: [] } as unknown as LevelNode,
      name: 'L1', walls: [w], items: [], doors: [],
      windows: [windowOn('wall_v', 2, 1.2)],
    }
    const [, win] = projectLevelToPlan(level)
    expect(win).toMatchObject({ type: 'window', width: 1.2, rotation: Math.PI / 2 })
    expect(win).toMatchObject({ x: 3, y: 2 })
  })

  it('skips doors/windows without a resolvable wallId', () => {
    const level: PlanLevel = {
      node: { id: 'level_1', type: 'level', level: 1, children: [] } as unknown as LevelNode,
      name: 'L1', walls: [], items: [],
      doors: [doorOn('missing', 1, 0.9)],
      windows: [windowOn('missing', 1, 1.2)],
    }
    expect(projectLevelToPlan(level)).toEqual([])
  })
})
