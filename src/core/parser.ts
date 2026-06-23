import { Lexer, type Token, type Tokens } from 'marked'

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

function extractSpans(tokens: Token[], bold = false, italic = false): InlineSpan[] {
  const out: InlineSpan[] = []
  for (const tok of tokens) {
    switch (tok.type) {
      case 'text': {
        const t = tok as Tokens.Text
        if (t.tokens && t.tokens.length > 0) {
          out.push(...extractSpans(t.tokens, bold, italic))
        } else {
          out.push(makeSpan(t.text, bold, italic))
        }
        break
      }
      case 'strong':
        out.push(...extractSpans((tok as Tokens.Strong).tokens ?? [], true, italic))
        break
      case 'em':
        out.push(...extractSpans((tok as Tokens.Em).tokens ?? [], bold, true))
        break
      case 'codespan':
        out.push({ type: 'code', text: (tok as Tokens.Codespan).text })
        break
      case 'link':
        out.push(...extractSpans((tok as Tokens.Link).tokens ?? [], bold, italic))
        break
      case 'image':
        out.push(makeSpan(`[${(tok as Tokens.Image).text || 'image'}]`, bold, italic))
        break
      case 'escape':
        out.push(makeSpan((tok as Tokens.Escape).text, bold, italic))
        break
      case 'br':
      case 'softbreak':
        out.push({ type: 'text', text: ' ' })
        break
    }
  }
  return out
}

function extractBlockquoteSpans(tokens: Token[]): InlineSpan[] {
  const spans: InlineSpan[] = []
  for (const tok of tokens) {
    if (tok.type === 'paragraph') {
      spans.push(...extractSpans((tok as Tokens.Paragraph).tokens ?? []))
      spans.push({ type: 'text', text: ' ' })
    } else if (tok.type === 'blockquote') {
      spans.push(...extractBlockquoteSpans((tok as Tokens.Blockquote).tokens ?? []))
    }
  }
  return spans
}

function collectListItems(
  list: Tokens.List,
  out: Array<{ spans: InlineSpan[]; depth: number }>,
  depth: number,
): void {
  for (const item of list.items) {
    const spans: InlineSpan[] = []
    const nestedLists: Tokens.List[] = []
    for (const inner of item.tokens ?? []) {
      if (inner.type === 'text') {
        const it = inner as Tokens.Text
        spans.push(...extractSpans(it.tokens && it.tokens.length > 0 ? it.tokens : [it]))
      } else if (inner.type === 'paragraph') {
        spans.push(...extractSpans((inner as Tokens.Paragraph).tokens ?? []))
      } else if (inner.type === 'list') {
        nestedLists.push(inner as Tokens.List)
      }
    }
    if (spans.length > 0) out.push({ spans, depth })
    for (const nested of nestedLists) {
      collectListItems(nested, out, depth + 1)
    }
  }
}

function tokenToBlocks(tok: Token, startLine: number): MarkdownBlock[] {
  switch (tok.type) {
    case 'heading': {
      const t = tok as Tokens.Heading
      const level = (Math.min(3, t.depth) as 1 | 2 | 3)
      return [{ kind: 'heading', level, spans: extractSpans(t.tokens ?? []), startLine }]
    }
    case 'paragraph': {
      const t = tok as Tokens.Paragraph
      const toks = t.tokens ?? []

      const hasImage = toks.some(t => t.type === 'image')
      if (!hasImage) {
        return [{ kind: 'paragraph', spans: extractSpans(toks), startLine }]
      }

      const blocks: MarkdownBlock[] = []
      let spanBuffer: Token[] = []

      const flushText = () => {
        const nonBreak = spanBuffer.filter(t => t.type !== 'softbreak' && t.type !== 'br')
        const spans = extractSpans(nonBreak)
        if (spans.some(s => s.text.trim().length > 0)) {
          blocks.push({ kind: 'paragraph', spans, startLine })
        }
        spanBuffer = []
      }

      for (const subtok of toks) {
        if (subtok.type === 'image') {
          flushText()
          const img = subtok as Tokens.Image
          if (img.href) blocks.push({ kind: 'image', href: img.href, alt: img.text ?? '', startLine })
        } else {
          spanBuffer.push(subtok)
        }
      }
      flushText()

      return blocks.length > 0 ? blocks : [{ kind: 'paragraph', spans: extractSpans(toks), startLine }]
    }
    case 'code': {
      const t = tok as Tokens.Code
      return [{ kind: 'code', lang: t.lang ?? '', text: t.text, startLine }]
    }
    case 'blockquote': {
      const t = tok as Tokens.Blockquote
      return [{ kind: 'blockquote', spans: extractBlockquoteSpans(t.tokens ?? []), startLine }]
    }
    case 'list': {
      const t = tok as Tokens.List
      const items: Array<{ spans: InlineSpan[]; depth: number }> = []
      collectListItems(t, items, 0)
      return [{ kind: 'list', ordered: t.ordered, items, startLine }]
    }
    case 'table': {
      const t = tok as Tokens.Table
      const headers = (t.header ?? []).map(cell => extractSpans(cell.tokens ?? []))
      const rows = (t.rows ?? []).map(row => row.map(cell => extractSpans(cell.tokens ?? [])))
      return [{ kind: 'table', headers, rows, startLine }]
    }
    case 'hr':
      return [{ kind: 'hr', startLine }]
    default:
      return []
  }
}

export function parseMarkdown(src: string): MarkdownBlock[] {
  const tokens = Lexer.lex(src)
  let line = 0
  const result: MarkdownBlock[] = []
  for (const tok of tokens) {
    result.push(...tokenToBlocks(tok, line))
    if (tok.raw) line += tok.raw.split('\n').length - 1
  }
  return result
}
