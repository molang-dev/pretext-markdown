import type { Block, BlockMakerPlugin } from 'blockmark'
import type { PretextBinding } from './binding'
import type { SearchState, SearchActions } from './search'
import type { HighlightToken } from './layout'

export type { SearchState, SearchActions } from './search'
export type { HighlightToken } from './layout'

export interface ContextMenuItem {
  label: string
  onClick: () => void
  disabled?: boolean
  separator?: boolean
}

export interface ContextMenuBuiltins {
  copy: ContextMenuItem
  selectAll: ContextMenuItem
}

export interface PretextCoreHandle {
  getVisibleBlocks(): { from: number; to: number }
  showBlocks(from: number): void
  updateBlock(idx: number, newBlock: Block): void
  openSearch(query?: string): void
  closeSearch(): void
  setSearchQuery(q: string): void
  searchNext(): void
  searchPrev(): void
  setSearchCaseSensitive(v: boolean): void
  setSearchWholeWord(v: boolean): void
  setSearchUseRegex(v: boolean): void
  toggleReplace(): void
  setReplaceQuery(q: string): void
  setPreserveCase(v: boolean): void
  replace(): void
  replaceAll(): void
}

export interface PretextCoreOptions {
  value: string
  fontSize?: number
  fontFamily?: string
  className?: string
  style?: string
  binding?: PretextBinding
  active?: boolean
  plugins?: BlockMakerPlugin[]
  highlight?: (code: string, lang: string) => HighlightToken[][] | null
  contextMenuItems?: (builtins: ContextMenuBuiltins) => ContextMenuItem[]
  onSearchStateChange?: (state: SearchState, actions: SearchActions) => void
}
