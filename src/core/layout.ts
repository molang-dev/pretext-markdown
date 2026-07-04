import {
  BlockType,
  GFMBlockType,
  MermaidBlockType,
  FrontMatterBlockType,
  NodeType,
  GFMNodeType,
  type Block,
  type Node,
} from 'blockmark'

export type SpanStyle = 'normal' | 'bold' | 'italic' | 'bold-italic' | 'inlinecode'

export type LayoutRun = {
  text: string
  style: SpanStyle
  x: number
  charX: number[]
  color?: string
}

/** Token format returned by highlight function — compatible with shiki's ThemedToken. */
export type HighlightToken = {
  content: string
  color?: string
  fontStyle?: number   // shiki FontStyle: 1=italic, 2=bold, 4=underline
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
  imageHref?: string       // inline image placeholder lines
  imageAlt?: string
}

export type LayoutBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; lines: LayoutLine[]; y0: number; y1: number; underline?: { x: number; y: number; w: number } }
  | { kind: 'paragraph'; lines: LayoutLine[]; y0: number; y1: number }
  | { kind: 'code'; lines: LayoutLine[]; y0: number; y1: number; bgX: number; bgY: number; bgW: number; bgH: number; lang: string }
  | { kind: 'blockquote'; lines: LayoutLine[]; y0: number; y1: number; barX: number; barY: number; barH: number; alertType?: string }
  | { kind: 'list'; ordered: boolean; lines: LayoutLine[]; y0: number; y1: number; bullets: Array<{ text: string; x: number; y: number; lh: number }> }
  | { kind: 'table'; lines: LayoutLine[]; y0: number; y1: number; tableX: number; tableW: number; colXs: number[]; colWidth: number; rowYs: number[]; rowH: number; numCols: number }
  | { kind: 'placeholder'; label: string; y0: number; y1: number }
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
const MERMAID_PLACEHOLDER_H = 48

const HEADING_FONT_SIZE: Record<1 | 2 | 3, number> = { 1: 26, 2: 20, 3: 16 }
const HEADING_LH: Record<1 | 2 | 3, number> = { 1: 38, 2: 30, 3: 24 }
const HEADING_TOP_GAP: Record<1 | 2 | 3, number> = { 1: 24, 2: 18, 3: 14 }
const HEADING_BOT_GAP: Record<1 | 2 | 3, number> = { 1: 12, 2: 10, 3: 8 }

export { PV, PH }

// Internal type for inline span rendering
type InlineSpan = { type: 'normal' | 'bold' | 'italic' | 'bold-italic' | 'code'; text: string }

function makeSpan(text: string, bold: boolean, italic: boolean): InlineSpan {
  const type = bold && italic ? 'bold-italic' : bold ? 'bold' : italic ? 'italic' : 'normal'
  return { type, text }
}

function extractSpans(nodes: Node[], bold = false, italic = false): InlineSpan[] {
  const out: InlineSpan[] = []
  for (const node of nodes) {
    const t = node.type
    if (t === NodeType.Text || t === NodeType.Escape) {
      out.push(makeSpan(node.text ?? '', bold, italic))
    } else if (t === NodeType.Strong) {
      out.push(...extractSpans(node.children ?? [], true, italic))
    } else if (t === NodeType.Em) {
      out.push(...extractSpans(node.children ?? [], bold, true))
    } else if (t === NodeType.Codespan) {
      out.push({ type: 'code', text: node.text ?? '' })
    } else if (t === NodeType.Link || t === NodeType.LinkRef) {
      out.push(...extractSpans(node.children ?? [], bold, italic))
    } else if (t === NodeType.Br || t === NodeType.HardBr) {
      out.push(makeSpan(' ', bold, italic))
    } else if (t === GFMNodeType.Del) {
      out.push(...extractSpans(node.children ?? [], bold, italic))
    } else if (t === GFMNodeType.MathInline) {
      out.push({ type: 'code', text: node.text ?? '' })
    } else if (t === GFMNodeType.Emoji) {
      out.push(makeSpan(node.text ?? '', bold, italic))
    }
    // NodeType.Image handled separately in paragraph layout
  }
  return out
}

function extractBlockquoteSpans(children: Node[]): InlineSpan[] {
  const spans: InlineSpan[] = []
  for (const child of children) {
    if (child.type === NodeType.Paragraph) {
      spans.push(...extractSpans(child.children ?? []))
      spans.push(makeSpan(' ', false, false))
    } else if (child.type === NodeType.Blockquote || child.type === GFMNodeType.Alert) {
      spans.push(...extractBlockquoteSpans(child.children ?? []))
    } else if (child.type === NodeType.Text) {
      spans.push(makeSpan(child.text ?? '', false, false))
    }
    // Skip AlertTitle (112012)
  }
  return spans
}

function collectListItems(
  node: Node,
  out: Array<{ spans: InlineSpan[]; depth: number }>,
  depth: number,
): void {
  for (const item of (node.children ?? [])) {
    if (item.type !== NodeType.ListItem) continue
    const spans: InlineSpan[] = []
    const nestedLists: Node[] = []
    for (const child of (item.children ?? [])) {
      if (child.type === NodeType.Paragraph) {
        spans.push(...extractSpans(child.children ?? []))
      } else if (child.type === NodeType.List) {
        nestedLists.push(child)
      }
    }
    if (spans.length > 0) out.push({ spans, depth })
    for (const nested of nestedLists) collectListItems(nested, out, depth + 1)
  }
}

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

function layoutCodeLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  x0: number,
  contentW: number,
  codeLh: number,
  lines: LayoutLine[],
  startY: number,
): number {
  const codeLines = text.split('\n')
  const codeContentW = contentW - CODE_PAD * 2
  let y = startY
  ctx.font = `${codeLh / 1.5}px monospace`

  for (let sl = 0; sl < codeLines.length; sl++) {
    const cl = codeLines[sl]
    if (cl.length === 0) {
      lines.push({ runs: [], plainText: '', lineIdx: lines.length, x0, y, lh: codeLh, sourceLine: sl, sourceColOffset: 0 })
      y += codeLh
      continue
    }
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
      if (charEnd === charStart) charEnd = charStart + 1
      const segment = cl.slice(charStart, charEnd)
      const charX: number[] = []
      let xOff = x0
      for (const ch of segment) {
        charX.push(xOff)
        xOff += ctx.measureText(ch).width
      }
      charX.push(xOff)
      lines.push({ runs: [{ text: segment, style: 'normal', x: x0, charX }], plainText: segment, lineIdx: lines.length, x0, y, lh: codeLh, sourceLine: sl, sourceColOffset: charStart })
      y += codeLh
      charStart = charEnd
    }
  }
  return y
}

function fontStyleToSpanStyle(fs: number): SpanStyle {
  if (fs <= 0) return 'normal'
  if ((fs & 2) !== 0 && (fs & 1) !== 0) return 'bold-italic'
  if ((fs & 2) !== 0) return 'bold'
  if ((fs & 1) !== 0) return 'italic'
  return 'normal'
}

// Mirrors shiki-canvas renderLine: measure per-token with actualBoundingBoxRight+Left
function buildColoredCodeLines(
  ctx: CanvasRenderingContext2D,
  tokenLines: HighlightToken[][],
  x0: number,
  codeContentW: number,
  fontSize: number,
  codeLh: number,
  lines: LayoutLine[],
  startY: number,
): number {
  let y = startY

  for (let sl = 0; sl < tokenLines.length; sl++) {
    const lineTokens = tokenLines[sl]

    // Expand tokens to per-character entries for wrapping
    const chars: Array<{ ch: string; color: string; style: SpanStyle }> = []
    for (const token of lineTokens) {
      const style = fontStyleToSpanStyle(token.fontStyle ?? 0)
      const color = token.color ?? ''
      for (const ch of token.content) chars.push({ ch, color, style })
    }

    if (chars.length === 0) {
      lines.push({ runs: [], plainText: '', lineIdx: lines.length, x0, y, lh: codeLh, sourceLine: sl, sourceColOffset: 0 })
      y += codeLh
      continue
    }

    let charStart = 0
    while (charStart < chars.length) {
      // Measure chars that fit in codeContentW using shiki-canvas measurement style
      let charEnd = charStart
      let segW = 0
      while (charEnd < chars.length) {
        ctx.font = spanFont(chars[charEnd].style, fontSize, 'monospace')
        const m = ctx.measureText(chars[charEnd].ch)
        const cw = Math.max(m.actualBoundingBoxRight + m.actualBoundingBoxLeft, m.width)
        if (segW + cw > codeContentW && charEnd > charStart) break
        segW += cw
        charEnd++
      }
      if (charEnd === charStart) charEnd = charStart + 1

      // Group consecutive same-color+style chars into LayoutRuns
      const runs: LayoutRun[] = []
      let plainText = ''
      let xOff = x0
      let i = charStart

      while (i < charEnd) {
        const runColor = chars[i].color
        const runStyle = chars[i].style
        let j = i
        while (j < charEnd && chars[j].color === runColor && chars[j].style === runStyle) j++

        const text = chars.slice(i, j).map(c => c.ch).join('')
        ctx.font = spanFont(runStyle, fontSize, 'monospace')
        const charX: number[] = []
        for (const ch of text) {
          charX.push(xOff)
          const m = ctx.measureText(ch)
          xOff += Math.max(m.actualBoundingBoxRight + m.actualBoundingBoxLeft, m.width)
        }
        charX.push(xOff)

        runs.push({ text, style: runStyle, x: charX[0], charX, color: runColor || undefined })
        plainText += text
        i = j
      }

      lines.push({ runs, plainText, lineIdx: lines.length, x0, y, lh: codeLh, sourceLine: sl, sourceColOffset: charStart })
      y += codeLh
      charStart = charEnd
    }
  }
  return y
}

/**
 * Layout a single Block. All Y coordinates in the result are relative
 * to the section top (start at 0).
 */
export function layoutSingleBlock(
  ctx: CanvasRenderingContext2D,
  block: Block,
  canvasWidth: number,
  fontSize: number,
  fontFamily: string,
  highlight?: (code: string, lang: string) => HighlightToken[][] | null,
): SectionLayout {
  const lh = Math.round(fontSize * 1.6)
  const contentW = canvasWidth - PH * 2
  const lines: LayoutLine[] = []
  let y = 0
  let layoutBlock: LayoutBlock
  const md0 = block.markdown?.[0]

  if (block.type === BlockType.Heading) {
    const level = Math.min(3, block.depth ?? 1) as 1 | 2 | 3
    const fs = HEADING_FONT_SIZE[level]
    const hlh = HEADING_LH[level]
    const topGap = HEADING_TOP_GAP[level]
    const botGap = HEADING_BOT_GAP[level]
    y += topGap
    const y0 = y
    y = wrapSpans(ctx, extractSpans(md0?.children ?? []), PH, contentW, y, hlh, fs, fontFamily, lines)
    const underline = level <= 2 ? { x: PH, y: y + 6, w: contentW } : undefined
    y += botGap
    const y1 = y
    if (level <= 2) y += 4
    layoutBlock = { kind: 'heading', level, lines, y0, y1, underline }

  } else if (block.type === BlockType.Paragraph) {
    const inlineNodes = md0?.children ?? []
    const hasImage = inlineNodes.some((n: Node) => n.type === NodeType.Image)
    const y0 = 0
    if (!hasImage) {
      y = wrapSpans(ctx, extractSpans(inlineNodes), PH, contentW, 0, lh, fontSize, fontFamily, lines)
    } else {
      // Mixed text + inline image placeholders
      let spanBuffer: Node[] = []
      const flushText = () => {
        const filtered = spanBuffer.filter((n: Node) => n.type !== NodeType.Br && n.type !== NodeType.HardBr)
        const spans = extractSpans(filtered)
        if (spans.some(s => s.text.trim().length > 0)) {
          y = wrapSpans(ctx, spans, PH, contentW, y, lh, fontSize, fontFamily, lines)
        }
        spanBuffer = []
      }
      for (const node of inlineNodes) {
        if (node.type === NodeType.Image) {
          flushText()
          const href = node.text ?? ''
          const alt = (node.children ?? []).map((c: Node) => c.text ?? '').join('')
          if (href) {
            const imgH = IMAGE_PLACEHOLDER_H
            lines.push({ runs: [], plainText: '', lineIdx: lines.length, x0: PH, y, lh: imgH + 8, imageHref: href, imageAlt: alt })
            y += imgH + 8
          }
        } else {
          spanBuffer.push(node)
        }
      }
      flushText()
    }
    y += GAP
    layoutBlock = { kind: 'paragraph', lines, y0, y1: y }

  } else if (block.type === BlockType.Code) {
    y += 4
    const bgY = y
    y += CODE_PAD
    const codeText = md0?.text ?? ''
    const codeLang = md0?.lang ?? block.meta ?? ''
    const codeLh = Math.round(fontSize * 1.5)
    const codeX = PH + CODE_PAD
    const codeContentW = contentW - CODE_PAD * 2
    ctx.font = `${fontSize}px monospace`
    const tokenLines = highlight?.(codeText, codeLang) ?? null
    if (tokenLines) {
      y = buildColoredCodeLines(ctx, tokenLines, codeX, codeContentW, fontSize, codeLh, lines, y)
    } else {
      y = layoutCodeLines(ctx, codeText, codeX, contentW, codeLh, lines, y)
    }
    y += CODE_PAD
    const bgH = y - bgY
    y += GAP
    layoutBlock = { kind: 'code', lines, y0: bgY, y1: y, bgX: PH, bgY, bgW: contentW, bgH, lang: codeLang }

  } else if (block.type === BlockType.Blockquote) {
    const x0 = PH + BQ_BAR_W + BQ_INDENT
    const bqWidth = contentW - BQ_BAR_W - BQ_INDENT
    y = wrapSpans(ctx, extractBlockquoteSpans(md0?.children ?? []), x0, bqWidth, 0, lh, fontSize, fontFamily, lines)
    y += GAP
    layoutBlock = { kind: 'blockquote', lines, y0: 0, y1: y, barX: PH, barY: 0, barH: y - GAP }

  } else if (block.type === GFMBlockType.Alert) {
    const x0 = PH + BQ_BAR_W + BQ_INDENT
    const bqWidth = contentW - BQ_BAR_W - BQ_INDENT
    // Filter out AlertTitle from children, extract remaining as text
    const alertChildren = (md0?.children ?? []).filter((c: Node) => c.type !== GFMNodeType.AlertTitle)
    y = wrapSpans(ctx, extractBlockquoteSpans(alertChildren), x0, bqWidth, 0, lh, fontSize, fontFamily, lines)
    // If empty, still show at least one line height
    if (lines.length === 0) y += lh
    y += GAP
    layoutBlock = { kind: 'blockquote', lines, y0: 0, y1: y, barX: PH, barY: 0, barH: y - GAP, alertType: block.meta ?? '' }

  } else if (block.type === BlockType.List) {
    const ordered = md0?.ordered === true
    const items: Array<{ spans: InlineSpan[]; depth: number }> = []
    if (md0) collectListItems(md0, items, 0)
    const bullets: Array<{ text: string; x: number; y: number; lh: number }> = []
    let orderedIdx = 0
    for (let i = 0; i < items.length; i++) {
      const { spans, depth } = items[i]
      const indent = LIST_INDENT + depth * NESTED_INDENT
      const x0 = PH + indent
      const itemWidth = contentW - indent
      const itemStartY = y
      const prevCount = lines.length
      y = wrapSpans(ctx, spans, x0, itemWidth, y, lh, fontSize, fontFamily, lines)
      if (depth === 0) orderedIdx++
      const bulletText = ordered ? `${orderedIdx}.` : '•'
      const itemLh = lines.length > prevCount ? lines[prevCount].lh : lh
      bullets.push({ text: bulletText, x: PH + BULLET_X_OFFSET + depth * NESTED_INDENT, y: itemStartY, lh: itemLh })
      if (i < items.length - 1) y += 4
    }
    y += GAP
    layoutBlock = { kind: 'list', ordered, lines, y0: 0, y1: y, bullets }

  } else if (block.type === GFMBlockType.Table) {
    const rows = md0?.children ?? []
    const numCols = rows[0]?.children?.length ?? 0
    const tableX = PH
    const tableW = contentW
    const colWidth = numCols > 0 ? tableW / numCols : tableW
    const colXs = Array.from({ length: numCols }, (_, i) => tableX + i * colWidth)
    const rowH = TABLE_CELL_PAD_V * 2 + lh
    y += 4
    const y0 = y
    const rowYs: number[] = []
    for (const row of rows) {
      rowYs.push(y)
      const textY = y + TABLE_CELL_PAD_V
      const cells = row.children ?? []
      for (let c = 0; c < numCols; c++) {
        const cell = cells[c]
        const spans = extractSpans(cell?.children ?? [])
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

  } else if (block.type === GFMBlockType.MathBlock) {
    y += 4
    const bgY = y
    y += CODE_PAD
    const formula = md0?.text ?? block.lines.join('\n')
    const codeLh = Math.round(fontSize * 1.5)
    const codeX = PH + CODE_PAD
    ctx.font = `${fontSize}px ${fontFamily}`
    y = layoutCodeLines(ctx, formula, codeX, contentW, codeLh, lines, y)
    y += CODE_PAD
    const bgH = y - bgY
    y += GAP
    layoutBlock = { kind: 'code', lines, y0: bgY, y1: y, bgX: PH, bgY, bgW: contentW, bgH, lang: 'math' }

  } else if (block.type === MermaidBlockType.Diagram) {
    y += 8
    const y0 = y
    y += MERMAID_PLACEHOLDER_H + GAP
    layoutBlock = { kind: 'placeholder', label: 'Mermaid Diagram', y0, y1: y }

  } else if (block.type === FrontMatterBlockType.FrontMatter) {
    // Skip front matter entirely
    return { layoutBlock: { kind: 'hr', y: 0 }, lines: [], height: 0 }

  } else if (block.type === BlockType.Hr) {
    y += 8
    layoutBlock = { kind: 'hr', y }
    y += 8 + GAP

  } else {
    // Html, Def, Toc, FootnoteDef — skip
    return { layoutBlock: { kind: 'hr', y: 0 }, lines: [], height: 0 }
  }

  return { layoutBlock, lines, height: y }
}

/** Fast height estimate for a block that hasn't been laid out yet. */
export function estimateSectionHeight(block: Block, fontSize: number): number {
  const lh = Math.round(fontSize * 1.6)
  const codeLh = Math.round(fontSize * 1.5)

  if (block.type === BlockType.Heading) {
    const level = Math.min(3, block.depth ?? 1) as 1 | 2 | 3
    const extra = level <= 2 ? 4 : 0
    return HEADING_TOP_GAP[level] + HEADING_LH[level] + HEADING_BOT_GAP[level] + extra
  }
  if (block.type === BlockType.Code) {
    const text = block.markdown?.[0]?.text ?? ''
    const srcLines = text.split('\n')
    const n = srcLines.reduce((sum, l) => sum + Math.max(1, Math.ceil(l.length / 80)), 0)
    return 4 + CODE_PAD + n * codeLh + CODE_PAD + GAP
  }
  if (block.type === GFMBlockType.MathBlock) {
    const text = block.markdown?.[0]?.text ?? block.lines.join('\n')
    const n = text.split('\n').length
    return 4 + CODE_PAD + n * codeLh + CODE_PAD + GAP
  }
  if (block.type === BlockType.Hr) return 8 + 8 + GAP
  if (block.type === BlockType.List) {
    const items: Array<{ spans: unknown; depth: number }> = []
    const md0 = block.markdown?.[0]
    if (md0) collectListItems(md0, items as any, 0)
    return Math.max(lh, (lh + 4) * items.length - 4) + GAP
  }
  if (block.type === GFMBlockType.Table) {
    const rows = block.markdown?.[0]?.children ?? []
    return 4 + (TABLE_CELL_PAD_V * 2 + lh) * rows.length + GAP
  }
  if (block.type === BlockType.Paragraph) {
    const inlineNodes = block.markdown?.[0]?.children ?? []
    const imageCount = inlineNodes.filter((n: Node) => n.type === NodeType.Image).length
    return imageCount > 0 ? imageCount * (IMAGE_PLACEHOLDER_H + 8) + lh + GAP : lh + GAP
  }
  if (block.type === MermaidBlockType.Diagram) return 8 + MERMAID_PLACEHOLDER_H + GAP
  if (block.type === FrontMatterBlockType.FrontMatter) return 0
  return lh + GAP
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
  const joiners: string[] = []
  for (let si = start.sectionIdx; si <= end.sectionIdx; si++) {
    const sec = sections[si]
    if (!sec) continue
    const slines = sec.lines
    const fromL = si === start.sectionIdx ? start.line : 0
    const toL = si === end.sectionIdx ? end.line : slines.length - 1
    const fromC = si === start.sectionIdx ? start.col : 0
    const toC = si === end.sectionIdx ? end.col : (slines[toL]?.plainText.length ?? 0)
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
