import type { InlineSpan, MarkdownBlock } from './parser'

export type SpanStyle = 'normal' | 'bold' | 'italic' | 'bold-italic' | 'inlinecode'

export type LayoutRun = {
  text: string
  style: SpanStyle
  x: number
  charX: number[]
}

export type LayoutLine = {
  runs: LayoutRun[]
  plainText: string
  lineIdx: number       // 0-based visual line within the section
  x0: number
  y: number             // relative to section top
  lh: number
  sourceLine?: number      // code blocks: index of source line in the code text
  sourceColOffset?: number // code blocks: char offset within source line where this visual line starts
}

export type LayoutBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; lines: LayoutLine[]; y0: number; y1: number; underline?: { x: number; y: number; w: number } }
  | { kind: 'paragraph'; lines: LayoutLine[]; y0: number; y1: number }
  | { kind: 'code'; lines: LayoutLine[]; y0: number; y1: number; bgX: number; bgY: number; bgW: number; bgH: number; lang: string }
  | { kind: 'blockquote'; lines: LayoutLine[]; y0: number; y1: number; barX: number; barY: number; barH: number }
  | { kind: 'list'; ordered: boolean; lines: LayoutLine[]; y0: number; y1: number; bullets: Array<{ text: string; x: number; y: number; lh: number }> }
  | { kind: 'table'; lines: LayoutLine[]; y0: number; y1: number; tableX: number; tableW: number; colXs: number[]; colWidth: number; rowYs: number[]; rowH: number; numCols: number }
  | { kind: 'image'; lines: LayoutLine[]; y0: number; y1: number; href: string; alt: string; imgX: number; imgY: number; imgW: number; imgH: number }
  | { kind: 'hr'; y: number }

/** Per-section layout. All Y coords are relative to the section top (start from 0). */
export type SectionLayout = {
  layoutBlock: LayoutBlock
  lines: LayoutLine[]
  height: number
}

/** Position within a section for selection/hit-testing. */
export type SectionLineCol = { sectionIdx: number; line: number; col: number }

const PH = 24
const PV = 20
const GAP = 14
const CODE_PAD = 12
const BQ_INDENT = 20
const BQ_BAR_W = 3
const LIST_INDENT = 28
const NESTED_INDENT = 16
const BULLET_X_OFFSET = 10
const TABLE_CELL_PAD_H = 8
const TABLE_CELL_PAD_V = 6
const IMAGE_PLACEHOLDER_H = 200

const HEADING_FONT_SIZE: Record<1 | 2 | 3, number> = { 1: 26, 2: 20, 3: 16 }
const HEADING_LH: Record<1 | 2 | 3, number> = { 1: 38, 2: 30, 3: 24 }
const HEADING_TOP_GAP: Record<1 | 2 | 3, number> = { 1: 24, 2: 18, 3: 14 }
const HEADING_BOT_GAP: Record<1 | 2 | 3, number> = { 1: 12, 2: 10, 3: 8 }

export { PV }

function spanFont(style: SpanStyle, size: number, family: string): string {
  switch (style) {
    case 'bold': return `bold ${size}px ${family}`
    case 'italic': return `italic ${size}px ${family}`
    case 'bold-italic': return `bold italic ${size}px ${family}`
    default: return `${size}px ${family}`
  }
}

type Atom = { text: string; style: SpanStyle; width: number }

function spansToAtoms(
  ctx: CanvasRenderingContext2D,
  spans: InlineSpan[],
  fontSize: number,
  fontFamily: string,
): Atom[] {
  const atoms: Atom[] = []
  for (const span of spans) {
    const style: SpanStyle =
      span.type === 'bold' ? 'bold' :
      span.type === 'italic' ? 'italic' :
      span.type === 'bold-italic' ? 'bold-italic' :
      span.type === 'code' ? 'inlinecode' : 'normal'
    ctx.font = spanFont(style, fontSize, fontFamily)
    const parts = span.text.split(/(\s+)/)
    for (const part of parts) {
      if (part === '') continue
      atoms.push({ text: part, style, width: ctx.measureText(part).width })
    }
  }
  return atoms
}

function packAtoms(atoms: Atom[], maxWidth: number): Atom[][] {
  const lines: Atom[][] = []
  let cur: Atom[] = []
  let curW = 0
  const isWS = (a: Atom) => /^\s+$/.test(a.text)

  for (const atom of atoms) {
    if (cur.length === 0 && isWS(atom)) continue
    if (curW + atom.width > maxWidth && cur.length > 0 && !isWS(atom)) {
      while (cur.length > 0 && isWS(cur[cur.length - 1])) cur.pop()
      if (cur.length > 0) lines.push(cur)
      cur = []
      curW = 0
    }
    cur.push(atom)
    curW += atom.width
  }
  while (cur.length > 0 && isWS(cur[cur.length - 1])) cur.pop()
  if (cur.length > 0) lines.push(cur)
  if (lines.length === 0) lines.push([])
  return lines
}

function buildLayoutLine(
  ctx: CanvasRenderingContext2D,
  atoms: Atom[],
  x0: number,
  y: number,
  lh: number,
  fontSize: number,
  fontFamily: string,
  lineIdx: number,
): LayoutLine {
  const runs: LayoutRun[] = []
  let xOff = x0
  let plainText = ''

  for (const atom of atoms) {
    ctx.font = spanFont(atom.style, fontSize, fontFamily)
    const charX: number[] = []
    const runX = xOff
    for (const ch of atom.text) {
      charX.push(xOff)
      xOff += ctx.measureText(ch).width
    }
    charX.push(xOff)
    runs.push({ text: atom.text, style: atom.style, x: runX, charX })
    plainText += atom.text
  }

  return { runs, plainText, lineIdx, x0, y, lh }
}

function wrapSpans(
  ctx: CanvasRenderingContext2D,
  spans: InlineSpan[],
  x0: number,
  maxWidth: number,
  startY: number,
  lh: number,
  fontSize: number,
  fontFamily: string,
  lineList: LayoutLine[],
): number {
  const atoms = spansToAtoms(ctx, spans, fontSize, fontFamily)
  const packed = packAtoms(atoms, maxWidth)
  let y = startY
  for (const row of packed) {
    const line = buildLayoutLine(ctx, row, x0, y, lh, fontSize, fontFamily, lineList.length)
    lineList.push(line)
    y += lh
  }
  return y
}

/**
 * Layout a single MarkdownBlock. All Y coordinates in the result are relative
 * to the section top (start at 0). lineIdx in LayoutLines is local (0-based).
 */
export function layoutSingleBlock(
  ctx: CanvasRenderingContext2D,
  block: MarkdownBlock,
  canvasWidth: number,
  fontSize: number,
  fontFamily: string,
): SectionLayout {
  const lh = Math.round(fontSize * 1.6)
  const contentW = canvasWidth - PH * 2
  const lines: LayoutLine[] = []
  let y = 0
  let layoutBlock: LayoutBlock

  if (block.kind === 'heading') {
    const fs = HEADING_FONT_SIZE[block.level]
    const hlh = HEADING_LH[block.level]
    const topGap = HEADING_TOP_GAP[block.level]
    const botGap = HEADING_BOT_GAP[block.level]
    y += topGap
    const y0 = y
    y = wrapSpans(ctx, block.spans, PH, contentW, y, hlh, fs, fontFamily, lines)
    const underline = block.level <= 2 ? { x: PH, y: y + 6, w: contentW } : undefined
    y += botGap
    const y1 = y
    if (block.level <= 2) y += 4
    layoutBlock = { kind: 'heading', level: block.level, lines, y0, y1, underline }

  } else if (block.kind === 'paragraph') {
    const y0 = 0
    y = wrapSpans(ctx, block.spans, PH, contentW, 0, lh, fontSize, fontFamily, lines)
    y += GAP
    layoutBlock = { kind: 'paragraph', lines, y0, y1: y }

  } else if (block.kind === 'code') {
    y += 4
    const bgY = y
    y += CODE_PAD
    const codeLines = block.text.split('\n')
    ctx.font = `${fontSize}px ${fontFamily}`
    const codeLh = Math.round(fontSize * 1.5)
    const codeContentW = contentW - CODE_PAD * 2

    for (let sl = 0; sl < codeLines.length; sl++) {
      const cl = codeLines[sl]
      if (cl.length === 0) {
        lines.push({ runs: [], plainText: '', lineIdx: lines.length, x0: PH + CODE_PAD, y, lh: codeLh, sourceLine: sl, sourceColOffset: 0 })
        y += codeLh
        continue
      }
      // Wrap source line into visual segments that fit within codeContentW
      let charStart = 0
      while (charStart < cl.length) {
        let charEnd = charStart
        let segW = 0
        while (charEnd < cl.length) {
          const cw = ctx.measureText(cl[charEnd]).width
          if (segW + cw > codeContentW && charEnd > charStart) break
          segW += cw
          charEnd++
        }
        if (charEnd === charStart) charEnd = charStart + 1  // always consume at least one char
        const segment = cl.slice(charStart, charEnd)
        const charX: number[] = []
        let xOff = PH + CODE_PAD
        for (const ch of segment) {
          charX.push(xOff)
          xOff += ctx.measureText(ch).width
        }
        charX.push(xOff)
        const runs: LayoutRun[] = [{ text: segment, style: 'normal', x: PH + CODE_PAD, charX }]
        lines.push({ runs, plainText: segment, lineIdx: lines.length, x0: PH + CODE_PAD, y, lh: codeLh, sourceLine: sl, sourceColOffset: charStart })
        y += codeLh
        charStart = charEnd
      }
    }
    y += CODE_PAD
    const bgH = y - bgY
    y += GAP
    layoutBlock = {
      kind: 'code', lines, y0: bgY, y1: y,
      bgX: PH, bgY, bgW: contentW, bgH,
      lang: block.lang,
    }

  } else if (block.kind === 'blockquote') {
    const x0 = PH + BQ_BAR_W + BQ_INDENT
    const bqWidth = contentW - BQ_BAR_W - BQ_INDENT
    const barY = 0
    const y0 = 0
    y = wrapSpans(ctx, block.spans, x0, bqWidth, 0, lh, fontSize, fontFamily, lines)
    y += GAP
    layoutBlock = {
      kind: 'blockquote', lines, y0, y1: y,
      barX: PH, barY, barH: y - GAP,
    }

  } else if (block.kind === 'list') {
    const y0 = 0
    const bullets: Array<{ text: string; x: number; y: number; lh: number }> = []
    for (let i = 0; i < block.items.length; i++) {
      const { spans, depth } = block.items[i]
      const indent = LIST_INDENT + depth * NESTED_INDENT
      const x0 = PH + indent
      const itemWidth = contentW - indent
      const itemStartY = y
      const prevCount = lines.length
      y = wrapSpans(ctx, spans, x0, itemWidth, y, lh, fontSize, fontFamily, lines)
      const bulletText = block.ordered ? `${i + 1}.` : '•'
      const itemLh = lines.length > prevCount ? lines[prevCount].lh : lh
      bullets.push({ text: bulletText, x: PH + BULLET_X_OFFSET + depth * NESTED_INDENT, y: itemStartY, lh: itemLh })
      if (i < block.items.length - 1) y += 4
    }
    y += GAP
    layoutBlock = { kind: 'list', ordered: block.ordered, lines, y0, y1: y, bullets }

  } else if (block.kind === 'table') {
    const numCols = block.headers.length
    const tableX = PH
    const tableW = contentW
    const colWidth = numCols > 0 ? tableW / numCols : tableW
    const colXs = Array.from({ length: numCols }, (_, i) => tableX + i * colWidth)
    const rowH = TABLE_CELL_PAD_V * 2 + lh
    y += 4
    const y0 = y
    const rowYs: number[] = []
    const allRows = [block.headers, ...block.rows]
    for (const row of allRows) {
      rowYs.push(y)
      const textY = y + TABLE_CELL_PAD_V
      for (let c = 0; c < numCols; c++) {
        const spans = row[c] ?? []
        const cellX = colXs[c] + TABLE_CELL_PAD_H
        const cellInnerW = colWidth - TABLE_CELL_PAD_H * 2
        const atoms = spansToAtoms(ctx, spans, fontSize, fontFamily)
        const packed = packAtoms(atoms, cellInnerW)
        lines.push(buildLayoutLine(ctx, packed[0] ?? [], cellX, textY, lh, fontSize, fontFamily, lines.length))
      }
      y += rowH
    }
    y += GAP
    layoutBlock = { kind: 'table', lines, y0, y1: y, tableX, tableW, colXs, colWidth, rowYs, rowH, numCols }

  } else if (block.kind === 'image') {
    y += 8
    const y0 = y
    const imgX = PH
    const imgW = contentW
    const imgH = IMAGE_PLACEHOLDER_H
    y += imgH + GAP
    layoutBlock = { kind: 'image', lines, y0, y1: y, href: block.href, alt: block.alt, imgX, imgY: y0, imgW, imgH }

  } else {
    // hr
    y += 8
    layoutBlock = { kind: 'hr', y }
    y += 8 + GAP
  }

  return { layoutBlock, lines, height: y }
}

/** Fast height estimate for a block that hasn't been laid out yet. */
export function estimateSectionHeight(block: MarkdownBlock, fontSize: number): number {
  const lh = Math.round(fontSize * 1.6)
  const codeLh = Math.round(fontSize * 1.5)
  switch (block.kind) {
    case 'heading': {
      const hlh = HEADING_LH[block.level]
      const extra = block.level <= 2 ? 4 : 0
      return HEADING_TOP_GAP[block.level] + hlh + HEADING_BOT_GAP[block.level] + extra
    }
    case 'code': {
      // Estimate ~80 chars per visual line as a wrapping heuristic
      const srcLines = block.text.split('\n')
      const n = srcLines.reduce((sum, l) => sum + Math.max(1, Math.ceil(l.length / 80)), 0)
      return 4 + CODE_PAD + n * codeLh + CODE_PAD + GAP
    }
    case 'hr':
      return 8 + 8 + GAP
    case 'list':
      return (lh + 4) * block.items.length - 4 + GAP
    case 'table':
      return 4 + (TABLE_CELL_PAD_V * 2 + lh) * (1 + block.rows.length) + GAP
    case 'image':
      return 8 + IMAGE_PLACEHOLDER_H + GAP
    default:
      return lh + GAP
  }
}

/**
 * Binary search: returns the index of the section whose startY is <= py
 * and whose startY + height > py.
 */
export function hitTestSection(startYs: number[], py: number): number {
  if (startYs.length === 0) return 0
  let lo = 0, hi = startYs.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (startYs[mid] <= py) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** Find the local line index within a section for a relative y position. */
export function hitTestLineInSection(section: SectionLayout, localPy: number, px: number): number {
  const lines = section.lines
  if (lines.length === 0) return 0
  let best = -1
  for (let i = 0; i < lines.length; i++) {
    if (localPy >= lines[i].y && localPy < lines[i].y + lines[i].lh) {
      // Among lines at the same y (table row cells), pick the one whose x0
      // is the largest value still <= px (i.e. the cell the pointer is over).
      if (best === -1 || (lines[i].x0 <= px && lines[i].x0 > lines[best].x0)) best = i
    }
  }
  if (best !== -1) return best
  let fallback = 0, bestDist = Infinity
  for (let i = 0; i < lines.length; i++) {
    const dist = Math.abs(localPy - (lines[i].y + lines[i].lh / 2))
    if (dist < bestDist) { bestDist = dist; fallback = i }
  }
  return fallback
}

export function hitTestCol(line: LayoutLine, px: number): number {
  let col = 0
  for (const run of line.runs) {
    for (let i = 0; i < run.text.length; i++) {
      const mid = (run.charX[i] + run.charX[i + 1]) / 2
      if (px < mid) return col
      col++
    }
  }
  return line.plainText.length
}

function compareSLC(a: SectionLineCol, b: SectionLineCol): number {
  if (a.sectionIdx !== b.sectionIdx) return a.sectionIdx - b.sectionIdx
  if (a.line !== b.line) return a.line - b.line
  return a.col - b.col
}

export function extractSelectedText(
  sections: (SectionLayout | null)[],
  a: SectionLineCol,
  b: SectionLineCol,
): string {
  const [start, end] = compareSLC(a, b) <= 0 ? [a, b] : [b, a]
  const segs: string[] = []
  const joiners: string[] = []  // joiner[i] is placed before segs[i+1]
  for (let si = start.sectionIdx; si <= end.sectionIdx; si++) {
    const sec = sections[si]
    if (!sec) continue
    const slines = sec.lines
    const fromL = si === start.sectionIdx ? start.line : 0
    const toL = si === end.sectionIdx ? end.line : slines.length - 1
    const fromC = si === start.sectionIdx ? start.col : 0
    const toC = si === end.sectionIdx ? end.col : (slines[toL]?.plainText.length ?? 0)
    // Visual wrap continuation: sourceColOffset > 0 means this line continues the previous
    // source line inside a code block — no real newline should be inserted.
    const sep = (l: number) => ((slines[l]?.sourceColOffset ?? 0) > 0 ? '' : '\n')
    if (fromL === toL) {
      if (segs.length > 0) joiners.push(sep(fromL))
      segs.push(slines[fromL]?.plainText.slice(fromC, toC) ?? '')
    } else {
      if (segs.length > 0) joiners.push(sep(fromL))
      segs.push(slines[fromL]?.plainText.slice(fromC) ?? '')
      for (let l = fromL + 1; l < toL; l++) {
        joiners.push(sep(l))
        segs.push(slines[l]?.plainText ?? '')
      }
      joiners.push(sep(toL))
      segs.push(slines[toL]?.plainText.slice(0, toC) ?? '')
    }
  }
  return segs.reduce((acc, s, i) => acc + (i === 0 ? '' : joiners[i - 1]) + s, '')
}
