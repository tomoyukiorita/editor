import { describe, it, expect } from 'vitest'
import { buildPlanSvg, computeBBox, computeScale } from '../svg-builder'
import type { PlanPrimitive, SvgOptions } from '../types'

const DEFAULT_OPTS: SvgOptions = {
  paperSize: 'A3',
  orientation: 'landscape',
  showDimensions: true,
  title: 'Demo',
  levelName: 'L1',
  date: '2026-04-15',
}

describe('computeBBox', () => {
  it('covers all wall endpoints', () => {
    const bbox = computeBBox([
      { type: 'wall', x1: 0, y1: 0, x2: 5, y2: 0, thickness: 0.15 },
      { type: 'wall', x1: 5, y1: 0, x2: 5, y2: 3, thickness: 0.15 },
    ])
    expect(bbox).toEqual({ minX: 0, minY: 0, maxX: 5, maxY: 3 })
  })
  it('returns a unit box for empty input', () => {
    expect(computeBBox([])).toEqual({ minX: 0, minY: 0, maxX: 1, maxY: 1 })
  })
})

describe('computeScale', () => {
  it('returns 1:50 for an 8m x 5m drawing on A3 landscape', () => {
    // usable: 380mm x 257mm; drawing at 1:50 = 160mm x 100mm — fits
    expect(computeScale({ minX: 0, minY: 0, maxX: 8, maxY: 5 })).toBe(50)
  })
  it('returns 1:100 for a 30m x 20m drawing', () => {
    expect(computeScale({ minX: 0, minY: 0, maxX: 30, maxY: 20 })).toBe(100)
  })
  it('returns 1:200 for a 60m x 40m drawing', () => {
    expect(computeScale({ minX: 0, minY: 0, maxX: 60, maxY: 40 })).toBe(200)
  })
})

describe('buildPlanSvg', () => {
  it('emits an SVG root with viewBox and layer groups', () => {
    const primitives: PlanPrimitive[] = [
      { type: 'wall', x1: 0, y1: 0, x2: 5, y2: 0, thickness: 0.15 },
    ]
    const svg = buildPlanSvg(primitives, DEFAULT_OPTS)
    expect(svg).toMatch(/<svg[^>]*viewBox="/)
    expect(svg).toMatch(/<g id="walls"/)
    expect(svg).toMatch(/<g id="openings"/)
    expect(svg).toMatch(/<g id="items"/)
    expect(svg).toMatch(/<g id="title-block"/)
  })
  it('embeds title, levelName, date, and scale', () => {
    const svg = buildPlanSvg(
      [{ type: 'wall', x1: 0, y1: 0, x2: 1, y2: 0, thickness: 0.1 }],
      DEFAULT_OPTS,
    )
    expect(svg).toContain('Demo')
    expect(svg).toContain('L1')
    expect(svg).toContain('2026-04-15')
    expect(svg).toMatch(/S=1:\d+/)
  })
  it('converts meters to millimeters in emitted coordinates', () => {
    const svg = buildPlanSvg(
      [{ type: 'wall', x1: 0, y1: 0, x2: 5, y2: 0, thickness: 0.15 }],
      DEFAULT_OPTS,
    )
    // 5m wall -> 5000mm endpoint
    expect(svg).toMatch(/x2="5000"/)
    // 0.15m thickness -> 150mm
    expect(svg).toMatch(/stroke-width="150"/)
  })
  it('omits dimensions layer when showDimensions is false', () => {
    const svg = buildPlanSvg(
      [{ type: 'wall', x1: 0, y1: 0, x2: 1, y2: 0, thickness: 0.1 }],
      { ...DEFAULT_OPTS, showDimensions: false },
    )
    expect(svg).not.toMatch(/<g id="dimensions"/)
  })
})

describe('buildPlanSvg - snapshot', () => {
  it('renders a reference office layout', () => {
    const primitives: PlanPrimitive[] = [
      { type: 'wall', x1: 0, y1: 0, x2: 8, y2: 0, thickness: 0.15 },
      { type: 'wall', x1: 8, y1: 0, x2: 8, y2: 5, thickness: 0.15 },
      { type: 'wall', x1: 8, y1: 5, x2: 0, y2: 5, thickness: 0.15 },
      { type: 'wall', x1: 0, y1: 5, x2: 0, y2: 0, thickness: 0.15 },
      { type: 'door', x: 4, y: 0, width: 0.9, rotation: 0, swing: 'left' },
      { type: 'window', x: 8, y: 2.5, width: 1.2, rotation: Math.PI / 2 },
      { type: 'item', x: 2, y: 2, w: 1.4, d: 0.7, rotation: 0, label: 'Desk-1', category: 'desk' },
      { type: 'item', x: 2, y: 3, w: 0.5, d: 0.5, rotation: 0, label: 'Chair', category: 'chair' },
    ]
    const opts: SvgOptions = {
      paperSize: 'A3',
      orientation: 'landscape',
      showDimensions: true,
      title: 'サンプルオフィス',
      levelName: '1F',
      date: '2026-04-15',
    }
    const svg = buildPlanSvg(primitives, opts)
    expect(svg).toMatchSnapshot()
  })
})
