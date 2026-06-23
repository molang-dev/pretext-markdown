import type { MarkdownBlock } from './parser'
import type { PretextBinding } from './binding'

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
  updateBlock(idx: number, newBlock: MarkdownBlock): void
}

export interface PretextCoreOptions {
  value: string
  fontSize?: number
  fontFamily?: string
  className?: string
  style?: string
  binding?: PretextBinding
  active?: boolean
  contextMenuItems?: (builtins: ContextMenuBuiltins) => ContextMenuItem[]
}
