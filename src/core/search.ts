import type { SectionLayout } from './layout'

export interface SearchState {
  query: string
  caseSensitive: boolean
  matchCount: number
  currentIndex: number  // 0-based; -1 when no matches or query empty
  isOpen: boolean
}

export interface SearchActions {
  setQuery(q: string): void
  next(): void
  prev(): void
  close(): void
  setCaseSensitive(v: boolean): void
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
  matchCount: 0,
  currentIndex: -1,
  isOpen: false,
}

export function searchLayouts(
  layouts: (SectionLayout | null)[],
  query: string,
  caseSensitive: boolean,
): MdSearchMatch[] {
  if (!query) return []
  const needle = caseSensitive ? query : query.toLowerCase()
  const results: MdSearchMatch[] = []
  for (let si = 0; si < layouts.length; si++) {
    const layout = layouts[si]
    if (!layout) continue
    for (let li = 0; li < layout.lines.length; li++) {
      const raw = layout.lines[li].plainText
      const text = caseSensitive ? raw : raw.toLowerCase()
      let idx = text.indexOf(needle)
      while (idx !== -1) {
        results.push({ sectionIdx: si, lineIdx: li, colStart: idx, colEnd: idx + query.length })
        idx = text.indexOf(needle, idx + 1)
      }
    }
  }
  return results
}
