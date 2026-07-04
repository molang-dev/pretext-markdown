import { BlockMaker, BlockType, NodeType, blockMakerGFM, GFMBlockType, GFMNodeType } from 'blockmark'
import type { Node } from 'blockmark'

export type InlineSpan = {
  type: 'text' | 'bold' | 'italic' | 'bold-italic' | 'code'
  text: string
}

export type MarkdownBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; spans: InlineSpan[]; startLine: number }
  | { kind: 'paragraph'; spans: InlineSpan[]; startLine: number }
  | { kind: 'code'; lang: string; text: string; startLine: number }
  | { kind: 'blockquote'; spans: InlineSpan[]; startLine: number }
  | { kind: 'list'; ordered: boolean; items: Array<{ spans: InlineSpan[]; depth: number }>; startLine: number }
  | { kind: 'table'; headers: InlineSpan[][]; rows: InlineSpan[][][]; startLine: number }
  | { kind: 'image'; href: string; alt: string; startLine: number }
  | { kind: 'hr'; startLine: number }

function makeSpan(text: string, bold: boolean, italic: boolean): InlineSpan {
  if (bold && italic) return { type: 'bold-italic', text }
  if (bold) return { type: 'bold', text }
  if (italic) return { type: 'italic', text }
  return { type: 'text', text }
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
    } else if (t === NodeType.Image) {
      const altText = (node.children ?? []).map(c => c.text ?? '').join('')
      out.push(makeSpan(`[${altText || 'image'}]`, bold, italic))
    } else if (t === NodeType.Br || t === NodeType.HardBr) {
      out.push({ type: 'text', text: ' ' })
    } else if (t === GFMNodeType.Del) {
      out.push(...extractSpans(node.children ?? [], bold, italic))
    }
  }
  return out
}

function extractBlockquoteSpans(children: Node[]): InlineSpan[] {
  const spans: InlineSpan[] = []
  for (const child of children) {
    if (child.type === NodeType.Paragraph) {
      spans.push(...extractSpans(child.children ?? []))
      spans.push({ type: 'text', text: ' ' })
    } else if (child.type === NodeType.Blockquote) {
      spans.push(...extractBlockquoteSpans(child.children ?? []))
    }
  }
  return spans
}

function collectListItems(
  node: Node,
  out: Array<{ spans: InlineSpan[]; depth: number }>,
  depth: number,
): void {
  for (const item of (node.children ?? [])) {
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
    for (const nested of nestedLists) {
      collectListItems(nested, out, depth + 1)
    }
  }
}

export function parseMarkdown(src: string): MarkdownBlock[] {
  const bm = new BlockMaker({ indentedCode: false }).use(blockMakerGFM)
  bm.parse(src)
  const result: MarkdownBlock[] = []

  for (const block of bm.allBlocks()) {
    const startLine = block.lineStart
    const md0 = block.markdown?.[0]

    if (block.type === BlockType.Heading) {
      const level = Math.min(3, block.depth ?? 1) as 1 | 2 | 3
      result.push({ kind: 'heading', level, spans: extractSpans(md0?.children ?? []), startLine })

    } else if (block.type === BlockType.Paragraph) {
      const inlineNodes = md0?.children ?? []
      const hasImage = inlineNodes.some(n => n.type === NodeType.Image)
      if (!hasImage) {
        result.push({ kind: 'paragraph', spans: extractSpans(inlineNodes), startLine })
      } else {
        const blocks: MarkdownBlock[] = []
        let spanBuffer: Node[] = []
        const flushText = () => {
          const nonBreak = spanBuffer.filter(n => n.type !== NodeType.Br && n.type !== NodeType.HardBr)
          const spans = extractSpans(nonBreak)
          if (spans.some(s => s.text.trim().length > 0)) {
            blocks.push({ kind: 'paragraph', spans, startLine })
          }
          spanBuffer = []
        }
        for (const node of inlineNodes) {
          if (node.type === NodeType.Image) {
            flushText()
            const href = node.url ?? node.text ?? ''
            const alt = (node.children ?? []).map(c => c.text ?? '').join('')
            if (href) blocks.push({ kind: 'image', href, alt, startLine })
          } else {
            spanBuffer.push(node)
          }
        }
        flushText()
        if (blocks.length > 0) result.push(...blocks)
        else result.push({ kind: 'paragraph', spans: extractSpans(inlineNodes), startLine })
      }

    } else if (block.type === BlockType.Code) {
      const text = md0?.text ?? ''
      const lang = md0?.lang ?? block.meta ?? ''
      result.push({ kind: 'code', lang, text, startLine })

    } else if (block.type === BlockType.Blockquote) {
      result.push({ kind: 'blockquote', spans: extractBlockquoteSpans(md0?.children ?? []), startLine })

    } else if (block.type === BlockType.List) {
      const ordered = md0?.ordered === true
      const items: Array<{ spans: InlineSpan[]; depth: number }> = []
      if (md0) collectListItems(md0, items, 0)
      result.push({ kind: 'list', ordered, items, startLine })

    } else if (block.type === BlockType.Hr) {
      result.push({ kind: 'hr', startLine })

    } else if (block.type === GFMBlockType.Table) {
      if (md0) {
        const rows = md0.children ?? []
        if (rows.length > 0) {
          const headers = (rows[0].children ?? []).map(cell => extractSpans(cell.children ?? []))
          const dataRows = rows.slice(1).map(row =>
            (row.children ?? []).map(cell => extractSpans(cell.children ?? []))
          )
          result.push({ kind: 'table', headers, rows: dataRows, startLine })
        }
      }
    }
    // BlockType.Def, BlockType.Toc, BlockType.Html → no visual output
  }
  return result
}
