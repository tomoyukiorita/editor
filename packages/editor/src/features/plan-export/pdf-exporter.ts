import { jsPDF } from 'jspdf'
import { svg2pdf } from 'svg2pdf.js'
import { registerNotoSansJP } from './fonts/NotoSansJP'

export interface PdfExportInput {
  svgString: string
  filename: string
}

/**
 * Renders an SVG plan string as an A3-landscape PDF and triggers a download.
 * The SVG is parsed into a detached DOM node and drawn via svg2pdf.js, which
 * requires the element to be in the document to measure text — we attach an
 * off-screen container and remove it after export.
 */
export async function exportPlanPdf({ svgString, filename }: PdfExportInput): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' })
  await registerNotoSansJP(doc)

  const parser = new DOMParser()
  const svgEl = parser.parseFromString(svgString, 'image/svg+xml')
    .documentElement as unknown as SVGSVGElement

  const container = document.createElement('div')
  container.style.position = 'absolute'
  container.style.left = '-99999px'
  container.appendChild(svgEl)
  document.body.appendChild(container)

  try {
    await svg2pdf(svgEl, doc, { x: 20, y: 20, width: 380, height: 257 })
    doc.save(filename)
  } finally {
    document.body.removeChild(container)
  }
}
