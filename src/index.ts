// Core exports (framework-agnostic)
export { PretextCore } from './core/PretextCore'
export type { PretextCoreOptions, PretextCoreHandle, ContextMenuItem, ContextMenuBuiltins, SearchState, SearchActions } from './core/types'
export { parseMarkdown } from './core/parser'
export type { MarkdownBlock } from './core/parser'
export { PretextBinding } from './core/binding'
export type { SectionLineCol, SelectionRange } from './core/renderer'
export { searchLayouts } from './core/search'
export type { MdSearchMatch } from './core/search'
