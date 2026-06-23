import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ContextMenu } from './ContextMenu'
import { parseMarkdown, type MarkdownBlock } from '../core/parser'
import type { PretextBinding } from '../core/binding'
import {
  layoutSingleBlock,
  estimateSectionHeight,
  hitTestLineInSection,
  hitTestCol,
  extractSelectedText,
  PV,
  type SectionLayout,
  type SectionLineCol,
} from '../core/layout'
import { renderMarkdown, type SelectionRange } from '../core/renderer'
import { tokenize } from '../core/tokenizer'
import type { TokenizedLine } from '../core/tokenizer'

// Module-level cache: persists across mounts so second open is instant
const globalTokenCache = new Map<string, TokenizedLine[]>()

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

export interface PretextMarkdownProps {
  value: string
  fontSize?: number
  fontFamily?: string
  className?: string
  style?: React.CSSProperties
  binding?: PretextBinding
  /** When true the component scrolls to the source line stored in binding on mount/activation. */
  active?: boolean
  contextMenuItems?: (builtins: ContextMenuBuiltins) => ContextMenuItem[]
}

export type PretextMarkdownHandle = {
  getVisibleBlocks(): { from: number; to: number }
  showBlocks(from: number): void
  updateBlock(idx: number, newBlock: MarkdownBlock): void
}

const THRESHOLDS = [200, 400, 800, 1600]

type SectionCache = {
  layouts: (SectionLayout | null)[]
  heights: number[]
  // startYs[i] = NaN if block not yet laid out.
  // absoluteY[i] = startYs[i] + baseOffset.
  startYs: number[]
  totalHeight: number
  gen: number
  // Sum of actual heights of blocks [0, anchorBlock). Grows as Phase 2 runs.
  baseOffset: number
  // Block index where layout starts (T). In normal mode (no anchor), T = 0.
  anchorBlock: number
  // Fraction within anchorBlock for initial scroll positioning.
  anchorFraction: number
  // Lowest index with a valid (non-NaN) startY. Starts at anchorBlock, decreases in Phase 2.
  firstDefinedIdx: number
}

// Recomputes startYs[fromIdx..N-1]. Assumes startYs[anchorBlock] = PV is invariant.
// Only valid for fromIdx >= anchorBlock (Phase 1 / forward direction).
function updatePhase1StartYs(cache: SectionCache, fromIdx: number): void {
  const { heights, startYs, anchorBlock } = cache
  const start = Math.max(fromIdx, anchorBlock)
  let y = start === anchorBlock ? PV : startYs[start - 1] + heights[start - 1]
  for (let i = start; i < heights.length; i++) {
    startYs[i] = y
    y += heights[i]
  }
  cache.totalHeight = cache.baseOffset + y + PV
}

// Binary search on startYs[lo..hi] (all non-NaN). Returns largest i where startYs[i] <= py.
function hitTestRange(startYs: number[], lo: number, hi: number, py: number): number {
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (startYs[mid] <= py) lo = mid
    else hi = mid - 1
  }
  return lo
}

export const PretextMarkdown = forwardRef<PretextMarkdownHandle, PretextMarkdownProps>(
function PretextMarkdown({
  value,
  fontSize = 14,
  fontFamily = 'Menlo, Monaco, "Courier New", monospace',
  className,
  style,
  binding,
  active,
  contextMenuItems,
}: PretextMarkdownProps, ref): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [canvasWidth, setCanvasWidth] = useState(0)
  const [sel, setSel] = useState<SelectionRange | null>(null)
  const selRef = useRef<SelectionRange | null>(null)
  selRef.current = sel
  const dragAnchorRef = useRef<SectionLineCol | null>(null)
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null)
  const contextMenuItemsRef = useRef(contextMenuItems)
  contextMenuItemsRef.current = contextMenuItems
  const bindingRef = useRef(binding)
  bindingRef.current = binding
  const activeRef = useRef(active)
  activeRef.current = active

  const blocks = useMemo(() => parseMarkdown(value), [value])
  const blocksRef = useRef(blocks)
  blocksRef.current = blocks

  // Stores pending anchor when showSourceLine is called before layout starts.
  const initialAnchorRef = useRef<{ block: number; fraction: number } | null>(null)
  // Counts programmatic scrollTop changes in Phase 2 so handleScroll can ignore them.
  // One batch of Phase 2 blocks = one scrollTop change = one scroll event = one count.
  const pendingProgrammaticScrollRef = useRef(0)

  const blockCodeIdxs = useMemo(() => {
    let ci = 0
    return blocks.map(b => { const r = ci; if (b.kind === 'code') ci++; return r })
  }, [blocks])

  const blockSourceLines = useMemo(() => {
    return blocks.map((b, i) => {
      const next = blocks[i + 1]
      if (next) return Math.max(1, next.startLine - b.startLine)
      return Math.max(1, b.kind === 'code' ? b.text.split('\n').length : 1)
    })
  }, [blocks])

  const codeBlocks = useMemo(
    () => blocks.filter((b): b is Extract<typeof b, { kind: 'code' }> => b.kind === 'code'),
    [blocks],
  )

  const [codeTokensList, setCodeTokensList] = useState<(TokenizedLine[] | undefined)[]>([])
  const codeTokensRef = useRef<(TokenizedLine[] | undefined)[]>([])
  codeTokensRef.current = codeTokensList

  const measureCtx = useMemo(() => {
    const oc = document.createElement('canvas')
    return oc.getContext('2d')!
  }, [])

  const cacheRef = useRef<SectionCache>({
    layouts: [], heights: [], startYs: [], gen: 0, totalHeight: 0,
    baseOffset: 0, anchorBlock: 0, anchorFraction: 0, firstDefinedIdx: 0,
  })
  const [totalHeight, setTotalHeight] = useState(0)

  const repaint = useCallback(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return

    const dpr = window.devicePixelRatio || 1
    const rect = canvas.getBoundingClientRect()
    const w = Math.round(rect.width * dpr)
    const h = Math.round(rect.height * dpr)
    if (w > 0 && h > 0 && (canvas.width !== w || canvas.height !== h)) {
      canvas.width = w
      canvas.height = h
    }

    const { layouts, startYs, heights, baseOffset } = cacheRef.current
    const scrollTop = container.scrollTop
    const viewH = h / dpr

    const visible: Array<{ layout: SectionLayout; startY: number; sectionIdx: number }> = []
    for (let i = 0; i < layouts.length; i++) {
      const sy = startYs[i]
      if (isNaN(sy)) continue          // not yet laid out in Phase 2
      const absY = sy + baseOffset
      const ht = heights[i] ?? 0
      if (absY + ht <= scrollTop) continue
      if (absY >= scrollTop + viewH) break
      const layout = layouts[i]
      if (layout) visible.push({ layout, startY: absY, sectionIdx: i })
    }

    renderMarkdown({
      canvas,
      sections: visible,
      scrollTop,
      selection: selRef.current,
      fontSize,
      fontFamily,
      codeTokens: codeTokensRef.current,
    })
  }, [fontSize, fontFamily])

  const getVisibleBlocks = useCallback((): { from: number; to: number } => {
    const container = containerRef.current
    if (!container) return { from: 0, to: 0 }
    const { startYs, firstDefinedIdx, baseOffset } = cacheRef.current
    const N = startYs.length
    if (N === 0 || firstDefinedIdx >= N) return { from: 0, to: 0 }
    const relScrollTop = container.scrollTop - baseOffset
    const viewH = container.clientHeight
    const from = hitTestRange(startYs, firstDefinedIdx, N - 1, relScrollTop)
    const to = hitTestRange(startYs, firstDefinedIdx, N - 1, Math.max(relScrollTop, relScrollTop + viewH - 1))
    return { from, to }
  }, [])

  // Forward ref declared before showBlocks to avoid temporal dead zone
  const showSourceLineRef = useRef<(sourceLine: number) => void>(() => {})

  const showBlocks = useCallback((from: number) => {
    showSourceLineRef.current(blocksRef.current[from]?.startLine ?? 0)
  }, [])

  const showBlocksRef = useRef(showBlocks)
  showBlocksRef.current = showBlocks

  const showSourceLine = useCallback((sourceLine: number) => {
    const container = containerRef.current
    if (!container) return
    const bs = blocksRef.current
    const cache = cacheRef.current

    let T = 0
    for (let i = 0; i < bs.length; i++) {
      if (bs[i].startLine <= sourceLine) T = i
      else break
    }
    const blockStartLine = bs[T]?.startLine ?? 0
    const nextStartLine = bs[T + 1]?.startLine ?? blockStartLine + 1
    const blockLines = Math.max(1, nextStartLine - blockStartLine)
    const f = Math.min(1, Math.max(0, (sourceLine - blockStartLine) / blockLines))

    const sy = cache.startYs[T]
    if (!isNaN(sy)) {
      // Layout ready: set scrollTop directly (no flash)
      pendingProgrammaticScrollRef.current++
      container.scrollTop = cache.baseOffset + sy + f * (cache.heights[T] ?? 0)
      repaint()
      return
    }
    // Layout not yet started for this block: defer to layout effect
    initialAnchorRef.current = { block: T, fraction: f }
  }, [repaint])

  showSourceLineRef.current = showSourceLine

  const handleScroll = useCallback(() => {
    repaint()
    if (pendingProgrammaticScrollRef.current > 0) {
      pendingProgrammaticScrollRef.current--
      return
    }
    const b = bindingRef.current
    if (b && activeRef.current) {
      const cache = cacheRef.current
      const { startYs, heights, baseOffset, firstDefinedIdx } = cache
      const N = startYs.length
      if (N === 0 || firstDefinedIdx >= N) return
      const container = containerRef.current
      if (!container) return
      const relScrollTop = container.scrollTop - baseOffset
      const from = hitTestRange(startYs, firstDefinedIdx, N - 1, relScrollTop)
      const bs = blocksRef.current
      const blockStartLine = bs[from]?.startLine ?? 0
      const nextStartLine = bs[from + 1]?.startLine ?? blockStartLine + 1
      const blockLines = Math.max(1, nextStartLine - blockStartLine)
      const blockH = Math.max(1, heights[from] ?? 1)
      const fraction = Math.min(1, Math.max(0, (relScrollTop - (startYs[from] ?? 0)) / blockH))
      b.reportSourceLine(blockStartLine + Math.min(blockLines - 1, Math.floor(fraction * blockLines)))
    }
  }, [repaint])

  // REVIEW: useEffect used because active prop change triggers a DOM scroll side effect
  useEffect(() => {
    if (!active || !bindingRef.current) return
    showSourceLineRef.current(bindingRef.current.getSourceLine())
  }, [active])

  // REVIEW: useEffect used because progressive layout requires requestIdleCallback across render cycles
  useEffect(() => {
    if (canvasWidth === 0 || blocks.length === 0) return

    const cache = cacheRef.current
    const gen = ++cache.gen
    const N = blocks.length

    // Consume pending anchor (stored by showSourceLine / active effect)
    const anchor = initialAnchorRef.current
    initialAnchorRef.current = null

    const T = anchor ? Math.min(anchor.block, N - 1) : 0
    const f = anchor ? anchor.fraction : 0

    // Initialize cache
    cache.layouts = blocks.map(() => null)
    cache.heights = blocks.map(b => estimateSectionHeight(b, fontSize))
    cache.startYs = new Array(N).fill(NaN)
    cache.baseOffset = 0
    cache.anchorBlock = T
    cache.anchorFraction = f
    cache.firstDefinedIdx = T

    // Phase 1: startYs[T..N-1] seeded with estimates; Phase 2 fills [0..T-1] in reverse.
    cache.startYs[T] = PV
    for (let i = T + 1; i < N; i++) cache.startYs[i] = cache.startYs[i - 1] + cache.heights[i - 1]
    cache.totalHeight = cache.startYs[N - 1] + cache.heights[N - 1] + PV  // baseOffset=0 initially
    setTotalHeight(cache.totalHeight)
    setSel(null)
    setCodeTokensList(new Array(codeBlocks.length).fill(undefined))

    let phase1Idx = T
    let phase2Idx = T - 1
    let phase1Done = false
    let thresholdIdx = 0

    // Set scrollTop to show anchorBlock at anchorFraction from viewport top.
    // Uses current baseOffset so it's correct at any point during Phase 2.
    // Schedules via RAF so DOM height (totalHeight) is committed before we scroll.
    function scheduleScrollRaf() {
      requestAnimationFrame(() => {
        if (gen !== cache.gen) return
        const container = containerRef.current
        if (!container) return
        const sy = cache.startYs[cache.anchorBlock]
        if (isNaN(sy)) return
        pendingProgrammaticScrollRef.current++
        container.scrollTop = cache.baseOffset + sy + cache.anchorFraction * (cache.heights[cache.anchorBlock] ?? 0)
      })
    }

    async function tokenizeBatch(cis: number[]) {
      for (const ci of cis) {
        if (gen !== cache.gen) return
        const b = codeBlocks[ci]
        if (!b?.lang) continue
        const key = `${b.lang}::${b.text}`
        let tokens = globalTokenCache.get(key)
        if (!tokens) {
          tokens = await tokenize(b.text, b.lang)
          if (gen !== cache.gen) return
          globalTokenCache.set(key, tokens)
        }
        const tok = tokens
        setCodeTokensList(prev => {
          if (prev.length !== codeBlocks.length) return prev
          const next = prev.slice()
          next[ci] = tok
          return next
        })
      }
    }

    function layoutBatch() {
      if (gen !== cache.gen) return
      const threshold = THRESHOLDS[Math.min(thresholdIdx, THRESHOLDS.length - 1)]
      let batchLines = 0
      const batchCis: number[] = []
      let scrollDelta = 0  // accumulated Phase 2 scroll adjustment for this batch

      // Phase 1: blocks T..N-1 forward
      while (!phase1Done && phase1Idx < N) {
        const i = phase1Idx++
        const sl = layoutSingleBlock(measureCtx, blocks[i], canvasWidth, fontSize, fontFamily, blockCodeIdxs[i])
        cache.layouts[i] = sl
        const oldH = cache.heights[i]
        cache.heights[i] = sl.height
        if (oldH !== sl.height) updatePhase1StartYs(cache, i)
        if (i === N - 1) phase1Done = true
        batchLines += blockSourceLines[i]
        if (blocks[i].kind === 'code') batchCis.push(blockCodeIdxs[i])
        if (batchLines >= threshold) {
          thresholdIdx++
          cache.totalHeight = cache.baseOffset + cache.startYs[N - 1] + cache.heights[N - 1] + PV
          setTotalHeight(cache.totalHeight)
          tokenizeBatch(batchCis).catch(() => {})
          if (anchor) scheduleScrollRaf()
          requestIdleCallback(() => layoutBatch())
          return
        }
      }

      // Phase 1 complete in this batch — set initial scroll position
      if (phase1Done && anchor) scheduleScrollRaf()

      // Phase 2: blocks T-1, T-2, ..., 0 reverse
      // Each block: extend startYs upward, grow baseOffset, totalHeight, and scrollTop.
      while (phase2Idx >= 0) {
        const i = phase2Idx--
        const sl = layoutSingleBlock(measureCtx, blocks[i], canvasWidth, fontSize, fontFamily, blockCodeIdxs[i])
        cache.layouts[i] = sl
        cache.heights[i] = sl.height
        cache.startYs[i] = cache.startYs[i + 1] - sl.height
        cache.baseOffset += sl.height
        cache.totalHeight += sl.height
        cache.firstDefinedIdx = i
        scrollDelta += sl.height
        batchLines += blockSourceLines[i]
        if (blocks[i].kind === 'code') batchCis.push(blockCodeIdxs[i])
        if (batchLines >= threshold) {
          thresholdIdx++
          // Apply all Phase 2 scroll adjustments as a single change (avoids event coalescing issues)
          if (scrollDelta > 0) {
            const container = containerRef.current
            if (container) {
              pendingProgrammaticScrollRef.current++
              container.scrollTop += scrollDelta
            }
          }
          setTotalHeight(cache.totalHeight)
          tokenizeBatch(batchCis).catch(() => {})
          requestIdleCallback(() => layoutBatch())
          return
        }
      }

      // All blocks done
      if (scrollDelta > 0) {
        const container = containerRef.current
        if (container) {
          pendingProgrammaticScrollRef.current++
          container.scrollTop += scrollDelta
        }
      }
      setTotalHeight(cache.totalHeight)
      tokenizeBatch(batchCis).catch(() => {})
    }

    layoutBatch()
  }, [blocks, canvasWidth, fontSize, fontFamily, measureCtx, blockCodeIdxs, blockSourceLines, codeBlocks])

  useLayoutEffect(() => {
    repaint()
  }, [repaint, totalHeight, sel, codeTokensList])

  // REVIEW: useEffect used because ResizeObserver must be registered after mount
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0
      // Skip when container is hidden (display:none → w=0): preserves canvasWidth
      // state so switching back to this tab doesn't re-trigger the layout effect.
      if (w > 0) {
        setCanvasWidth(w)
        const canvas = canvasRef.current
        if (canvas) canvas.style.height = container.clientHeight + 'px'
      }
      repaint()
    })
    ro.observe(container)
    return () => ro.disconnect()
  }, [repaint])

  // REVIEW: useEffect used because global keydown must be registered after mount
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'c') return
      const currentSel = selRef.current
      if (!currentSel) return
      const text = extractSelectedText(cacheRef.current.layouts, currentSel.anchor, currentSel.head)
      if (text) navigator.clipboard.writeText(text).catch(() => {})
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const pointerToSLC = useCallback((e: React.PointerEvent<HTMLCanvasElement>): SectionLineCol => {
    const canvas = canvasRef.current!
    const container = containerRef.current!
    const rect = canvas.getBoundingClientRect()
    const px = e.clientX - rect.left
    // Absolute Y in content space
    const absY = e.clientY - rect.top + container.scrollTop
    const { layouts, startYs, baseOffset, firstDefinedIdx } = cacheRef.current
    const N = layouts.length
    if (N === 0 || firstDefinedIdx >= N) return { sectionIdx: 0, line: 0, col: 0 }
    const relY = absY - baseOffset
    const si = hitTestRange(startYs, firstDefinedIdx, N - 1, relY)
    const layout = layouts[si]
    if (!layout || layout.lines.length === 0) return { sectionIdx: si, line: 0, col: 0 }
    const localPy = relY - (startYs[si] ?? 0)
    const localLine = hitTestLineInSection(layout, localPy)
    const line = layout.lines[localLine]
    return { sectionIdx: si, line: localLine, col: line ? hitTestCol(line, px) : 0 }
  }, [])

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return
    const lc = pointerToSLC(e)
    dragAnchorRef.current = lc
    setSel({ anchor: lc, head: lc })
    ;(e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId)
    e.preventDefault()
  }, [pointerToSLC])

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!(e.buttons & 1) || !dragAnchorRef.current) return
    setSel({ anchor: dragAnchorRef.current, head: pointerToSLC(e) })
  }, [pointerToSLC])

  const handlePointerUp = useCallback(() => { dragAnchorRef.current = null }, [])

  const copyText = useCallback(() => {
    const s = selRef.current
    if (!s) return
    const text = extractSelectedText(cacheRef.current.layouts, s.anchor, s.head)
    if (text) navigator.clipboard.writeText(text).catch(() => {})
  }, [])

  const selectAllText = useCallback(() => {
    const layouts = cacheRef.current.layouts
    const lastSi = layouts.length - 1
    if (lastSi < 0) return
    const lastLayout = layouts[lastSi]
    const lastLine = lastLayout ? Math.max(0, lastLayout.lines.length - 1) : 0
    const lastCol = lastLayout?.lines[lastLine]?.plainText.length ?? 0
    setSel({
      anchor: { sectionIdx: 0, line: 0, col: 0 },
      head: { sectionIdx: lastSi, line: lastLine, col: lastCol },
    })
  }, [])

  const menuItems = useMemo((): ContextMenuItem[] => {
    const hasSel = sel !== null
    const builtins: ContextMenuBuiltins = {
      copy:      { label: '复制', onClick: copyText,      disabled: !hasSel },
      selectAll: { label: '全选', onClick: selectAllText, disabled: false },
    }
    return contextMenuItems
      ? contextMenuItems(builtins)
      : [builtins.copy, { label: '', onClick: () => {}, separator: true }, builtins.selectAll]
  }, [sel, copyText, selectAllText, contextMenuItems])

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setMenuPos({ x: e.clientX, y: e.clientY })
  }, [])

  useImperativeHandle(ref, () => ({
    getVisibleBlocks: () => getVisibleBlocks(),
    showBlocks: (from: number) => showBlocksRef.current(from),
    updateBlock(idx: number, newBlock: MarkdownBlock) {
      const cache = cacheRef.current
      const N = cache.layouts.length
      if (idx < 0 || idx >= N) return
      const sy = cache.startYs[idx]
      if (isNaN(sy)) return  // block not yet laid out
      const sl = layoutSingleBlock(measureCtx, newBlock, canvasWidth, fontSize, fontFamily, blockCodeIdxs[idx])
      cache.layouts[idx] = sl
      const oldH = cache.heights[idx]
      cache.heights[idx] = sl.height
      if (oldH !== sl.height) {
        const delta = sl.height - oldH
        if (idx >= cache.anchorBlock) {
          // Below or at anchor: shift all subsequent startYs forward
          updatePhase1StartYs(cache, idx)
        } else {
          // Above anchor: shift this block's startY and adjust baseOffset/scrollTop
          cache.startYs[idx] = cache.startYs[idx + 1] - sl.height
          cache.baseOffset += delta
          cache.totalHeight += delta
          const container = containerRef.current
          if (container) {
            pendingProgrammaticScrollRef.current++
            container.scrollTop += delta
          }
          setTotalHeight(cache.totalHeight)
          repaint()
          return
        }
        setTotalHeight(cache.totalHeight)
      }
      repaint()
    },
  }), [repaint, getVisibleBlocks, measureCtx, canvasWidth, fontSize, fontFamily, blockCodeIdxs])

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ position: 'relative', overflow: 'auto', height: '100%', width: '100%', userSelect: 'none', ...style }}
      onScroll={handleScroll}
    >
      <div style={{ height: totalHeight, position: 'relative' }}>
        <canvas
          ref={canvasRef}
          style={{ position: 'sticky', top: 0, display: 'block', width: '100%', cursor: 'text' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onContextMenu={handleContextMenu}
        />
      </div>
      {menuPos && (
        <ContextMenu
          x={menuPos.x}
          y={menuPos.y}
          items={menuItems}
          onClose={() => setMenuPos(null)}
        />
      )}
    </div>
  )
})
