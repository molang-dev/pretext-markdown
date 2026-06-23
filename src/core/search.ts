import type { SectionLayout } from './layout'

export interface SearchState {
  query: string
  caseSensitive: boolean
  wholeWord: boolean
  useRegex: boolean
  matchCount: number
  currentIndex: number  // 0-based; -1 when no matches or query empty
  isOpen: boolean
  regexError: string | null
  showReplace: boolean
  replaceQuery: string
  preserveCase: boolean
}

export interface SearchActions {
  setQuery(q: string): void
  next(): void
  prev(): void
  close(): void
  setCaseSensitive(v: boolean): void
  setWholeWord(v: boolean): void
  setUseRegex(v: boolean): void
  setPreserveCase(v: boolean): void
  toggleReplace(): void
  setReplaceQuery(q: string): void
  replace(): void
  replaceAll(): void
}

export type MdSearchMatch = {
  sectionIdx: number
  lineIdx: number   // visual line within the section
  colStart: number
  colEnd: number
}

export const INITIAL_SEARCH_STATE: SearchState = {
  query: '',
  caseSensitive: false,
  wholeWord: false,
  useRegex: false,
  matchCount: 0,
  currentIndex: -1,
  isOpen: false,
  regexError: null,
  showReplace: false,
  replaceQuery: '',
  preserveCase: false,
}

export function searchLayouts(
  layouts: (SectionLayout | null)[],
  query: string,
  caseSensitive: boolean,
  wholeWord: boolean,
  useRegex: boolean,
): { matches: MdSearchMatch[]; regexError: string | null } {
  if (!query) return { matches: [], regexError: null }

  let pattern: RegExp
  try {
    const flags = caseSensitive ? 'g' : 'gi'
    if (useRegex) {
      const src = wholeWord ? `(?<![\\w])(?:${query})(?![\\w])` : query
      pattern = new RegExp(src, flags)
    } else {
      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const src = wholeWord ? `\\b${escaped}\\b` : escaped
      pattern = new RegExp(src, flags)
    }
  } catch (e) {
    return { matches: [], regexError: (e as Error).message }
  }

  const results: MdSearchMatch[] = []
  for (let si = 0; si < layouts.length; si++) {
    const layout = layouts[si]
    if (!layout) continue
    for (let li = 0; li < layout.lines.length; li++) {
      const text = layout.lines[li].plainText
      pattern.lastIndex = 0
      let m: RegExpExecArray | null
      while ((m = pattern.exec(text)) !== null) {
        if (m[0].length === 0) { pattern.lastIndex++; continue }
        results.push({ sectionIdx: si, lineIdx: li, colStart: m.index, colEnd: m.index + m[0].length })
      }
    }
  }
  return { matches: results, regexError: null }
}
