import { useRef } from 'react'
import { PretextBinding } from '../core/binding'

/**
 * Create a stable PretextBinding shared between PretextEditor and PretextMarkdown.
 * Both components coordinate scroll position via source line number.
 */
export function usePretextBinding(): PretextBinding {
  const ref = useRef<PretextBinding | null>(null)
  if (!ref.current) ref.current = new PretextBinding()
  return ref.current
}
