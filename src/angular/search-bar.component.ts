import { Component, Input, ViewChild, ElementRef, AfterViewChecked } from '@angular/core'
import type { SearchState, SearchActions } from '../core/search'

@Component({
  selector: 'pretext-search-bar',
  standalone: true,
  styleUrls: ['../icons/icons.css', '../styles/search-bar.css'],
  template: `
    <div class="ptmic-sb" *ngIf="state.isOpen">
      <!-- Find row -->
      <div class="ptmic-sb-row">
        <button
          class="ptmic-btn ptmic-btn--narrow"
          [title]="state.showReplace ? 'Collapse Replace' : 'Expand Replace'"
          (click)="actions.toggleReplace()"
        >
          <span class="ptmic ptmic-chevron-down" [class.ptmic-chevron-down--collapsed]="!state.showReplace"></span>
        </button>

        <div class="ptmic-sb-input-wrap">
          <input
            #findInput
            [value]="state.query"
            (input)="actions.setQuery($any($event.target).value)"
            (keydown)="onFindKeyDown($event)"
            placeholder="Find"
            [title]="state.regexError ?? undefined"
            class="ptmic-sb-input ptmic-sb-find-input"
            [class.ptmic-sb-input--no-matches]="noMatches"
            [class.ptmic-sb-input--error]="hasError"
          />
          <div class="ptmic-sb-toggles">
            <button class="ptmic-btn" [class.ptmic-btn--active]="state.caseSensitive" title="Match Case (Alt+C)" (click)="actions.setCaseSensitive(!state.caseSensitive)">
              <span class="ptmic ptmic-case-sensitive"></span>
            </button>
            <button class="ptmic-btn" [class.ptmic-btn--active]="state.wholeWord" title="Match Whole Word (Alt+W)" (click)="actions.setWholeWord(!state.wholeWord)">
              <span class="ptmic ptmic-whole-word"></span>
            </button>
            <button class="ptmic-btn" [class.ptmic-btn--active]="state.useRegex" title="Use Regular Expression (Alt+R)" (click)="actions.setUseRegex(!state.useRegex)">
              <span class="ptmic ptmic-regex"></span>
            </button>
          </div>
        </div>

        <span class="ptmic-sb-count" [class.ptmic-sb-count--error]="hasError || noMatches">{{ countText }}</span>

        <div class="ptmic-sb-btns">
          <button class="ptmic-btn" [disabled]="state.matchCount === 0" title="Previous Match (Shift+Enter)" (click)="actions.prev()">
            <span class="ptmic ptmic-arrow-up"></span>
          </button>
          <button class="ptmic-btn" [disabled]="state.matchCount === 0" title="Next Match (Enter)" (click)="actions.next()">
            <span class="ptmic ptmic-arrow-down"></span>
          </button>
          <button class="ptmic-btn" title="Close (Escape)" (click)="actions.close()">
            <span class="ptmic ptmic-close"></span>
          </button>
        </div>
      </div>

      <!-- Replace row -->
      <div class="ptmic-sb-row" *ngIf="state.showReplace">
        <div class="ptmic-sb-spacer"></div>

        <div class="ptmic-sb-input-wrap">
          <input
            #replaceInput
            [value]="state.replaceQuery"
            (input)="actions.setReplaceQuery($any($event.target).value)"
            (keydown)="onReplaceKeyDown($event)"
            placeholder="Replace"
            [disabled]="readOnly"
            class="ptmic-sb-input ptmic-sb-replace-input"
            [class.ptmic-sb-input--no-matches]="noMatches"
            [class.ptmic-sb-input--readonly]="readOnly"
          />
          <div class="ptmic-sb-overlay">
            <button
              class="ptmic-btn"
              [class.ptmic-btn--active]="state.preserveCase"
              [disabled]="readOnly || state.useRegex"
              title="Preserve Case (AB)"
              (click)="actions.setPreserveCase(!state.preserveCase)"
            >
              <span class="ptmic ptmic-preserve-case"></span>
            </button>
          </div>
        </div>

        <div class="ptmic-sb-btns">
          <button class="ptmic-btn" [disabled]="readOnly || state.matchCount === 0 || !!state.regexError" title="Replace (Enter)" (click)="actions.replace()">
            <span class="ptmic ptmic-replace"></span>
          </button>
          <button class="ptmic-btn" [disabled]="readOnly || state.matchCount === 0 || !!state.regexError" title="Replace All (Ctrl+Alt+Enter)" (click)="actions.replaceAll()">
            <span class="ptmic ptmic-replace-all"></span>
          </button>
        </div>
      </div>

      <!-- Regex error -->
      <div class="ptmic-sb-error" *ngIf="state.regexError">{{ state.regexError }}</div>
    </div>
  `,
})
export class SearchBarComponent implements AfterViewChecked {
  @Input() state!: SearchState
  @Input() actions!: SearchActions
  @Input() readOnly = false

  @ViewChild('findInput') findInputEl!: ElementRef<HTMLInputElement>
  private focused = false

  ngAfterViewChecked() {
    if (this.state.isOpen && !this.focused && this.findInputEl) {
      this.focused = true
      setTimeout(() => {
        this.findInputEl.nativeElement.focus()
        this.findInputEl.nativeElement.select()
      })
    }
    if (!this.state.isOpen) {
      this.focused = false
    }
  }

  get hasError(): boolean { return !!this.state.regexError }
  get noMatches(): boolean { return !!this.state.query && !this.hasError && this.state.matchCount === 0 }

  get countText(): string {
    if (this.hasError) return ''
    if (this.state.matchCount === 0) return this.state.query ? 'No results' : ''
    return `${this.state.currentIndex + 1} of ${this.state.matchCount > 999 ? '999+' : this.state.matchCount}`
  }

  onFindKeyDown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault(); e.stopPropagation()
      this.findInputEl?.nativeElement?.select()
      return
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase()
      if (k === 'c') { e.preventDefault(); this.actions.setCaseSensitive(!this.state.caseSensitive); return }
      if (k === 'w') { e.preventDefault(); this.actions.setWholeWord(!this.state.wholeWord); return }
      if (k === 'r') { e.preventDefault(); this.actions.setUseRegex(!this.state.useRegex); return }
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      e.shiftKey ? this.actions.prev() : this.actions.next()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      this.actions.close()
    }
    e.stopPropagation()
  }

  onReplaceKeyDown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault(); e.stopPropagation()
      this.findInputEl?.nativeElement?.select()
      return
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase()
      if (k === 'c') { e.preventDefault(); this.actions.setCaseSensitive(!this.state.caseSensitive); return }
      if (k === 'w') { e.preventDefault(); this.actions.setWholeWord(!this.state.wholeWord); return }
      if (k === 'r') { e.preventDefault(); this.actions.setUseRegex(!this.state.useRegex); return }
    }
    if ((e.ctrlKey || e.metaKey) && e.altKey && e.key === 'Enter') {
      e.preventDefault()
      if (!this.readOnly) this.actions.replaceAll()
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      if (!this.readOnly) this.actions.replace()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      this.actions.close()
    }
    e.stopPropagation()
  }
}
