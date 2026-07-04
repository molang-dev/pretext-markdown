import type { SectionLayout, LayoutLine, LayoutRun, SpanStyle, SectionLineCol } from './layout'
import { PH } from './layout'
import type { MdSearchMatch } from './search'
import 'canvas-img'

export type { SectionLineCol }
export type SelectionRange = { anchor: SectionLineCol; head: SectionLineCol }

const BG = '#1e1e1e'
const FG = '#d4d4d4'
const HEADING_FG = '#e8e8e8'
const CODE_BG = '#2a2a2a'
const CODE_FG = '#d4d4d4'
const BQ_BAR = '#4a9eff'
const ALERT_COLORS: Record<string, string> = {
  note: '#4a9eff',
  tip: '#3fb950',
  important: '#a371f7',
  warning: '#d29922',
  caution: '#f85149',
}
const BQ_FG = '#9ca3af'
const HR_COLOR = 'rgba(255,255,255,0.12)'
const SELECTION_BG = '#264f78'
const SEARCH_MATCH_BG = 'rgba(220,200,60,0.28)'
const SEARCH_CURRENT_BG = 'rgba(255,140,0,0.5)'
const UNDERLINE_COLOR = 'rgba(255,255,255,0.12)'
const INLINE_CODE_BG = 'rgba(255,255,255,0.08)'
const INLINE_CODE_FG = '#ce9178'
const BULLET_FG = '#6e7681'
const TABLE_HEADER_BG = 'rgba(255,255,255,0.06)'
const TABLE_BORDER = 'rgba(255,255,255,0.15)'

function spanFont(style: SpanStyle, size: number, family: string): string {
  switch (style) {
    case 'bold': return `bold ${size}px ${family}`
    case 'italic': return `italic ${size}px ${family}`
    case 'bold-italic': return `bold italic ${size}px ${family}`
    default: return `${size}px ${family}`
  }
}

function normalizeSelection(sel: SelectionRange): [SectionLineCol, SectionLineCol] {
  const { anchor: a, head: b } = sel
  const before =
    a.sectionIdx < b.sectionIdx ||
    (a.sectionIdx === b.sectionIdx && (a.line < b.line || (a.line === b.line && a.col <= b.col)))
  return before ? [a, b] : [b, a]
}

function lineSelXRange(line: LayoutLine, colStart: number, colEnd: number): [number, number] {
  let startX = line.x0
  let endX = line.x0
  let col = 0
  let foundStart = colStart === 0

  for (const run of line.runs) {
    for (let i = 0; i < run.text.length; i++) {
      if (col === colStart) { startX = run.charX[i]; foundStart = true }
      if (col === colEnd) { endX = run.charX[i]; return [startX, endX] }
      col++
    }
  }

  const lastRun = line.runs[line.runs.length - 1]
  if (lastRun) endX = lastRun.charX[lastRun.charX.length - 1]
  if (!foundStart) startX = endX
  return [startX, endX]
}

function drawRun(
  ctx: CanvasRenderingContext2D,
  run: LayoutRun,
  textY: number,
  fontSize: number,
  fontFamily: string,
  color: string,
): void {
  ctx.font = spanFont(run.style, fontSize, fontFamily)
  if (run.style === 'inlinecode') {
    const pad = 3
    const x0 = run.charX[0] - pad
    const x1 = run.charX[run.charX.length - 1] + pad
    ctx.fillStyle = INLINE_CODE_BG
    ctx.fillRect(x0, textY - pad, x1 - x0, fontSize + pad * 2)
    ctx.fillStyle = INLINE_CODE_FG
  } else {
    ctx.fillStyle = run.color ?? color
  }
  ctx.fillText(run.text, run.x, textY)
}

/** Render one section's layout block. dy = sectionStartY - scrollTop (canvas-relative offset). */
function renderSectionBlock(
  ctx: CanvasRenderingContext2D,
  section: SectionLayout,
  sectionIdx: number,
  dy: number,
  w: number,
  h: number,
  selStart: SectionLineCol | null,
  selEnd: SectionLineCol | null,
  fontSize: number,
  fontFamily: string,
  searchHighlights: MdSearchMatch[] | undefined,
  searchCurrentIdx: number,
): void {
  const block = section.layoutBlock

  if (block.kind === 'hr') {
    const y = block.y + dy
    if (y >= -2 && y <= h + 2) {
      ctx.fillStyle = HR_COLOR
      ctx.fillRect(24, y, w - 48, 1)
    }
    return
  }

  const y0 = block.y0 + dy
  const y1 = block.y1 + dy
  if (y1 < 0 || y0 > h) return

  if (block.kind === 'code') {
    ctx.fillStyle = CODE_BG
    ctx.fillRect(block.bgX, block.bgY + dy, block.bgW, block.bgH)
  }

  if (block.kind === 'blockquote') {
    const barColor = block.alertType
      ? (ALERT_COLORS[block.alertType.toLowerCase()] ?? BQ_BAR)
      : BQ_BAR
    ctx.fillStyle = barColor
    ctx.fillRect(block.barX, block.barY + dy, 3, block.barH)
  }

  if (block.kind === 'placeholder') {
    const drawY = block.y0 + dy
    const drawH = block.y1 - block.y0 - 8
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'
    ctx.lineWidth = 1
    ctx.strokeRect(PH, drawY, w - PH * 2, drawH)
    ctx.fillStyle = 'rgba(255,255,255,0.25)'
    ctx.font = `12px sans-serif`
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillText(block.label, w / 2, drawY + drawH / 2)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    return
  }

  if (block.kind === 'heading' && block.underline) {
    const { x, y, w: uw } = block.underline
    ctx.fillStyle = UNDERLINE_COLOR
    ctx.fillRect(x, y + dy, uw, 1)
  }

  if (block.kind === 'list') {
    ctx.font = `${fontSize}px ${fontFamily}`
    ctx.fillStyle = BULLET_FG
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    for (const b of block.bullets) {
      const textY = b.y + dy + Math.floor((b.lh - fontSize) / 2)
      ctx.fillText(b.text, b.x, textY)
    }
  }

  if (block.kind === 'table') {
    const { tableX, tableW, colXs, rowYs, rowH, numCols } = block
    const totalH = rowYs.length * rowH
    ctx.fillStyle = TABLE_HEADER_BG
    ctx.fillRect(tableX, rowYs[0] + dy, tableW, rowH)
    ctx.fillStyle = TABLE_BORDER
    for (const ry of rowYs) ctx.fillRect(tableX, ry + dy, tableW, 1)
    ctx.fillRect(tableX, rowYs[0] + dy + totalH, tableW, 1)
    ctx.fillRect(tableX, rowYs[0] + dy, 1, totalH + 1)
    ctx.fillRect(tableX + tableW - 1, rowYs[0] + dy, 1, totalH + 1)
    for (let c = 1; c < numCols; c++) {
      ctx.fillRect(colXs[c], rowYs[0] + dy, 1, totalH)
    }
  }

  const fgColor =
    block.kind === 'heading' ? HEADING_FG :
    block.kind === 'blockquote' ? BQ_FG :
    block.kind === 'code' ? CODE_FG : FG

  const blockFontSize =
    block.kind === 'heading'
      ? ({ 1: 26, 2: 20, 3: 16 } as const)[block.level]
      : fontSize

  // Determine if this section has any selection
  const inSel = selStart && selEnd && (
    sectionIdx > selStart.sectionIdx && sectionIdx < selEnd.sectionIdx ||
    sectionIdx === selStart.sectionIdx ||
    sectionIdx === selEnd.sectionIdx
  )

  for (let li = 0; li < block.lines.length; li++) {
    const line = block.lines[li]
    const ly = line.y + dy
    if (ly + line.lh < 0 || ly > h) continue

    // Search match highlights (drawn under selection)
    if (searchHighlights) {
      for (let mi = 0; mi < searchHighlights.length; mi++) {
        const m = searchHighlights[mi]
        if (m.sectionIdx !== sectionIdx || m.lineIdx !== li) continue
        const [sx, ex] = lineSelXRange(line, m.colStart, m.colEnd)
        if (ex > sx) {
          ctx.fillStyle = mi === searchCurrentIdx ? SEARCH_CURRENT_BG : SEARCH_MATCH_BG
          ctx.fillRect(sx, ly, ex - sx, line.lh)
        }
      }
    }

    if (inSel && selStart && selEnd) {
      const isStartSec = sectionIdx === selStart.sectionIdx
      const isEndSec = sectionIdx === selEnd.sectionIdx
      const lineInSel =
        (!isStartSec || li >= selStart.line) &&
        (!isEndSec || li <= selEnd.line)
      if (lineInSel) {
        const colA = (isStartSec && li === selStart.line) ? selStart.col : 0
        const colB = (isEndSec && li === selEnd.line) ? selEnd.col : line.plainText.length
        const [sx, ex] = lineSelXRange(line, colA, colB)
        if (ex > sx) {
          ctx.fillStyle = SELECTION_BG
          ctx.fillRect(sx, ly, ex - sx, line.lh)
        }
      }
    }

    if (line.imageHref) {
      const imgH = line.lh - 8
      ctx.fillStyle = 'rgba(255,255,255,0.04)'
      ctx.fillRect(PH, ly, w - PH * 2, imgH)
      ctx.drawImageCORS(line.imageHref, PH, ly, w - PH * 2, imgH)
      continue
    }

    const textY = ly + Math.floor((line.lh - blockFontSize) / 2)
    ctx.textBaseline = 'top'
    ctx.textAlign = 'left'

    if (block.kind === 'code') {
      for (const run of block.lines[li].runs) drawRun(ctx, run, textY, blockFontSize, 'monospace', fgColor)
    } else {
      for (const run of line.runs) drawRun(ctx, run, textY, blockFontSize, fontFamily, fgColor)
    }
  }
}

export function renderMarkdown(params: {
  canvas: HTMLCanvasElement
  sections: Array<{ layout: SectionLayout; startY: number; sectionIdx: number }>
  scrollTop: number
  selection: SelectionRange | null
  fontSize: number
  fontFamily: string
  searchHighlights?: MdSearchMatch[]
  searchCurrentIdx?: number
}): void {
  const { canvas, sections, scrollTop, selection, fontSize, fontFamily, searchHighlights, searchCurrentIdx = -1 } = params
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const dpr = window.devicePixelRatio || 1
  const w = canvas.width / dpr
  const h = canvas.height / dpr

  ctx.save()
  ctx.scale(dpr, dpr)
  ctx.fillStyle = BG
  ctx.fillRect(0, 0, w, h)

  const [selStart, selEnd] = selection ? normalizeSelection(selection) : [null, null]

  for (const { layout, startY, sectionIdx } of sections) {
    const dy = startY - scrollTop
    renderSectionBlock(ctx, layout, sectionIdx, dy, w, h, selStart, selEnd, fontSize, fontFamily, searchHighlights, searchCurrentIdx)
  }

  ctx.restore()
}
