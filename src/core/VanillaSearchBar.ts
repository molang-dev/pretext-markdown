import type { SearchState, SearchActions } from './search'

export class VanillaSearchBar {
  private el: HTMLDivElement | null = null
  private findInput: HTMLInputElement | null = null
  private replaceInput: HTMLInputElement | null = null
  private focused = false
  private state: SearchState | null = null
  private actions: SearchActions | null = null

  /** Mount this search bar inside `parent`. Call `update(state, actions)` to activate. */
  constructor(private parent: HTMLElement) {}

  update(state: SearchState, actions: SearchActions) {
    this.state = state
    this.actions = actions

    if (!state.isOpen) {
      this.focused = false
      this.remove()
      return
    }

    if (!this.el) this.render()

    const s = state
    const a = actions
    if (!this.el) return

    // Update find input
    const fi = this.findInput!
    if (fi !== document.activeElement || fi.value !== s.query) {
      fi.value = s.query
    }
    if (!this.focused) {
      this.focused = true
      requestAnimationFrame(() => { fi.focus(); fi.select() })
    }

    // Class toggles on find input
    fi.className = this.inputClass('ptmic-sb-input ptmic-sb-find-input', s)

    // Replace input
    if (this.replaceInput) {
      this.replaceInput.value = s.replaceQuery
      this.replaceInput.disabled = false
    }

    // Toggle replace row visibility
    const repRow = this.el.querySelector('[data-sb-replace]') as HTMLElement | null
    if (repRow) repRow.style.display = s.showReplace ? '' : 'none'

    // Toggle chevron
    const chevron = this.el.querySelector('[data-sb-chevron]') as HTMLElement | null
    if (chevron) chevron.classList.toggle('ptmic-chevron-down--collapsed', !s.showReplace)

    // Active toggles
    this.toggleBtn('[data-sb-cs]', s.caseSensitive)
    this.toggleBtn('[data-sb-ww]', s.wholeWord)
    this.toggleBtn('[data-sb-rx]', s.useRegex)
    this.toggleBtn('[data-sb-pc]', s.preserveCase)

    // Disable nav buttons
    this.setDisabled('[data-sb-prev]', s.matchCount === 0)
    this.setDisabled('[data-sb-next]', s.matchCount === 0)
    this.setDisabled('[data-sb-replace-btn]', s.matchCount === 0 || !!s.regexError)
    this.setDisabled('[data-sb-replace-all-btn]', s.matchCount === 0 || !!s.regexError)

    // Count text
    const countEl = this.el.querySelector('[data-sb-count]') as HTMLElement | null
    if (countEl) {
      countEl.textContent = s.regexError
        ? ''
        : s.matchCount === 0
          ? (s.query ? 'No results' : '')
          : `${s.currentIndex + 1} of ${s.matchCount > 999 ? '999+' : s.matchCount}`
      countEl.classList.toggle('ptmic-sb-count--error', !!(s.regexError || (s.query && s.matchCount === 0)))
    }

    // Error
    const errEl = this.el.querySelector('[data-sb-error]') as HTMLElement | null
    if (errEl) {
      errEl.textContent = s.regexError ?? ''
      errEl.style.display = s.regexError ? '' : 'none'
    }
  }

  remove() {
    this.el?.remove()
    this.el = null
    this.findInput = null
    this.replaceInput = null
    this.focused = false
  }

  private render() {
    const el = document.createElement('div')
    el.className = 'ptmic-sb'

    el.innerHTML = `
      <div class="ptmic-sb-row">
        <button class="ptmic-btn ptmic-btn--narrow" title="Toggle Replace" data-sb-toggle-replace>
          <span class="ptmic ptmic-chevron-down" data-sb-chevron></span>
        </button>
        <div class="ptmic-sb-input-wrap">
          <input class="ptmic-sb-input ptmic-sb-find-input" placeholder="Find" data-sb-find />
          <div class="ptmic-sb-toggles">
            <button class="ptmic-btn" title="Match Case (Alt+C)" data-sb-cs><span class="ptmic ptmic-case-sensitive"></span></button>
            <button class="ptmic-btn" title="Match Whole Word (Alt+W)" data-sb-ww><span class="ptmic ptmic-whole-word"></span></button>
            <button class="ptmic-btn" title="Use Regular Expression (Alt+R)" data-sb-rx><span class="ptmic ptmic-regex"></span></button>
          </div>
        </div>
        <span class="ptmic-sb-count" data-sb-count></span>
        <div class="ptmic-sb-btns">
          <button class="ptmic-btn" title="Previous Match (Shift+Enter)" data-sb-prev><span class="ptmic ptmic-arrow-up"></span></button>
          <button class="ptmic-btn" title="Next Match (Enter)" data-sb-next><span class="ptmic ptmic-arrow-down"></span></button>
          <button class="ptmic-btn" title="Close (Escape)" data-sb-close><span class="ptmic ptmic-close"></span></button>
        </div>
      </div>
      <div class="ptmic-sb-row" data-sb-replace style="display:none">
        <div class="ptmic-sb-spacer"></div>
        <div class="ptmic-sb-input-wrap">
          <input class="ptmic-sb-input ptmic-sb-replace-input" placeholder="Replace" data-sb-replace-input />
          <div class="ptmic-sb-overlay">
            <button class="ptmic-btn" title="Preserve Case (AB)" data-sb-pc><span class="ptmic ptmic-preserve-case"></span></button>
          </div>
        </div>
        <div class="ptmic-sb-btns">
          <button class="ptmic-btn" title="Replace (Enter)" data-sb-replace-btn><span class="ptmic ptmic-replace"></span></button>
          <button class="ptmic-btn" title="Replace All (Ctrl+Alt+Enter)" data-sb-replace-all-btn><span class="ptmic ptmic-replace-all"></span></button>
        </div>
      </div>
      <div class="ptmic-sb-error" data-sb-error style="display:none"></div>
    `

    this.el = el
    this.findInput = el.querySelector('[data-sb-find]') as HTMLInputElement
    this.replaceInput = el.querySelector('[data-sb-replace-input]') as HTMLInputElement

    // Bind events
    const a = this.actions!
    const s = () => this.state!

    // Find input
    this.findInput.addEventListener('keydown', (e) => this.onFindKeyDown(e))
    this.findInput.addEventListener('input', (e) => {
      a.setQuery((e.target as HTMLInputElement).value)
    })

    // Replace input
    this.replaceInput?.addEventListener('keydown', (e) => this.onReplaceKeyDown(e))
    this.replaceInput?.addEventListener('input', (e) => {
      a.setReplaceQuery((e.target as HTMLInputElement).value)
    })

    // Buttons
    el.querySelector('[data-sb-toggle-replace]')?.addEventListener('click', () => a.toggleReplace())
    el.querySelector('[data-sb-close]')?.addEventListener('click', () => a.close())
    el.querySelector('[data-sb-prev]')?.addEventListener('click', () => a.prev())
    el.querySelector('[data-sb-next]')?.addEventListener('click', () => a.next())
    el.querySelector('[data-sb-cs]')?.addEventListener('click', () => a.setCaseSensitive(!s().caseSensitive))
    el.querySelector('[data-sb-ww]')?.addEventListener('click', () => a.setWholeWord(!s().wholeWord))
    el.querySelector('[data-sb-rx]')?.addEventListener('click', () => a.setUseRegex(!s().useRegex))
    el.querySelector('[data-sb-pc]')?.addEventListener('click', () => a.setPreserveCase(!s().preserveCase))
    el.querySelector('[data-sb-replace-btn]')?.addEventListener('click', () => a.replace())
    el.querySelector('[data-sb-replace-all-btn]')?.addEventListener('click', () => a.replaceAll())

    this.parent.appendChild(el)
  }

  private onFindKeyDown(e: KeyboardEvent) {
    const a = this.actions!
    const s = this.state!
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault(); e.stopPropagation()
      this.findInput?.select()
      return
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase()
      if (k === 'c') { e.preventDefault(); a.setCaseSensitive(!s.caseSensitive); return }
      if (k === 'w') { e.preventDefault(); a.setWholeWord(!s.wholeWord); return }
      if (k === 'r') { e.preventDefault(); a.setUseRegex(!s.useRegex); return }
    }
    if (e.key === 'Enter') { e.preventDefault(); e.shiftKey ? a.prev() : a.next() }
    else if (e.key === 'Escape') { e.preventDefault(); a.close() }
    e.stopPropagation()
  }

  private onReplaceKeyDown(e: KeyboardEvent) {
    const a = this.actions!
    const s = this.state!
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault(); e.stopPropagation()
      this.findInput?.select()
      return
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase()
      if (k === 'c') { e.preventDefault(); a.setCaseSensitive(!s.caseSensitive); return }
      if (k === 'w') { e.preventDefault(); a.setWholeWord(!s.wholeWord); return }
      if (k === 'r') { e.preventDefault(); a.setUseRegex(!s.useRegex); return }
    }
    if ((e.ctrlKey || e.metaKey) && e.altKey && e.key === 'Enter') {
      e.preventDefault(); a.replaceAll()
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault(); a.replace()
    } else if (e.key === 'Escape') {
      e.preventDefault(); a.close()
    }
    e.stopPropagation()
  }

  private inputClass(base: string, s: SearchState): string {
    const hasError = !!s.regexError
    const noMatches = !!s.query && !hasError && s.matchCount === 0
    const parts = [base]
    if (noMatches) parts.push('ptmic-sb-input--no-matches')
    if (hasError) parts.push('ptmic-sb-input--error')
    return parts.join(' ')
  }

  private toggleBtn(sel: string, active: boolean) {
    const btn = this.el?.querySelector(sel) as HTMLElement | null
    if (btn) btn.classList.toggle('ptmic-btn--active', active)
  }

  private setDisabled(sel: string, disabled: boolean) {
    const btn = this.el?.querySelector(sel) as HTMLButtonElement | null
    if (btn) btn.disabled = disabled
  }
}
