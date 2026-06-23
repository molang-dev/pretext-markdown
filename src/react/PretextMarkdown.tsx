import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type CSSProperties } from 'react'
import { PretextCore } from '../core/PretextCore'
import { PretextBinding } from '../core/binding'
import type { ContextMenuItem, ContextMenuBuiltins, PretextCoreHandle, SearchState, SearchActions } from '../core/types'
import { SearchBar } from './SearchBar'

export type { ContextMenuItem, ContextMenuBuiltins, SearchState, SearchActions }

export interface PretextMarkdownProps {
  value: string
  fontSize?: number
  fontFamily?: string
  className?: string
  style?: CSSProperties
  binding?: PretextBinding
  active?: boolean
  contextMenuItems?: (builtins: ContextMenuBuiltins) => ContextMenuItem[]
  renderSearchBar?: (state: SearchState, actions: SearchActions) => React.ReactNode
}

export type PretextMarkdownHandle = PretextCoreHandle

export const PretextMarkdown = forwardRef<PretextMarkdownHandle, PretextMarkdownProps>(
  function PretextMarkdown(props: PretextMarkdownProps, ref): React.JSX.Element {
    const { value, fontSize, fontFamily, className, style, binding, active, contextMenuItems, renderSearchBar } = props
    const hostRef = useRef<HTMLDivElement>(null)
    const coreRef = useRef<PretextCore | null>(null)
    const propsRef = useRef(props)
    propsRef.current = props

    const [searchSnapshot, setSearchSnapshot] = useState<{ state: SearchState; actions: SearchActions } | null>(null)

    const onSearchStateChange = useCallback((state: SearchState, actions: SearchActions) => {
      setSearchSnapshot(state.isOpen ? { state, actions } : null)
    }, [])

    const styleString = useCallback((): string => {
      const s = style
      if (!s) return ''
      const entries: string[] = []
      for (const key of Object.keys(s)) {
        const k = key.replace(/([A-Z])/g, '-$1').toLowerCase()
        const v = (s as Record<string, unknown>)[key]
        if (v != null) entries.push(`${k}:${String(v)}`)
      }
      return entries.join(';')
    }, [style])

    // REVIEW: useEffect used because PretextCore requires DOM mount/unmount
    useEffect(() => {
      const host = hostRef.current
      if (!host) return
      const core = new PretextCore(host, {
        value,
        fontSize,
        fontFamily,
        className,
        style: styleString(),
        binding,
        active,
        contextMenuItems,
        onSearchStateChange,
      })
      coreRef.current = core
      return () => { core.destroy(); coreRef.current = null }
    }, []) // eslint-disable-line react-hooks/exhaustive-deps

    // Forward imperative handle
    useImperativeHandle(ref, () => coreRef.current?.handle ?? {
      getVisibleBlocks: () => ({ from: 0, to: 0 }),
      showBlocks: () => {},
      updateBlock: () => {},
      openSearch: () => {},
      closeSearch: () => {},
      setSearchQuery: () => {},
      searchNext: () => {},
      searchPrev: () => {},
      setSearchCaseSensitive: () => {},
      setSearchWholeWord: () => {},
      setSearchUseRegex: () => {},
      toggleReplace: () => {},
      setReplaceQuery: () => {},
      setPreserveCase: () => {},
      replace: () => {},
      replaceAll: () => {},
    }, [])

    // REVIEW: useEffect used because props must be synced to PretextCore imperatively
    useEffect(() => {
      coreRef.current?.updateOptions({
        value,
        fontSize,
        fontFamily,
        className,
        style: styleString(),
        binding,
        active,
        contextMenuItems,
        onSearchStateChange,
      })
    }, [value, fontSize, fontFamily, className, styleString, binding, active, contextMenuItems, onSearchStateChange])

    const searchNode = searchSnapshot
      ? (renderSearchBar
          ? renderSearchBar(searchSnapshot.state, searchSnapshot.actions)
          : <SearchBar state={searchSnapshot.state} actions={searchSnapshot.actions} readOnly />)
      : null

    return (
      <div style={{ position: 'relative', height: '100%', width: '100%' }}>
        <div ref={hostRef} style={{ height: '100%', width: '100%' }} />
        {searchNode}
      </div>
    )
  },
)
