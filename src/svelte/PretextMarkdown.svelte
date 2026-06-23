<script lang="ts">
  import { onMount, onDestroy } from 'svelte'
  import { PretextCore } from '../core/PretextCore'
  import type { PretextBinding } from '../core/binding'
  import type { MarkdownBlock } from '../core/parser'
  import type { SearchState, SearchActions } from '../core/search'
  import SearchBar from './SearchBar.svelte'
  import '../styles/pretext-markdown.css'

  export let value: string = ''
  export let fontSize: number = 14
  export let fontFamily: string = 'Menlo, Monaco, "Courier New", monospace'
  export let className: string = ''
  export let style: string = ''
  export let binding: PretextBinding | null = null
  export let active: boolean = false

  let host: HTMLDivElement
  let core: PretextCore | null = null
  let searchSnapshot: { state: SearchState; actions: SearchActions } | null = null

  export function getVisibleBlocks(): { from: number; to: number } {
    return core?.handle.getVisibleBlocks() ?? { from: 0, to: 0 }
  }
  export function showBlocks(from: number): void {
    core?.handle.showBlocks(from)
  }
  export function updateBlock(idx: number, newBlock: MarkdownBlock): void {
    core?.handle.updateBlock(idx, newBlock)
  }
  export function openSearch(query?: string): void {
    core?.handle.openSearch(query)
  }
  export function closeSearch(): void {
    core?.handle.closeSearch()
  }
  export function setSearchQuery(q: string): void {
    core?.handle.setSearchQuery(q)
  }
  export function searchNext(): void {
    core?.handle.searchNext()
  }
  export function searchPrev(): void {
    core?.handle.searchPrev()
  }
  export function setSearchCaseSensitive(v: boolean): void {
    core?.handle.setSearchCaseSensitive(v)
  }
  export function setSearchWholeWord(v: boolean): void {
    core?.handle.setSearchWholeWord(v)
  }
  export function setSearchUseRegex(v: boolean): void {
    core?.handle.setSearchUseRegex(v)
  }
  export function toggleReplace(): void {
    core?.handle.toggleReplace()
  }
  export function setReplaceQuery(q: string): void {
    core?.handle.setReplaceQuery(q)
  }
  export function setPreserveCase(v: boolean): void {
    core?.handle.setPreserveCase(v)
  }
  export function replace(): void {
    core?.handle.replace()
  }
  export function replaceAll(): void {
    core?.handle.replaceAll()
  }

  function onSearchStateChange(state: SearchState, actions: SearchActions) {
    searchSnapshot = state.isOpen ? { state, actions } : null
  }

  onMount(() => {
    core = new PretextCore(host, {
      value,
      fontSize,
      fontFamily,
      className,
      style,
      binding: binding ?? undefined,
      active,
      onSearchStateChange,
    })
  })

  onDestroy(() => {
    core?.destroy()
    core = null
  })

  $: if (core) {
    core.updateOptions({
      value,
      fontSize,
      fontFamily,
      className,
      style,
      binding: binding ?? undefined,
      active,
      onSearchStateChange,
    })
  }
</script>

<div class="ptmic-root">
  <div bind:this={host} class="ptmic-host"></div>
  {#if searchSnapshot}
    <SearchBar state={searchSnapshot.state} actions={searchSnapshot.actions} />
  {/if}
</div>
