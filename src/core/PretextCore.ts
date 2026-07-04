import {
  BlockMaker,
  blockMakerGFM,
  blockMakerMath,
  blockMakerFrontMatter,
  type Block,
  type BlockMakerPlugin,
} from 'blockmark'
import type { PretextBinding } from './binding'
import {
  layoutSingleBlock,
  estimateSectionHeight,
  hitTestLineInSection,
  hitTestCol,
  extractSelectedText,
  PV,
  type SectionLayout,
  type SectionLineCol,
  type HighlightToken,
} from './layout'
import { renderMarkdown, type SelectionRange } from './renderer'
import type { PretextCoreOptions, PretextCoreHandle, ContextMenuItem, ContextMenuBuiltins } from './types'
import { searchLayouts, INITIAL_SEARCH_STATE, type SearchState, type MdSearchMatch } from './search'

const THRESHOLDS = [200, 400, 800, 1600]

type SectionCache = {
  layouts: (SectionLayout | null)[]
  heights: number[]
  startYs: number[]
  totalHeight: number
  gen: number
  baseOffset: number
  anchorBlock: number
  anchorFraction: number
  firstDefinedIdx: number
}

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

function wordBoundsAt(text: string, col: number): [number, number] {
  const clampedCol = Math.min(col, Math.max(0, text.length - 1))
  const isWord = (c: string) => /\w/.test(c)
  const atWord = isWord(text[clampedCol] ?? '')
  let s = clampedCol, e = clampedCol
  while (s > 0 && isWord(text[s - 1]) === atWord) s--
  while (e < text.length && isWord(text[e]) === atWord) e++
  return [s, e]
}

function hitTestRange(startYs: number[], lo: number, hi: number, py: number): number {
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (startYs[mid] <= py) lo = mid
    else hi = mid - 1
  }
  return lo
}

export class PretextCore {
  // --- Options ---
  private opts: {
    value: string
    fontSize: number
    fontFamily: string
    className: string
    style: string
    binding: PretextBinding | undefined
    active: boolean
    plugins: BlockMakerPlugin[]
    highlight: ((code: string, lang: string) => HighlightToken[][] | null) | undefined
    contextMenuItems: (builtins: ContextMenuBuiltins) => ContextMenuItem[]
  }

  // --- DOM ---
  private host: HTMLElement
  private scrollPane!: HTMLDivElement
  private spacer!: HTMLDivElement
  private canvas!: HTMLCanvasElement
  private menuEl: HTMLDivElement | null = null

  // --- Layout engine ---
  private cache!: SectionCache
  private measureCtx: CanvasRenderingContext2D
  private canvasWidth = 0

  // --- Derived from parsing ---
  private blocks: Block[] = []
  private blockSourceLines: number[] = []

  // --- State ---
  private selection: SelectionRange | null = null
  private pendingAnchor: { block: number; fraction: number } | null = null
  private pendingProgrammaticScrolls = 0
  private destroyed = false

  // --- Pending async ---
  private animationFrameId: number | null = null
  private idleCallbackId: number | null = null
  private resizeObserver: ResizeObserver | null = null

  // --- Drag state ---
  private dragAnchor: SectionLineCol | null = null

  // --- Search state ---
  private searchState: SearchState = { ...INITIAL_SEARCH_STATE }
  private searchMatches: MdSearchMatch[] = []
  private onSearchStateChange: PretextCoreOptions['onSearchStateChange']

  // --- Imperative handle ---
  readonly handle: PretextCoreHandle

  constructor(host: HTMLElement, options: PretextCoreOptions) {
    this.host = host
    this.opts = {
      value: options.value,
      fontSize: options.fontSize ?? 14,
      fontFamily: options.fontFamily ?? 'Menlo, Monaco, "Courier New", monospace',
      className: options.className ?? '',
      style: options.style ?? '',
      binding: options.binding,
      active: options.active ?? false,
      plugins: options.plugins ?? [],
      highlight: options.highlight,
      contextMenuItems: options.contextMenuItems ?? (() => []),
    }

    const oc = document.createElement('canvas')
    this.measureCtx = oc.getContext('2d')!
    this.onSearchStateChange = options.onSearchStateChange

    this.handle = {
      getVisibleBlocks: () => this.getVisibleBlocks(),
      showBlocks: (from: number) => this.showBlocks(from),
      updateBlock: (idx: number, newBlock: Block) => this.updateBlock(idx, newBlock),
      openSearch: (query?: string) => this.openSearch(query),
      closeSearch: () => this.closeSearch(),
      setSearchQuery: (q: string) => this.setSearchQuery(q),
      searchNext: () => this.searchNext(),
      searchPrev: () => this.searchPrev(),
      setSearchCaseSensitive: (v: boolean) => this.setSearchCaseSensitive(v),
      setSearchWholeWord: (v: boolean) => this.setSearchWholeWord(v),
      setSearchUseRegex: (v: boolean) => this.setSearchUseRegex(v),
      toggleReplace: () => this.toggleReplace(),
      setReplaceQuery: (q: string) => this.setReplaceQuery(q),
      setPreserveCase: (v: boolean) => this.setPreserveCase(v),
      replace: () => this.replace(),
      replaceAll: () => this.replaceAll(),
    }

    this.mount()
  }

  // =====================================================================
  // Public API
  // =====================================================================

  updateOptions(opts: Partial<PretextCoreOptions>): void {
    const prevValue = this.opts.value
    const prevFontSize = this.opts.fontSize
    const prevFontFamily = this.opts.fontFamily
    const prevHighlight = this.opts.highlight

    if (opts.value !== undefined) this.opts.value = opts.value
    if (opts.fontSize !== undefined) this.opts.fontSize = opts.fontSize
    if (opts.fontFamily !== undefined) this.opts.fontFamily = opts.fontFamily
    if (opts.className !== undefined) {
      this.opts.className = opts.className
      this.scrollPane.className = opts.className
    }
    if (opts.style !== undefined) {
      this.opts.style = opts.style
      if (opts.style) this.scrollPane.setAttribute('style', opts.style)
    }
    if (opts.binding !== undefined) this.opts.binding = opts.binding
    if (opts.plugins !== undefined) this.opts.plugins = opts.plugins
    if ('highlight' in opts) this.opts.highlight = opts.highlight
    if (opts.contextMenuItems !== undefined) this.opts.contextMenuItems = opts.contextMenuItems
    if (opts.onSearchStateChange !== undefined) this.onSearchStateChange = opts.onSearchStateChange

    if (opts.value !== undefined || opts.fontSize !== undefined || opts.fontFamily !== undefined || 'highlight' in opts) {
      if (
        this.opts.value !== prevValue ||
        this.opts.fontSize !== prevFontSize ||
        this.opts.fontFamily !== prevFontFamily ||
        this.opts.highlight !== prevHighlight
      ) {
        this.startLayout()
      }
    }

    if (opts.active !== undefined) {
      this.opts.active = opts.active
      if (this.opts.active && this.opts.binding) {
        this.showSourceLine(this.opts.binding.getSourceLine())
      }
    }

    this.repaint()
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true

    if (this.idleCallbackId != null) cancelIdleCallback(this.idleCallbackId)
    if (this.animationFrameId != null) cancelAnimationFrame(this.animationFrameId)
    if (this.resizeObserver) this.resizeObserver.disconnect()

    this.removeContextMenu()

    this.scrollPane?.removeEventListener('scroll', this.handleScroll)
    this.canvas?.removeEventListener('pointerdown', this.handlePointerDown)
    this.canvas?.removeEventListener('pointermove', this.handlePointerMove)
    this.canvas?.removeEventListener('pointerup', this.handlePointerUp)
    this.canvas?.removeEventListener('click', this.handleClick)
    this.canvas?.removeEventListener('contextmenu', this.handleContextMenu)
    window.removeEventListener('keydown', this.handleKeyDown)

    this.host.replaceChildren()
  }

  // =====================================================================
  // DOM setup
  // =====================================================================

  private mount(): void {
    this.scrollPane = document.createElement('div')
    this.scrollPane.className = this.opts.className
    this.scrollPane.tabIndex = -1
    let styleCss = 'position:relative;overflow:auto;height:100%;width:100%;user-select:none;outline:none'
    if (this.opts.style) styleCss += ';' + this.opts.style
    this.scrollPane.style.cssText = styleCss

    this.spacer = document.createElement('div')
    this.spacer.style.cssText = 'position:relative;height:0px'

    this.canvas = document.createElement('canvas')
    this.canvas.style.cssText = 'position:sticky;top:0;display:block;width:100%;cursor:text'

    this.spacer.appendChild(this.canvas)
    this.scrollPane.appendChild(this.spacer)
    this.host.appendChild(this.scrollPane)

    this.scrollPane.addEventListener('scroll', this.handleScroll)
    this.canvas.addEventListener('pointerdown', this.handlePointerDown)
    this.canvas.addEventListener('pointermove', this.handlePointerMove)
    this.canvas.addEventListener('pointerup', this.handlePointerUp)
    this.canvas.addEventListener('click', this.handleClick)
    this.canvas.addEventListener('contextmenu', this.handleContextMenu)
    window.addEventListener('keydown', this.handleKeyDown)

    this.resizeObserver = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0
      if (w > 0) {
        const hadWidth = this.canvasWidth > 0
        this.canvasWidth = w
        this.canvas.style.height = this.scrollPane.clientHeight + 'px'
        if (!hadWidth) {
          this.startLayout()
          return
        }
      }
      this.repaint()
    })
    this.resizeObserver.observe(this.scrollPane)

    this.startLayout()
  }

  // =====================================================================
  // Layout engine
  // =====================================================================

  private startLayout(): void {
    if (this.destroyed || this.canvasWidth === 0) return

    if (this.idleCallbackId != null) { cancelIdleCallback(this.idleCallbackId); this.idleCallbackId = null }
    if (this.animationFrameId != null) { cancelAnimationFrame(this.animationFrameId); this.animationFrameId = null }
    this.selection = null

    const anchor = this.pendingAnchor
    this.pendingAnchor = null

    const cache: SectionCache = this.cache = {
      layouts: [], heights: [], startYs: [], totalHeight: 0,
      gen: 0, baseOffset: 0, anchorBlock: 0, anchorFraction: 0, firstDefinedIdx: 0,
    }
    const gen = ++cache.gen

    this.blocks = []
    this.blockSourceLines = []

    let phase1Idx = 0
    let phase2Idx = -1
    let phase1Done = false
    let thresholdIdx = 0

    const scheduleScrollRaf = () => {
      this.animationFrameId = requestAnimationFrame(() => {
        if (gen !== cache.gen || this.destroyed) return
        const sy = cache.startYs[cache.anchorBlock]
        if (isNaN(sy)) return
        this.pendingProgrammaticScrolls++
        this.scrollPane.scrollTop = cache.baseOffset + sy + cache.anchorFraction * (cache.heights[cache.anchorBlock] ?? 0)
      })
    }

    const layoutBatch = () => {
      this.idleCallbackId = null
      if (gen !== cache.gen || this.destroyed) return
      const threshold = THRESHOLDS[Math.min(thresholdIdx, THRESHOLDS.length - 1)]
      let batchLines = 0
      let scrollDelta = 0

      // Phase 1: forward from anchor
      while (!phase1Done && phase1Idx < this.blocks.length) {
        const N = this.blocks.length
        const i = phase1Idx++
        const sl = layoutSingleBlock(this.measureCtx, this.blocks[i], this.canvasWidth, this.opts.fontSize, this.opts.fontFamily, this.opts.highlight)
        cache.layouts[i] = sl
        const oldH = cache.heights[i]
        cache.heights[i] = sl.height
        if (oldH !== sl.height) updatePhase1StartYs(cache, i)
        batchLines += this.blockSourceLines[i]
        if (batchLines >= threshold) {
          thresholdIdx++
          cache.totalHeight = cache.baseOffset + cache.startYs[N - 1] + cache.heights[N - 1] + PV
          this.setTotalHeight(cache.totalHeight)
          this.repaint()
          if (anchor) scheduleScrollRaf()
          this.idleCallbackId = requestIdleCallback(layoutBatch, { timeout: 50 })
          return
        }
      }

      if (!phase1Done && phase1Idx >= this.blocks.length) phase1Done = true

      if (phase1Done && anchor) scheduleScrollRaf()

      // Phase 2: reverse from anchor - 1 down to 0
      while (phase2Idx >= 0) {
        const i = phase2Idx--
        const sl = layoutSingleBlock(this.measureCtx, this.blocks[i], this.canvasWidth, this.opts.fontSize, this.opts.fontFamily, this.opts.highlight)
        cache.layouts[i] = sl
        cache.heights[i] = sl.height
        cache.startYs[i] = cache.startYs[i + 1] - sl.height
        cache.baseOffset += sl.height
        cache.totalHeight += sl.height
        cache.firstDefinedIdx = i
        scrollDelta += sl.height
        batchLines += this.blockSourceLines[i]
        if (batchLines >= threshold) {
          thresholdIdx++
          if (scrollDelta > 0) {
            this.pendingProgrammaticScrolls++
            this.scrollPane.scrollTop += scrollDelta
          }
          this.setTotalHeight(cache.totalHeight)
          this.repaint()
          this.idleCallbackId = requestIdleCallback(layoutBatch, { timeout: 50 })
          return
        }
      }

      // All done
      if (scrollDelta > 0) {
        this.pendingProgrammaticScrolls++
        this.scrollPane.scrollTop += scrollDelta
      }
      this.setTotalHeight(cache.totalHeight)
      this.repaint()
    }

    let bm: BlockMaker

    const onChanged = (_changedBlocks: Block[], _isEnd: boolean) => {
      if (gen !== cache.gen || this.destroyed) return
      const allBlocks = bm.allBlocks()
      const prevLen = this.blocks.length
      const N = allBlocks.length

      if (N === 0) {
        this.setTotalHeight(0)
        this.repaint()
        return
      }

      this.blocks = allBlocks
      this.blockSourceLines = allBlocks.map((b, i) => {
        const next = allBlocks[i + 1]
        return next ? Math.max(1, next.lineStart - b.lineStart) : Math.max(1, b.lineEnd - b.lineStart + 1)
      })

      if (prevLen === 0) {
        // First batch: initialize cache
        const T = anchor ? Math.min(anchor.block, N - 1) : 0
        const f = anchor ? anchor.fraction : 0
        cache.anchorBlock = T
        cache.anchorFraction = f
        cache.firstDefinedIdx = T
        phase1Idx = T
        phase2Idx = T - 1

        cache.layouts = allBlocks.map(() => null)
        cache.heights = allBlocks.map(b => estimateSectionHeight(b, this.opts.fontSize))
        cache.startYs = new Array(N).fill(NaN)
        cache.startYs[T] = PV
        for (let i = T + 1; i < N; i++) cache.startYs[i] = cache.startYs[i - 1] + cache.heights[i - 1]
        cache.totalHeight = cache.startYs[N - 1] + cache.heights[N - 1] + PV
        this.setTotalHeight(cache.totalHeight)

        layoutBatch()
      } else if (N > prevLen) {
        // Extend cache for newly arrived blocks
        for (let i = prevLen; i < N; i++) {
          cache.layouts.push(null)
          const h = estimateSectionHeight(allBlocks[i], this.opts.fontSize)
          cache.heights.push(h)
          const prevStartY = cache.startYs[i - 1] ?? PV
          cache.startYs.push(prevStartY + (cache.heights[i - 1] ?? 0))
        }
        cache.totalHeight = cache.baseOffset + cache.startYs[N - 1] + cache.heights[N - 1] + PV
        this.setTotalHeight(cache.totalHeight)

        if (phase1Done) {
          phase1Done = false
          phase1Idx = prevLen
          if (this.idleCallbackId === null) layoutBatch()
        }
      }
    }

    bm = new BlockMaker({ indentedCode: false })
      .use(blockMakerGFM)
      .use(blockMakerMath)
      .use(blockMakerFrontMatter)

    for (const plugin of this.opts.plugins) {
      bm = bm.use(plugin)
    }

    bm.changed(onChanged)
    bm.parse(this.opts.value)

    // Handle empty document
    if (this.blocks.length === 0) {
      this.setTotalHeight(0)
      this.repaint()
    }
  }

  private updatePhase1StartYsShim(fromIdx: number): void {
    updatePhase1StartYs(this.cache, fromIdx)
  }

  // =====================================================================
  // Rendering
  // =====================================================================

  private setTotalHeight(h: number): void {
    this.spacer.style.height = h + 'px'
  }

  private repaint(): void {
    if (this.destroyed) return
    const { canvas, scrollPane } = this
    if (!canvas || !scrollPane) return

    const dpr = window.devicePixelRatio || 1
    const rect = canvas.getBoundingClientRect()
    const w = Math.round(rect.width * dpr)
    const h = Math.round(rect.height * dpr)
    if (w > 0 && h > 0 && (canvas.width !== w || canvas.height !== h)) {
      canvas.width = w
      canvas.height = h
    }

    const { layouts, startYs, heights, baseOffset } = this.cache ?? {}
    if (!layouts) return

    const scrollTop = scrollPane.scrollTop
    const viewH = h / dpr

    const visible: Array<{ layout: SectionLayout; startY: number; sectionIdx: number }> = []
    for (let i = 0; i < layouts.length; i++) {
      const sy = startYs[i]
      if (isNaN(sy)) continue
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
      selection: this.selection,
      fontSize: this.opts.fontSize,
      fontFamily: this.opts.fontFamily,
      searchHighlights: this.searchState.isOpen ? this.searchMatches : undefined,
      searchCurrentIdx: this.searchState.currentIndex,
    })
  }

  // =====================================================================
  // Scroll
  // =====================================================================

  private handleScroll = (): void => {
    this.repaint()
    if (this.pendingProgrammaticScrolls > 0) {
      this.pendingProgrammaticScrolls--
      return
    }
    const b = this.opts.binding
    if (b && this.opts.active) {
      const cache = this.cache
      if (!cache) return
      const { startYs, heights, baseOffset, firstDefinedIdx } = cache
      const N = startYs.length
      if (N === 0 || firstDefinedIdx >= N) return
      const relScrollTop = this.scrollPane.scrollTop - baseOffset
      const from = hitTestRange(startYs, firstDefinedIdx, N - 1, relScrollTop)
      const blockStartLine = this.blocks[from]?.lineStart ?? 0
      const nextStartLine = this.blocks[from + 1]?.lineStart ?? blockStartLine + 1
      const blockLines = Math.max(1, nextStartLine - blockStartLine)
      const blockH = Math.max(1, heights[from] ?? 1)
      const fraction = Math.min(1, Math.max(0, (relScrollTop - (startYs[from] ?? 0)) / blockH))
      b.reportSourceLine(blockStartLine + Math.min(blockLines - 1, Math.floor(fraction * blockLines)))
    }
  }

  private showSourceLine(sourceLine: number): void {
    const bs = this.blocks
    const cache = this.cache
    if (!cache || bs.length === 0) return

    let T = 0
    for (let i = 0; i < bs.length; i++) {
      if (bs[i].lineStart <= sourceLine) T = i
      else break
    }
    const blockStartLine = bs[T]?.lineStart ?? 0
    const nextStartLine = bs[T + 1]?.lineStart ?? blockStartLine + 1
    const blockLines = Math.max(1, nextStartLine - blockStartLine)
    const f = Math.min(1, Math.max(0, (sourceLine - blockStartLine) / blockLines))

    const sy = cache.startYs[T]
    if (!isNaN(sy)) {
      this.pendingProgrammaticScrolls++
      this.scrollPane.scrollTop = cache.baseOffset + sy + f * (cache.heights[T] ?? 0)
      this.repaint()
      return
    }
    this.pendingAnchor = { block: T, fraction: f }
  }

  // =====================================================================
  // Pointer / Selection
  // =====================================================================

  private ptrToSLC(e: MouseEvent): SectionLineCol {
    const { scrollPane, canvas } = this
    const rect = canvas.getBoundingClientRect()
    const px = e.clientX - rect.left
    const absY = e.clientY - rect.top + scrollPane.scrollTop
    const cache = this.cache
    if (!cache) return { sectionIdx: 0, line: 0, col: 0 }
    const { layouts, startYs, baseOffset, firstDefinedIdx } = cache
    const N = layouts.length
    if (N === 0 || firstDefinedIdx >= N) return { sectionIdx: 0, line: 0, col: 0 }
    const relY = absY - baseOffset
    const si = hitTestRange(startYs, firstDefinedIdx, N - 1, relY)
    const layout = layouts[si]
    if (!layout || layout.lines.length === 0) return { sectionIdx: si, line: 0, col: 0 }
    const localPy = relY - (startYs[si] ?? 0)
    const localLine = hitTestLineInSection(layout, localPy, px)
    const line = layout.lines[localLine]
    return { sectionIdx: si, line: localLine, col: line ? hitTestCol(line, px) : 0 }
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return
    this.scrollPane.focus()
    const lc = this.ptrToSLC(e)
    this.dragAnchor = lc
    this.selection = { anchor: lc, head: lc }
    ;(e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId)
    this.repaint()
    e.preventDefault()
  }

  private handleClick = (e: MouseEvent): void => {
    if (e.detail < 2) return
    const lc = this.ptrToSLC(e)
    const plainText = this.cache?.layouts[lc.sectionIdx]?.lines[lc.line]?.plainText ?? ''
    if (e.detail === 2) {
      const [wordStart, wordEnd] = wordBoundsAt(plainText, lc.col)
      this.selection = { anchor: { ...lc, col: wordStart }, head: { ...lc, col: wordEnd } }
    } else {
      this.selection = { anchor: { ...lc, col: 0 }, head: { ...lc, col: plainText.length } }
    }
    this.dragAnchor = null
    this.repaint()
  }

  private handlePointerMove = (e: PointerEvent): void => {
    if (!(e.buttons & 1) || !this.dragAnchor) return
    this.selection = { anchor: this.dragAnchor, head: this.ptrToSLC(e) }
    this.repaint()
  }

  private handlePointerUp = (): void => {
    this.dragAnchor = null
  }

  // =====================================================================
  // Keyboard
  // =====================================================================

  private handleKeyDown = (e: KeyboardEvent): void => {
    const ctrl = e.ctrlKey || e.metaKey
    const hasFocus = document.activeElement === this.scrollPane
    if (ctrl && e.key.toLowerCase() === 'f') {
      if (!hasFocus) return
      e.preventDefault()
      this.openSearch()
      return
    }
    if (e.key === 'Escape' && this.searchState.isOpen) {
      e.preventDefault()
      this.closeSearch()
      return
    }
    if (!hasFocus || !ctrl || e.key.toLowerCase() !== 'c') return
    const sel = this.selection
    if (!sel) return
    const text = extractSelectedText(this.cache.layouts, sel.anchor, sel.head)
    if (text) navigator.clipboard.writeText(text).catch(() => {})
  }

  // =====================================================================
  // Context menu
  // =====================================================================

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault()
    const items = this.buildMenuItems()
    this.showContextMenu(e.clientX, e.clientY, items)
  }

  private buildMenuItems(): ContextMenuItem[] {
    const sel = this.selection
    const hasSel = sel !== null && !(
      sel.anchor.sectionIdx === sel.head.sectionIdx &&
      sel.anchor.line === sel.head.line &&
      sel.anchor.col === sel.head.col
    )
    const copyText = () => {
      const s = this.selection
      if (!s) return
      const text = extractSelectedText(this.cache.layouts, s.anchor, s.head)
      if (text) navigator.clipboard.writeText(text).catch(() => {})
    }
    const selectAll = () => {
      const layouts = this.cache.layouts
      const lastSi = layouts.length - 1
      if (lastSi < 0) return
      const lastLayout = layouts[lastSi]
      const lastLine = lastLayout ? Math.max(0, lastLayout.lines.length - 1) : 0
      const lastCol = lastLayout?.lines[lastLine]?.plainText.length ?? 0
      this.selection = {
        anchor: { sectionIdx: 0, line: 0, col: 0 },
        head: { sectionIdx: lastSi, line: lastLine, col: lastCol },
      }
      this.repaint()
    }

    const builtins: ContextMenuBuiltins = {
      copy:      { label: '复制', onClick: copyText, disabled: !hasSel },
      selectAll: { label: '全选', onClick: selectAll, disabled: false },
    }
    const custom = this.opts.contextMenuItems(builtins)
    if (custom.length > 0) return custom
    return [builtins.copy, { label: '', onClick: () => {}, separator: true }, builtins.selectAll]
  }

  private showContextMenu(x: number, y: number, items: ContextMenuItem[]): void {
    this.removeContextMenu()

    const menu = document.createElement('div')
    menu.style.cssText = `position:fixed;left:${x}px;top:${y}px;background:#252526;border:1px solid #454545;border-radius:8px;padding:4px 0;z-index:9999;min-width:160px;box-shadow:0 4px 12px rgba(0,0,0,0.4);user-select:none`
    this.menuEl = menu

    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (item.separator) {
        const sep = document.createElement('div')
        sep.style.cssText = 'height:1px;background:#454545;margin:4px 0'
        menu.appendChild(sep)
        continue
      }
      const row = document.createElement('div')
      row.textContent = item.label
      row.style.cssText = `padding:5px 20px;font-size:13px;color:${item.disabled ? '#5a5a5a' : '#cccccc'};cursor:${item.disabled ? 'default' : 'pointer'};background:transparent`
      if (!item.disabled) {
        row.addEventListener('mouseenter', () => { row.style.background = '#094771' })
        row.addEventListener('mouseleave', () => { row.style.background = 'transparent' })
        row.addEventListener('click', () => {
          item.onClick()
          this.removeContextMenu()
        })
      }
      menu.appendChild(row)
    }

    document.body.appendChild(menu)

    const dismiss = (e: Event) => {
      if (e instanceof MouseEvent) {
        if (!menu.contains(e.target as Node)) this.removeContextMenu()
      } else if (e instanceof KeyboardEvent) {
        if (e.key === 'Escape') this.removeContextMenu()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', dismiss)
    ;(menu as any).__dismiss = dismiss
  }

  private removeContextMenu(): void {
    if (this.menuEl) {
      const dismiss = (this.menuEl as any).__dismiss
      if (dismiss) {
        document.removeEventListener('pointerdown', dismiss)
        document.removeEventListener('keydown', dismiss)
      }
      this.menuEl.remove()
      this.menuEl = null
    }
  }

  // =====================================================================
  // Search
  // =====================================================================

  openSearch(query?: string): void {
    const q = query ?? this.searchState.query
    this.searchState = { ...this.searchState, isOpen: true, query: q }
    this.recomputeSearch()
    this.notifySearchState()
  }

  closeSearch(): void {
    this.searchState = { ...INITIAL_SEARCH_STATE }
    this.searchMatches = []
    this.repaint()
    this.notifySearchState()
    this.scrollPane.focus()
  }

  setSearchQuery(q: string): void {
    this.searchState = { ...this.searchState, query: q }
    this.recomputeSearch()
    this.notifySearchState()
  }

  searchNext(): void {
    const { matchCount, currentIndex } = this.searchState
    if (matchCount === 0) return
    const next = (currentIndex + 1) % matchCount
    this.searchState = { ...this.searchState, currentIndex: next }
    this.scrollToMatch(next)
    this.repaint()
    this.notifySearchState()
  }

  searchPrev(): void {
    const { matchCount, currentIndex } = this.searchState
    if (matchCount === 0) return
    const prev = (currentIndex - 1 + matchCount) % matchCount
    this.searchState = { ...this.searchState, currentIndex: prev }
    this.scrollToMatch(prev)
    this.repaint()
    this.notifySearchState()
  }

  setSearchCaseSensitive(v: boolean): void {
    this.searchState = { ...this.searchState, caseSensitive: v }
    this.recomputeSearch()
    this.notifySearchState()
  }

  setSearchWholeWord(v: boolean): void {
    this.searchState = { ...this.searchState, wholeWord: v }
    this.recomputeSearch()
    this.notifySearchState()
  }

  setSearchUseRegex(v: boolean): void {
    this.searchState = { ...this.searchState, useRegex: v }
    this.recomputeSearch()
    this.notifySearchState()
  }

  toggleReplace(): void {
    this.searchState = { ...this.searchState, showReplace: !this.searchState.showReplace }
    this.notifySearchState()
  }

  setReplaceQuery(q: string): void {
    this.searchState = { ...this.searchState, replaceQuery: q }
    this.notifySearchState()
  }

  setPreserveCase(v: boolean): void {
    this.searchState = { ...this.searchState, preserveCase: v }
    this.notifySearchState()
  }

  replace(): void {}
  replaceAll(): void {}

  private recomputeSearch(): void {
    const { query, caseSensitive, wholeWord, useRegex } = this.searchState
    const { matches, regexError } = query
      ? searchLayouts(this.cache?.layouts ?? [], query, caseSensitive, wholeWord, useRegex)
      : { matches: [], regexError: null }
    this.searchMatches = matches
    const matchCount = matches.length
    let currentIndex = matchCount > 0 ? Math.min(Math.max(this.searchState.currentIndex, 0), matchCount - 1) : -1
    this.searchState = { ...this.searchState, matchCount, currentIndex, regexError }
    if (currentIndex >= 0) this.scrollToMatch(currentIndex)
    this.repaint()
  }

  private scrollToMatch(idx: number): void {
    const m = this.searchMatches[idx]
    if (!m) return
    const cache = this.cache
    if (!cache) return
    const si = m.sectionIdx
    const sy = cache.startYs[si]
    if (isNaN(sy)) return
    const absY = sy + cache.baseOffset
    const scrollTop = this.scrollPane.scrollTop
    const viewH = this.scrollPane.clientHeight
    if (absY < scrollTop || absY + (cache.heights[si] ?? 0) > scrollTop + viewH) {
      this.pendingProgrammaticScrolls++
      this.scrollPane.scrollTop = Math.max(0, absY - viewH / 4)
    }
  }

  private notifySearchState(): void {
    if (!this.onSearchStateChange) return
    const actions = {
      setQuery: (q: string) => this.setSearchQuery(q),
      next: () => this.searchNext(),
      prev: () => this.searchPrev(),
      close: () => this.closeSearch(),
      setCaseSensitive: (v: boolean) => this.setSearchCaseSensitive(v),
      setWholeWord: (v: boolean) => this.setSearchWholeWord(v),
      setUseRegex: (v: boolean) => this.setSearchUseRegex(v),
      toggleReplace: () => this.toggleReplace(),
      setReplaceQuery: (q: string) => this.setReplaceQuery(q),
      setPreserveCase: (v: boolean) => this.setPreserveCase(v),
      replace: () => this.replace(),
      replaceAll: () => this.replaceAll(),
    }
    this.onSearchStateChange(this.searchState, actions)
  }

  // =====================================================================
  // Imperative methods
  // =====================================================================

  private getVisibleBlocks(): { from: number; to: number } {
    const cache = this.cache
    if (!cache) return { from: 0, to: 0 }
    const { startYs, firstDefinedIdx, baseOffset } = cache
    const N = startYs.length
    if (N === 0 || firstDefinedIdx >= N) return { from: 0, to: 0 }
    const relScrollTop = this.scrollPane.scrollTop - baseOffset
    const viewH = this.scrollPane.clientHeight
    const from = hitTestRange(startYs, firstDefinedIdx, N - 1, relScrollTop)
    const to = hitTestRange(startYs, firstDefinedIdx, N - 1, Math.max(relScrollTop, relScrollTop + viewH - 1))
    return { from, to }
  }

  private showBlocks(from: number): void {
    if (from >= 0 && from < this.blocks.length) {
      this.showSourceLine(this.blocks[from].lineStart)
    }
  }

  private updateBlock(idx: number, newBlock: Block): void {
    const cache = this.cache
    if (!cache) return
    const N = cache.layouts.length
    if (idx < 0 || idx >= N) return
    const sy = cache.startYs[idx]
    if (isNaN(sy)) return

    this.blocks[idx] = newBlock
    const sl = layoutSingleBlock(this.measureCtx, newBlock, this.canvasWidth, this.opts.fontSize, this.opts.fontFamily, this.opts.highlight)
    cache.layouts[idx] = sl
    const oldH = cache.heights[idx]
    cache.heights[idx] = sl.height

    if (oldH !== sl.height) {
      const delta = sl.height - oldH
      if (idx >= cache.anchorBlock) {
        this.updatePhase1StartYsShim(idx)
      } else {
        cache.startYs[idx] = cache.startYs[idx + 1] - sl.height
        cache.baseOffset += delta
        cache.totalHeight += delta
        this.pendingProgrammaticScrolls++
        this.scrollPane.scrollTop += delta
        this.setTotalHeight(cache.totalHeight)
        this.repaint()
        return
      }
      this.setTotalHeight(cache.totalHeight)
    }
    this.repaint()
  }
}
