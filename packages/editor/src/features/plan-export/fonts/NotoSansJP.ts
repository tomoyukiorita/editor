// Loads Noto Sans JP once and registers it with a jsPDF instance so Japanese
// text renders correctly in exported PDFs. Cached across calls.

let cached: string | null = null

async function loadFontBase64(): Promise<string> {
  if (cached) return cached
  const res = await fetch('/fonts/NotoSansJP-Regular.ttf')
  if (!res.ok) throw new Error(`Failed to load font: ${res.status}`)
  const buf = await res.arrayBuffer()
  const bytes = new Uint8Array(buf)
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]!)
  cached = btoa(binary)
  return cached
}

type JsPdfLike = {
  addFileToVFS: (filename: string, data: string) => void
  addFont: (filename: string, fontName: string, style: string) => void
  setFont: (fontName: string) => void
}

export async function registerNotoSansJP(doc: JsPdfLike): Promise<void> {
  const b64 = await loadFontBase64()
  doc.addFileToVFS('NotoSansJP-Regular.ttf', b64)
  doc.addFont('NotoSansJP-Regular.ttf', 'NotoSansJP', 'normal')
  doc.setFont('NotoSansJP')
}
