<script lang="ts">
  import { onMount } from 'svelte'
  import type { SearchState, SearchActions } from '../core/search'
  import '../icons/icons.css'
  import '../styles/search-bar.css'

  export let state: SearchState
  export let actions: SearchActions
  export let readOnly: boolean = false

  let findInput: HTMLInputElement
  let replaceInput: HTMLInputElement
  let focused = false

  $: if (!state.isOpen) focused = false

  onMount(() => {
    if (findInput) {
      findInput.focus()
      findInput.select()
      focused = true
    }
  })

  function onFindKeyDown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault(); e.stopPropagation()
      findInput?.select()
      return
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase()
      if (k === 'c') { e.preventDefault(); actions.setCaseSensitive(!state.caseSensitive); return }
      if (k === 'w') { e.preventDefault(); actions.setWholeWord(!state.wholeWord); return }
      if (k === 'r') { e.preventDefault(); actions.setUseRegex(!state.useRegex); return }
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      e.shiftKey ? actions.prev() : actions.next()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      actions.close()
    }
    e.stopPropagation()
  }

  function onReplaceKeyDown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault(); e.stopPropagation()
      findInput?.select()
      return
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase()
      if (k === 'c') { e.preventDefault(); actions.setCaseSensitive(!state.caseSensitive); return }
      if (k === 'w') { e.preventDefault(); actions.setWholeWord(!state.wholeWord); return }
      if (k === 'r') { e.preventDefault(); actions.setUseRegex(!state.useRegex); return }
    }
    if ((e.ctrlKey || e.metaKey) && e.altKey && e.key === 'Enter') {
      e.preventDefault()
      if (!readOnly) actions.replaceAll()
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      if (!readOnly) actions.replace()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      actions.close()
    }
    e.stopPropagation()
  }

  $: hasError = !!state.regexError
  $: noMatches = !!state.query && !hasError && state.matchCount === 0
  $: countText = hasError
    ? ''
    : state.matchCount === 0
      ? (state.query ? 'No results' : '')
      : `${state.currentIndex + 1} of ${state.matchCount > 999 ? '999+' : state.matchCount}`
</script>

{#if state.isOpen}
  <div class="ptmic-sb">
    <!-- Find row -->
    <div class="ptmic-sb-row">
      <button
        class="ptmic-btn ptmic-btn--narrow"
        title={state.showReplace ? 'Collapse Replace' : 'Expand Replace'}
        on:click={actions.toggleReplace}
      >
        <span class="ptmic ptmic-chevron-down" class:ptmic-chevron-down--collapsed={!state.showReplace}></span>
      </button>

      <div class="ptmic-sb-input-wrap">
        <input
          bind:this={findInput}
          value={state.query}
          on:input={(e) => actions.setQuery((e.target as HTMLInputElement).value)}
          on:keydown={onFindKeyDown}
          placeholder="Find"
          title={state.regexError ?? undefined}
          class="ptmic-sb-input ptmic-sb-find-input"
          class:ptmic-sb-input--no-matches={noMatches}
          class:ptmic-sb-input--error={hasError}
        />
        <div class="ptmic-sb-toggles">
          <button class="ptmic-btn" class:ptmic-btn--active={state.caseSensitive} title="Match Case (Alt+C)" on:click={() => actions.setCaseSensitive(!state.caseSensitive)}>
            <span class="ptmic ptmic-case-sensitive"></span>
          </button>
          <button class="ptmic-btn" class:ptmic-btn--active={state.wholeWord} title="Match Whole Word (Alt+W)" on:click={() => actions.setWholeWord(!state.wholeWord)}>
            <span class="ptmic ptmic-whole-word"></span>
          </button>
          <button class="ptmic-btn" class:ptmic-btn--active={state.useRegex} title="Use Regular Expression (Alt+R)" on:click={() => actions.setUseRegex(!state.useRegex)}>
            <span class="ptmic ptmic-regex"></span>
          </button>
        </div>
      </div>

      <span class="ptmic-sb-count" class:ptmic-sb-count--error={hasError || noMatches}>{countText}</span>

      <div class="ptmic-sb-btns">
        <button class="ptmic-btn" disabled={state.matchCount === 0} title="Previous Match (Shift+Enter)" on:click={actions.prev}>
          <span class="ptmic ptmic-arrow-up"></span>
        </button>
        <button class="ptmic-btn" disabled={state.matchCount === 0} title="Next Match (Enter)" on:click={actions.next}>
          <span class="ptmic ptmic-arrow-down"></span>
        </button>
        <button class="ptmic-btn" title="Close (Escape)" on:click={actions.close}>
          <span class="ptmic ptmic-close"></span>
        </button>
      </div>
    </div>

    <!-- Replace row -->
    {#if state.showReplace}
      <div class="ptmic-sb-row">
        <div class="ptmic-sb-spacer"></div>

        <div class="ptmic-sb-input-wrap">
          <input
            bind:this={replaceInput}
            value={state.replaceQuery}
            on:input={(e) => actions.setReplaceQuery((e.target as HTMLInputElement).value)}
            on:keydown={onReplaceKeyDown}
            placeholder="Replace"
            disabled={readOnly}
            class="ptmic-sb-input ptmic-sb-replace-input"
            class:ptmic-sb-input--no-matches={noMatches}
            class:ptmic-sb-input--readonly={readOnly}
          />
          <div class="ptmic-sb-overlay">
            <button
              class="ptmic-btn"
              class:ptmic-btn--active={state.preserveCase}
              disabled={readOnly || state.useRegex}
              title="Preserve Case (AB)"
              on:click={() => actions.setPreserveCase(!state.preserveCase)}
            >
              <span class="ptmic ptmic-preserve-case"></span>
            </button>
          </div>
        </div>

        <div class="ptmic-sb-btns">
          <button class="ptmic-btn" disabled={readOnly || state.matchCount === 0 || !!state.regexError} title="Replace (Enter)" on:click={actions.replace}>
            <span class="ptmic ptmic-replace"></span>
          </button>
          <button class="ptmic-btn" disabled={readOnly || state.matchCount === 0 || !!state.regexError} title="Replace All (Ctrl+Alt+Enter)" on:click={actions.replaceAll}>
            <span class="ptmic ptmic-replace-all"></span>
          </button>
        </div>
      </div>
    {/if}

    <!-- Regex error -->
    {#if state.regexError}
      <div class="ptmic-sb-error">{state.regexError}</div>
    {/if}
  </div>
{/if}
