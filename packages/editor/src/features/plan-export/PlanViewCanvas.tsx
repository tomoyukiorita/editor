'use client'

import { useEffect, useRef } from 'react'
import svgPanZoom from 'svg-pan-zoom'

interface Props {
  svgString: string
}

export function PlanViewCanvas({ svgString }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    el.innerHTML = svgString
    const svg = el.querySelector('svg')
    if (!svg) return
    svg.setAttribute('width', '100%')
    svg.setAttribute('height', '100%')
    const pz = svgPanZoom(svg as unknown as SVGElement, {
      zoomEnabled: true,
      controlIconsEnabled: true,
      fit: true,
      center: true,
      minZoom: 0.1,
      maxZoom: 20,
    })
    return () => {
      pz.destroy()
    }
  }, [svgString])

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
}
