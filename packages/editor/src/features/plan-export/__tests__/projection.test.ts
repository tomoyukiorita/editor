import { describe, it, expect } from 'vitest'
import type { LevelNode, WallNode } from '@pascal-app/core'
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
