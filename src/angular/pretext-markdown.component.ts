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

@Component({
  selector: 'pretext-markdown',
  standalone: true,
  template: '<div #host style="height:100%;width:100%"></div>',
  styles: ':host { display: block; height: 100%; width: 100%; }',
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
    })
  }

  /** Return visible section range. */
  getVisibleBlocks(): { from: number; to: number } {
    return this.core?.handle.getVisibleBlocks() ?? { from: 0, to: 0 }
  }

  /** Scroll to section by index. */
  showBlocks(from: number): void {
    this.core?.handle.showBlocks(from)
  }

  /** Re-layout a single section. */
  updateBlock(idx: number, newBlock: MarkdownBlock): void {
    this.core?.handle.updateBlock(idx, newBlock)
  }
}
