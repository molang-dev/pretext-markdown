import {
  Component,
  ElementRef,
  Input,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  OnChanges,
  SimpleChanges,
} from '@angular/core'
import { PretextCore } from '../core/PretextCore'
import type { PretextBinding } from '../core/binding'
import type { MarkdownBlock } from '../core/parser'
import type { SearchState, SearchActions } from '../core/search'
import { SearchBarComponent } from './search-bar.component'

@Component({
  selector: 'pretext-markdown',
  standalone: true,
  imports: [SearchBarComponent],
  styleUrls: ['../styles/pretext-markdown.css'],
  template: `
    <div class="ptmic-root">
      <div #host class="ptmic-host"></div>
      <pretext-search-bar *ngIf="searchSnapshot" [state]="searchSnapshot.state" [actions]="searchSnapshot.actions" />
    </div>
  `,
  styles: `
    :host { display: block; height: 100%; width: 100%; }
  `,
})
export class PretextMarkdownComponent implements AfterViewInit, OnDestroy, OnChanges {
  @ViewChild('host', { static: true }) hostRef!: ElementRef<HTMLElement>

  @Input() value = ''
  @Input() fontSize = 14
  @Input() fontFamily = 'Menlo, Monaco, "Courier New", monospace'
  @Input() className = ''
  @Input() style = ''
  @Input() binding?: PretextBinding
  @Input() active = false

  private core: PretextCore | null = null
  searchSnapshot: { state: SearchState; actions: SearchActions } | null = null

  private onSearchStateChange = (state: SearchState, actions: SearchActions) => {
    this.searchSnapshot = state.isOpen ? { state, actions } : null
  }

  ngAfterViewInit(): void {
    const host = this.hostRef?.nativeElement
    if (!host) return
    this.core = new PretextCore(host, {
      value: this.value,
      fontSize: this.fontSize,
      fontFamily: this.fontFamily,
      className: this.className,
      style: this.style,
      binding: this.binding,
      active: this.active,
      onSearchStateChange: this.onSearchStateChange,
    })
  }

  ngOnDestroy(): void {
    this.core?.destroy()
    this.core = null
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.core) return
    this.core.updateOptions({
      value: this.value,
      fontSize: this.fontSize,
      fontFamily: this.fontFamily,
      className: this.className,
      style: this.style,
      binding: this.binding,
      active: this.active,
      onSearchStateChange: this.onSearchStateChange,
    })
  }

  getVisibleBlocks(): { from: number; to: number } {
    return this.core?.handle.getVisibleBlocks() ?? { from: 0, to: 0 }
  }

  showBlocks(from: number): void {
    this.core?.handle.showBlocks(from)
  }

  updateBlock(idx: number, newBlock: MarkdownBlock): void {
    this.core?.handle.updateBlock(idx, newBlock)
  }

  openSearch(query?: string): void { this.core?.handle.openSearch(query) }
  closeSearch(): void { this.core?.handle.closeSearch() }
  setSearchQuery(q: string): void { this.core?.handle.setSearchQuery(q) }
  searchNext(): void { this.core?.handle.searchNext() }
  searchPrev(): void { this.core?.handle.searchPrev() }
  setSearchCaseSensitive(v: boolean): void { this.core?.handle.setSearchCaseSensitive(v) }
  setSearchWholeWord(v: boolean): void { this.core?.handle.setSearchWholeWord(v) }
  setSearchUseRegex(v: boolean): void { this.core?.handle.setSearchUseRegex(v) }
  toggleReplace(): void { this.core?.handle.toggleReplace() }
  setReplaceQuery(q: string): void { this.core?.handle.setReplaceQuery(q) }
  setPreserveCase(v: boolean): void { this.core?.handle.setPreserveCase(v) }
  replace(): void { this.core?.handle.replace() }
  replaceAll(): void { this.core?.handle.replaceAll() }
}
