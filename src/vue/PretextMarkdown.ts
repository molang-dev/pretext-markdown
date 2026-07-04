import { defineComponent, h, ref, reactive, onMounted, onUnmounted, watch, type PropType } from 'vue'
import { PretextCore } from '../core/PretextCore'
import type { PretextCoreHandle, SearchState, SearchActions, HighlightToken } from '../core/types'
import type { PretextBinding } from '../core/binding'
import { SearchBar } from './SearchBar'
import '../styles/pretext-markdown.css'

export type { PretextCoreHandle as PretextMarkdownHandle }
export type { SearchState, SearchActions }

export const PretextMarkdown = defineComponent({
  name: 'PretextMarkdown',
  props: {
    value: { type: String, required: true },
    fontSize: { type: Number, default: 14 },
    fontFamily: { type: String, default: 'Menlo, Monaco, "Courier New", monospace' },
    className: { type: String, default: '' },
    style: { type: String, default: '' },
    binding: { type: Object as PropType<PretextBinding | null>, default: null },
    active: { type: Boolean, default: false },
    highlight: { type: Function as PropType<(code: string, lang: string) => HighlightToken[][] | null>, default: undefined },
  },
  emits: {},
  setup(props, { expose }) {
    const hostRef = ref<HTMLElement>()
    let core: PretextCore | null = null

    const searchSnapshot = ref<{ state: SearchState; actions: SearchActions } | null>(null)

    function onSearchStateChange(state: SearchState, actions: SearchActions) {
      searchSnapshot.value = state.isOpen ? { state, actions } : null
    }

    onMounted(() => {
      if (!hostRef.value) return
      core = new PretextCore(hostRef.value, {
        value: props.value,
        fontSize: props.fontSize,
        fontFamily: props.fontFamily,
        className: props.className,
        style: props.style,
        binding: props.binding ?? undefined,
        active: props.active,
        highlight: props.highlight,
        onSearchStateChange,
      })
    })

    onUnmounted(() => {
      core?.destroy()
      core = null
    })

    watch(
      () => [props.value, props.fontSize, props.fontFamily, props.className, props.style, props.binding, props.active, props.highlight] as const,
      ([value, fontSize, fontFamily, className, style, binding, active, highlight]) => {
        core?.updateOptions({
          value,
          fontSize,
          fontFamily,
          className,
          style,
          binding: binding ?? undefined,
          active,
          highlight,
          onSearchStateChange,
        })
      },
    )

    expose({
      getVisibleBlocks: () => core?.handle.getVisibleBlocks() ?? { from: 0, to: 0 },
      showBlocks: (from: number) => core?.handle.showBlocks(from),
      updateBlock: (idx: number, block: Parameters<PretextCoreHandle['updateBlock']>[1]) => core?.handle.updateBlock(idx, block),
      openSearch: (query?: string) => core?.handle.openSearch(query),
      closeSearch: () => core?.handle.closeSearch(),
      setSearchQuery: (q: string) => core?.handle.setSearchQuery(q),
      searchNext: () => core?.handle.searchNext(),
      searchPrev: () => core?.handle.searchPrev(),
      setSearchCaseSensitive: (v: boolean) => core?.handle.setSearchCaseSensitive(v),
      setSearchWholeWord: (v: boolean) => core?.handle.setSearchWholeWord(v),
      setSearchUseRegex: (v: boolean) => core?.handle.setSearchUseRegex(v),
      toggleReplace: () => core?.handle.toggleReplace(),
      setReplaceQuery: (q: string) => core?.handle.setReplaceQuery(q),
      setPreserveCase: (v: boolean) => core?.handle.setPreserveCase(v),
      replace: () => core?.handle.replace(),
      replaceAll: () => core?.handle.replaceAll(),
    } as PretextCoreHandle)

    return () => {
      const sb = searchSnapshot.value
      return h('div', { class: 'ptmic-root' }, [
        h('div', { ref: hostRef, class: 'ptmic-host' }),
        sb && h(SearchBar, { state: sb.state, actions: sb.actions, readOnly: false }),
      ])
    }
  },
})
