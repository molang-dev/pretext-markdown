import { useRef } from 'react'

export class PretextBinding {
  private _sourceLine = 0

  /** Both components call this on scroll to record the topmost visible source line. */
  reportSourceLine(line: number): void {
    this._sourceLine = line
  }

  /** The component being activated reads this to know where to scroll. */
  getSourceLine(): number {
    return this._sourceLine
  }
}

/**
 * Create a stable PretextBinding shared between PretextEditor and PretextMarkdown.
 * Both components coordinate scroll position via source line number.
 */
export function usePretextBinding(): PretextBinding {
  const ref = useRef<PretextBinding | null>(null)
  if (!ref.current) ref.current = new PretextBinding()
  return ref.current
}
