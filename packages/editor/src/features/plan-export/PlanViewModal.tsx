'use client'

import {
  useScene,
  type AnyNode,
  type DoorNode,
  type ItemNode,
  type LevelNode,
  type WallNode,
  type WindowNode,
} from '@pascal-app/core'
import { useViewer } from '@pascal-app/viewer'
import { useMemo } from 'react'
import { exportPlanPdf } from './pdf-exporter'
import { PlanViewCanvas } from './PlanViewCanvas'
import { projectLevelToPlan } from './projection'
import { buildPlanSvg, computeBBox, computeScale } from './svg-builder'
import type { PlanLevel, SvgOptions } from './types'

function buildPlanLevel(
  nodes: Record<string, AnyNode>,
  levelId: string | null,
): PlanLevel | null {
  if (!levelId) return null
  const level = nodes[levelId]
  if (!level || level.type !== 'level') return null
  const l = level as LevelNode

  const walls: WallNode[] = []
  for (const childId of l.children ?? []) {
    const n = nodes[childId]
    if (n?.type === 'wall') walls.push(n as WallNode)
  }
  const wallIds = new Set<string>(walls.map((w) => w.id))

  const items: ItemNode[] = []
  const doors: DoorNode[] = []
  const windows: WindowNode[] = []
  for (const n of Object.values(nodes)) {
    if (!n) continue
    if (n.type === 'item') {
      const parentId = (n as ItemNode).parentId
      if ((parentId && wallIds.has(parentId)) || parentId === levelId) {
        items.push(n as ItemNode)
      }
    } else if (n.type === 'door') {
      const wallId = (n as DoorNode).wallId
      if (wallId && wallIds.has(wallId)) doors.push(n as DoorNode)
    } else if (n.type === 'window') {
      const wallId = (n as WindowNode).wallId
      if (wallId && wallIds.has(wallId)) windows.push(n as WindowNode)
    }
  }

  const name = l.name ?? `Level ${l.level ?? ''}`.trim()

  return {
    node: l,
    name,
    walls,
    items,
    doors,
    windows,
  }
}

interface Props {
  open: boolean
  onClose: () => void
}

export function PlanViewModal({ open, onClose }: Props) {
  const nodes = useScene((s) => s.nodes)
  const levelId = useViewer((s) => s.selection.levelId)

  const { svgString, hasContent, filename, oversized } = useMemo(() => {
    const planLevel = buildPlanLevel(nodes, levelId)
    if (!planLevel)
      return {
        svgString: '',
        hasContent: false,
        filename: '',
        oversized: false,
      }
    const primitives = projectLevelToPlan(planLevel)
    const opts: SvgOptions = {
      paperSize: 'A3',
      orientation: 'landscape',
      showDimensions: true,
      title: 'Plan',
      levelName: planLevel.name,
      date: new Date().toISOString().slice(0, 10),
    }
    const svg = buildPlanSvg(primitives, opts)
    const date = opts.date.replace(/-/g, '')
    const bbox = computeBBox(primitives)
    const scale = computeScale(bbox)
    const drawWidthMm = (bbox.maxX - bbox.minX) * 1000
    const drawHeightMm = (bbox.maxY - bbox.minY) * 1000
    const oversized =
      scale === 200 && (drawWidthMm > 380 * 200 || drawHeightMm > 257 * 200)
    return {
      svgString: svg,
      hasContent: primitives.length > 0,
      filename: `plan_${planLevel.name}_${date}.pdf`,
      oversized,
    }
  }, [nodes, levelId])

  if (!open) return null

  const handleExportPdf = async () => {
    if (!hasContent) return
    await exportPlanPdf({ svgString, filename })
  }

  const handleExportSvg = () => {
    if (!hasContent) return
    const blob = new Blob([svgString], { type: 'image/svg+xml' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename.replace(/\.pdf$/, '.svg')
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.5)',
        zIndex: 1000,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          padding: 12,
          background: '#fff',
          display: 'flex',
          gap: 8,
          alignItems: 'center',
        }}
      >
        <strong>平面図</strong>
        <button
          onClick={handleExportPdf}
          disabled={!hasContent}
          data-testid="plan-export-pdf"
        >
          PDF をエクスポート
        </button>
        <button
          onClick={handleExportSvg}
          disabled={!hasContent}
          data-testid="plan-export-svg"
        >
          SVG をダウンロード
        </button>
        <div style={{ marginLeft: 'auto' }}>
          <button onClick={onClose} data-testid="plan-close">
            閉じる
          </button>
        </div>
      </div>
      {oversized && hasContent && (
        <div
          data-testid="plan-oversized-warning"
          style={{
            padding: 12,
            background: '#fff3cd',
            color: '#664d03',
            borderBottom: '1px solid #ffecb5',
            fontSize: 14,
          }}
        >
          警告: 用紙サイズ(A3)に収まらない可能性があります。1:200
          で強制出力します。
        </div>
      )}
      <div style={{ flex: 1, background: '#fafafa' }}>
        {hasContent ? (
          <PlanViewCanvas svgString={svgString} />
        ) : (
          <div style={{ padding: 32, textAlign: 'center' }}>
            このフロアに配置オブジェクトがありません
          </div>
        )}
      </div>
    </div>
  )
}
