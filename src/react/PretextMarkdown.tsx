import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, type CSSProperties } from 'react'
import { PretextCore } from '../core/PretextCore'
import { PretextBinding } from '../core/binding'
import { type MarkdownBlock } from '../core/parser'
import type { ContextMenuItem, ContextMenuBuiltins, PretextCoreHandle } from '../core/types'

export type { ContextMenuItem, ContextMenuBuiltins }

export interface PretextMarkdownProps {
  value: string
  fontSize?: number
  fontFamily?: string
  className?: string
  style?: CSSProperties
  binding?: PretextBinding
  active?: boolean
  contextMenuItems?: (builtins: ContextMenuBuiltins) => ContextMenuItem[]
}

export type PretextMarkdownHandle = PretextCoreHandle

export const PretextMarkdown = forwardRef<PretextMarkdownHandle, PretextMarkdownProps>(
  function PretextMarkdown(props: PretextMarkdownProps, ref): React.JSX.Element {
    const { value, fontSize, fontFamily, className, style, binding, active, contextMenuItems } = props
    const hostRef = useRef<HTMLDivElement>(null)
    const coreRef = useRef<PretextCore | null>(null)
    const propsRef = useRef(props)
    propsRef.current = props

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
      })
      coreRef.current = core
      return () => { core.destroy(); coreRef.current = null }
    }, []) // eslint-disable-line react-hooks/exhaustive-deps

    // Forward imperative handle
    useImperativeHandle(ref, () => coreRef.current?.handle ?? {
      getVisibleBlocks: () => ({ from: 0, to: 0 }),
      showBlocks: () => {},
      updateBlock: () => {},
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
      })
    }, [value, fontSize, fontFamily, className, styleString, binding, active, contextMenuItems])

    return <div ref={hostRef} style={{ height: '100%', width: '100%' }} />
  },
)
