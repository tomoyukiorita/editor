import {
  A3_LANDSCAPE,
  type PaperBounds,
  type PlanPrimitive,
  type SvgOptions,
} from './types'

/**
 * Axis-aligned bounding box in **meters** (plan-space / XZ plane).
 * Downstream `computeScale` / `buildPlanSvg` convert to millimeters
 * when comparing against paper or emitting SVG coordinates.
 */
export interface BBox {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

const SCALE_CANDIDATES = [50, 100, 200] as const

/** Padding (in mm) around the drawing inside the SVG viewBox. */
const VIEWBOX_PADDING_MM = 2000
/** Additional space (mm) reserved below the drawing for the title block. */
const TITLE_BLOCK_HEIGHT_MM = 2500

/** Category -> fill color (hex) for item rectangles. */
function categoryFill(category: string): string {
  switch (category) {
    case 'desk':
      return '#F5E6C8'
    case 'chair':
      return '#D9D9D9'
    case 'storage':
      return '#D9C4A3'
    default:
      return '#FFFFFF'
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function radiansToDegrees(rad: number): number {
  return (rad * 180) / Math.PI
}

function fmt(n: number): string {
  // Round to 3 decimals, strip trailing zeros for compact SVG
  const r = Math.round(n * 1000) / 1000
  return Number.isInteger(r) ? r.toFixed(0) : String(r)
}

/**
 * Compute the bounding box (in meters) of all primitive extents.
 *
 * For items/doors/windows we only use the anchor point plus a rough extent
 * (width/depth) — enough to size the page. Empty input falls back to a
 * 1×1 unit box so scale math stays well-defined.
 */
export function computeBBox(primitives: PlanPrimitive[]): BBox {
  if (primitives.length === 0) {
    return { minX: 0, minY: 0, maxX: 1, maxY: 1 }
  }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const expand = (x: number, y: number) => {
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  for (const p of primitives) {
    if (p.type === 'wall') {
      expand(p.x1, p.y1)
      expand(p.x2, p.y2)
    } else if (p.type === 'item') {
      const r = Math.hypot(p.w, p.d) / 2
      expand(p.x - r, p.y - r)
      expand(p.x + r, p.y + r)
    } else {
      const r = p.width / 2
      expand(p.x - r, p.y - r)
      expand(p.x + r, p.y + r)
    }
  }
  return { minX, minY, maxX, maxY }
}

/**
 * Pick the smallest denominator in {50, 100, 200} such that the drawing
 * (bbox in meters) fits the paper's usable area (minus margins) in mm.
 * Falls back to 200 if nothing fits.
 */
export function computeScale(
  bbox: BBox,
  paper: PaperBounds = A3_LANDSCAPE,
): number {
  const widthM = Math.max(bbox.maxX - bbox.minX, 0.001)
  const heightM = Math.max(bbox.maxY - bbox.minY, 0.001)
  const usableW = paper.widthMm - paper.marginMm * 2
  const usableH = paper.heightMm - paper.marginMm * 2
  for (const s of SCALE_CANDIDATES) {
    // drawing size in mm at 1:s == (meters * 1000) / s
    const drawW = (widthM * 1000) / s
    const drawH = (heightM * 1000) / s
    if (drawW <= usableW && drawH <= usableH) return s
  }
  return 200
}

interface BuildContext {
  bboxMm: { minX: number; minY: number; maxX: number; maxY: number }
  viewBox: { x: number; y: number; w: number; h: number }
}

function makeContext(bbox: BBox): BuildContext {
  const bboxMm = {
    minX: bbox.minX * 1000,
    minY: bbox.minY * 1000,
    maxX: bbox.maxX * 1000,
    maxY: bbox.maxY * 1000,
  }
  const pad = VIEWBOX_PADDING_MM
  const x = bboxMm.minX - pad
  const y = bboxMm.minY - pad
  const w = bboxMm.maxX - bboxMm.minX + pad * 2
  const h = bboxMm.maxY - bboxMm.minY + pad * 2 + TITLE_BLOCK_HEIGHT_MM
  return { bboxMm, viewBox: { x, y, w, h } }
}

function renderWalls(primitives: PlanPrimitive[]): string {
  const parts: string[] = ['<g id="walls" stroke="#222" stroke-linecap="butt">']
  for (const p of primitives) {
    if (p.type !== 'wall') continue
    parts.push(
      `<line x1="${fmt(p.x1 * 1000)}" y1="${fmt(p.y1 * 1000)}" x2="${fmt(
        p.x2 * 1000,
      )}" y2="${fmt(p.y2 * 1000)}" stroke-width="${fmt(p.thickness * 1000)}"/>`,
    )
  }
  parts.push('</g>')
  return parts.join('')
}

function renderOpenings(primitives: PlanPrimitive[]): string {
  const parts: string[] = [
    '<g id="openings" fill="none" stroke="#222" stroke-width="30">',
  ]
  for (const p of primitives) {
    if (p.type === 'door') {
      const cx = p.x * 1000
      const cy = p.y * 1000
      const wMm = p.width * 1000
      const deg = radiansToDegrees(p.rotation)
      const sweepStart = p.swing === 'left' ? -wMm / 2 : wMm / 2
      parts.push(
        `<g transform="translate(${fmt(cx)} ${fmt(cy)}) rotate(${fmt(deg)})">`,
      )
      // door jamb line
      parts.push(
        `<line x1="${fmt(-wMm / 2)}" y1="0" x2="${fmt(wMm / 2)}" y2="0" stroke="#fff" stroke-width="80"/>`,
      )
      // swing arc
      parts.push(
        `<path d="M ${fmt(sweepStart)} 0 A ${fmt(wMm)} ${fmt(wMm)} 0 0 ${
          p.swing === 'left' ? 1 : 0
        } ${fmt(sweepStart + (p.swing === 'left' ? wMm : -wMm))} ${fmt(-wMm)}"/>`,
      )
      parts.push('</g>')
    } else if (p.type === 'window') {
      const cx = p.x * 1000
      const cy = p.y * 1000
      const wMm = p.width * 1000
      const deg = radiansToDegrees(p.rotation)
      parts.push(
        `<g transform="translate(${fmt(cx)} ${fmt(cy)}) rotate(${fmt(deg)})">`,
      )
      parts.push(
        `<rect x="${fmt(-wMm / 2)}" y="-60" width="${fmt(wMm)}" height="120" fill="#fff" stroke="#222" stroke-width="20"/>`,
      )
      parts.push(
        `<line x1="${fmt(-wMm / 2)}" y1="0" x2="${fmt(wMm / 2)}" y2="0" stroke="#222" stroke-width="20"/>`,
      )
      parts.push('</g>')
    }
  }
  parts.push('</g>')
  return parts.join('')
}

function renderItems(primitives: PlanPrimitive[]): string {
  const parts: string[] = [
    '<g id="items" stroke="#555" stroke-width="15" font-family="sans-serif" font-size="120">',
  ]
  for (const p of primitives) {
    if (p.type !== 'item') continue
    const cx = p.x * 1000
    const cy = p.y * 1000
    const wMm = p.w * 1000
    const dMm = p.d * 1000
    const deg = radiansToDegrees(p.rotation)
    const fill = categoryFill(p.category)
    parts.push(
      `<g transform="translate(${fmt(cx)} ${fmt(cy)}) rotate(${fmt(deg)})">`,
    )
    parts.push(
      `<rect x="${fmt(-wMm / 2)}" y="${fmt(-dMm / 2)}" width="${fmt(wMm)}" height="${fmt(dMm)}" fill="${fill}"/>`,
    )
    parts.push(
      `<text x="0" y="0" text-anchor="middle" dominant-baseline="middle" stroke="none" fill="#222">${escapeXml(p.label)}</text>`,
    )
    parts.push('</g>')
  }
  parts.push('</g>')
  return parts.join('')
}

function renderDimensions(ctx: BuildContext): string {
  const { bboxMm } = ctx
  const w = bboxMm.maxX - bboxMm.minX
  const h = bboxMm.maxY - bboxMm.minY
  const offset = 600
  const parts: string[] = [
    '<g id="dimensions" stroke="#333" stroke-width="10" fill="#333" font-family="sans-serif" font-size="140">',
  ]
  // horizontal (width) — above bbox
  const hy = bboxMm.minY - offset
  parts.push(
    `<line x1="${fmt(bboxMm.minX)}" y1="${fmt(hy)}" x2="${fmt(bboxMm.maxX)}" y2="${fmt(hy)}"/>`,
  )
  parts.push(
    `<text x="${fmt((bboxMm.minX + bboxMm.maxX) / 2)}" y="${fmt(hy - 80)}" text-anchor="middle" stroke="none">${fmt(w)} mm</text>`,
  )
  // vertical (height) — left of bbox
  const vx = bboxMm.minX - offset
  parts.push(
    `<line x1="${fmt(vx)}" y1="${fmt(bboxMm.minY)}" x2="${fmt(vx)}" y2="${fmt(bboxMm.maxY)}"/>`,
  )
  parts.push(
    `<text x="${fmt(vx - 80)}" y="${fmt((bboxMm.minY + bboxMm.maxY) / 2)}" text-anchor="end" dominant-baseline="middle" stroke="none">${fmt(h)} mm</text>`,
  )
  parts.push('</g>')
  return parts.join('')
}

function renderNorthMark(ctx: BuildContext): string {
  const { bboxMm } = ctx
  const cx = bboxMm.minX - 1200
  const cy = bboxMm.minY - 1200
  const r = 300
  const parts: string[] = [
    `<g id="north-mark" transform="translate(${fmt(cx)} ${fmt(cy)})" font-family="sans-serif" font-size="200">`,
  ]
  parts.push(
    `<circle cx="0" cy="0" r="${fmt(r)}" fill="#fff" stroke="#222" stroke-width="15"/>`,
  )
  // arrow pointing up (SVG y-down, so "up" is -y)
  parts.push(
    `<path d="M 0 ${fmt(-r)} L 80 ${fmt(-r + 200)} L -80 ${fmt(-r + 200)} Z" fill="#222"/>`,
  )
  parts.push(
    `<text x="0" y="${fmt(r - 40)}" text-anchor="middle" stroke="none" fill="#222">N</text>`,
  )
  parts.push('</g>')
  return parts.join('')
}

function renderTitleBlock(ctx: BuildContext, opts: SvgOptions, scale: number): string {
  const { bboxMm, viewBox } = ctx
  const tbW = 6000
  const tbH = 1800
  const tbX = bboxMm.maxX - tbW
  const tbY = bboxMm.maxY + VIEWBOX_PADDING_MM - tbH - 200
  // ensure title block fits within viewBox — position relative to viewBox bottom right
  const boxX = viewBox.x + viewBox.w - tbW - 400
  const boxY = viewBox.y + viewBox.h - tbH - 400
  const _ = { tbX, tbY } // silence: kept for reference
  void _
  const parts: string[] = [
    `<g id="title-block" font-family="sans-serif" transform="translate(${fmt(boxX)} ${fmt(boxY)})">`,
  ]
  parts.push(
    `<rect x="0" y="0" width="${fmt(tbW)}" height="${fmt(tbH)}" fill="#fff" stroke="#222" stroke-width="15"/>`,
  )
  parts.push(
    `<text x="150" y="420" font-size="280" fill="#222">${escapeXml(opts.title)}</text>`,
  )
  parts.push(
    `<text x="150" y="820" font-size="200" fill="#333">Level: ${escapeXml(opts.levelName)}</text>`,
  )
  parts.push(
    `<text x="150" y="1150" font-size="200" fill="#333">Date: ${escapeXml(opts.date)}</text>`,
  )
  parts.push(
    `<text x="150" y="1480" font-size="220" fill="#222">S=1:${scale}</text>`,
  )
  parts.push('</g>')
  return parts.join('')
}

/**
 * Build a complete SVG (as a string) for the given plan primitives.
 *
 * - Input primitives are in meters; emitted coordinates are in millimeters.
 * - Layers emitted in draw order: walls -> openings -> items -> dimensions -> north -> title block.
 * - Dimensions layer is omitted when `opts.showDimensions` is false.
 */
export function buildPlanSvg(
  primitives: PlanPrimitive[],
  opts: SvgOptions,
  paper: PaperBounds = A3_LANDSCAPE,
): string {
  const bbox = computeBBox(primitives)
  const scale = computeScale(bbox, paper)
  const ctx = makeContext(bbox)
  const { viewBox } = ctx

  const layers: string[] = []
  layers.push(renderWalls(primitives))
  layers.push(renderOpenings(primitives))
  layers.push(renderItems(primitives))
  if (opts.showDimensions) {
    layers.push(renderDimensions(ctx))
  }
  layers.push(renderNorthMark(ctx))
  layers.push(renderTitleBlock(ctx, opts, scale))

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" ` +
    `viewBox="${fmt(viewBox.x)} ${fmt(viewBox.y)} ${fmt(viewBox.w)} ${fmt(viewBox.h)}" ` +
    `preserveAspectRatio="xMidYMid meet">` +
    layers.join('') +
    `</svg>`
  )
}
