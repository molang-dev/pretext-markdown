import { defineComponent, h, ref, nextTick, onMounted, type PropType } from 'vue'
import type { SearchState, SearchActions } from '../core/search'
import '../icons/icons.css'
import '../styles/search-bar.css'

export const SearchBar = defineComponent({
  name: 'SearchBar',
  props: {
    state: { type: Object as PropType<SearchState>, required: true },
    actions: { type: Object as PropType<SearchActions>, required: true },
    readOnly: { type: Boolean, default: false },
  },
  setup(props) {
    const findRef = ref<HTMLInputElement>()
    const replaceRef = ref<HTMLInputElement>()

    onMounted(() => {
      if (props.state.isOpen) {
        nextTick(() => {
          findRef.value?.focus()
          findRef.value?.select()
        })
      }
    })

    function onFindKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault(); e.stopPropagation()
        findRef.value?.select()
        return
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const k = e.key.toLowerCase()
        if (k === 'c') { e.preventDefault(); props.actions.setCaseSensitive(!props.state.caseSensitive); return }
        if (k === 'w') { e.preventDefault(); props.actions.setWholeWord(!props.state.wholeWord); return }
        if (k === 'r') { e.preventDefault(); props.actions.setUseRegex(!props.state.useRegex); return }
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        e.shiftKey ? props.actions.prev() : props.actions.next()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        props.actions.close()
      }
      e.stopPropagation()
    }

    function onReplaceKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault(); e.stopPropagation()
        findRef.value?.select()
        return
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const k = e.key.toLowerCase()
        if (k === 'c') { e.preventDefault(); props.actions.setCaseSensitive(!props.state.caseSensitive); return }
        if (k === 'w') { e.preventDefault(); props.actions.setWholeWord(!props.state.wholeWord); return }
        if (k === 'r') { e.preventDefault(); props.actions.setUseRegex(!props.state.useRegex); return }
      }
      if ((e.ctrlKey || e.metaKey) && e.altKey && e.key === 'Enter') {
        e.preventDefault()
        if (!props.readOnly) props.actions.replaceAll()
      } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        if (!props.readOnly) props.actions.replace()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        props.actions.close()
      }
      e.stopPropagation()
    }

    return () => {
      const s = props.state
      const a = props.actions
      if (!s.isOpen) return null

      const hasError = !!s.regexError
      const noMatches = !!s.query && !hasError && s.matchCount === 0
      const countText = hasError
        ? ''
        : s.matchCount === 0
          ? (s.query ? 'No results' : '')
          : `${s.currentIndex + 1} of ${s.matchCount > 999 ? '999+' : s.matchCount}`

      const icon = (name: string) => h('span', { class: `ptmic ptmic-${name}` })

      const btn = (opts: { title: string; active?: boolean; disabled?: boolean; narrow?: boolean; onClick: () => void }, children: any[]) =>
        h('button', {
          title: opts.title,
          disabled: opts.disabled,
          onClick: opts.onClick,
          class: `ptmic-btn${opts.narrow ? ' ptmic-btn--narrow' : ''}${opts.active ? ' ptmic-btn--active' : ''}`,
        }, children)

      return h('div', { class: 'ptmic-sb' }, [
        // ── Find row ──
        h('div', { class: 'ptmic-sb-row' }, [
          btn({ title: s.showReplace ? 'Collapse Replace' : 'Expand Replace', onClick: a.toggleReplace, narrow: true }, [
            h('span', { class: `ptmic ptmic-chevron-down${s.showReplace ? '' : ' ptmic-chevron-down--collapsed'}` }),
          ]),
          h('div', { class: 'ptmic-sb-input-wrap' }, [
            h('input', {
              ref: findRef,
              value: s.query,
              onInput: (e: any) => a.setQuery(e.target.value),
              onKeydown: onFindKeyDown,
              placeholder: 'Find',
              title: s.regexError ?? undefined,
              class: `ptmic-sb-input ptmic-sb-find-input${noMatches ? ' ptmic-sb-input--no-matches' : ''}${hasError ? ' ptmic-sb-input--error' : ''}`,
            }),
            h('div', { class: 'ptmic-sb-toggles' }, [
              btn({ title: 'Match Case (Alt+C)', active: s.caseSensitive, onClick: () => a.setCaseSensitive(!s.caseSensitive) }, [icon('case-sensitive')]),
              btn({ title: 'Match Whole Word (Alt+W)', active: s.wholeWord, onClick: () => a.setWholeWord(!s.wholeWord) }, [icon('whole-word')]),
              btn({ title: 'Use Regular Expression (Alt+R)', active: s.useRegex, onClick: () => a.setUseRegex(!s.useRegex) }, [icon('regex')]),
            ]),
          ]),
          h('span', { class: `ptmic-sb-count${hasError || noMatches ? ' ptmic-sb-count--error' : ''}` }, countText),
          h('div', { class: 'ptmic-sb-btns' }, [
            btn({ title: 'Previous Match (Shift+Enter)', disabled: s.matchCount === 0, onClick: a.prev }, [icon('arrow-up')]),
            btn({ title: 'Next Match (Enter)', disabled: s.matchCount === 0, onClick: a.next }, [icon('arrow-down')]),
            btn({ title: 'Close (Escape)', onClick: a.close }, [icon('close')]),
          ]),
        ]),
        // ── Replace row ──
        s.showReplace && h('div', { class: 'ptmic-sb-row' }, [
          h('div', { class: 'ptmic-sb-spacer' }),
          h('div', { class: 'ptmic-sb-input-wrap' }, [
            h('input', {
              ref: replaceRef,
              value: s.replaceQuery,
              onInput: (e: any) => a.setReplaceQuery(e.target.value),
              onKeydown: onReplaceKeyDown,
              placeholder: 'Replace',
              disabled: props.readOnly,
              class: `ptmic-sb-input ptmic-sb-replace-input${noMatches ? ' ptmic-sb-input--no-matches' : ''}${props.readOnly ? ' ptmic-sb-input--readonly' : ''}`,
            }),
            h('div', { class: 'ptmic-sb-overlay' }, [
              btn({
                title: 'Preserve Case (AB)',
                active: s.preserveCase,
                disabled: props.readOnly || s.useRegex,
                onClick: () => a.setPreserveCase(!s.preserveCase),
              }, [icon('preserve-case')]),
            ]),
          ]),
          h('div', { class: 'ptmic-sb-btns' }, [
            btn({ title: 'Replace (Enter)', disabled: props.readOnly || s.matchCount === 0 || !!s.regexError, onClick: a.replace }, [icon('replace')]),
            btn({ title: 'Replace All (Ctrl+Alt+Enter)', disabled: props.readOnly || s.matchCount === 0 || !!s.regexError, onClick: a.replaceAll }, [icon('replace-all')]),
          ]),
        ]),
        // ── Regex error ──
        s.regexError && h('div', { class: 'ptmic-sb-error' }, s.regexError),
      ])
    }
  },
})
