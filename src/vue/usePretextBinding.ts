import { PretextBinding } from '../core/binding'

/**
 * Create a PretextBinding instance for coordinating scroll position
 * between a PretextEditor and PretextMarkdown in Vue.
 */
export function usePretextBinding(): PretextBinding {
  return new PretextBinding()
}
