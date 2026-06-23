<script lang="ts">
  import { onMount, onDestroy } from 'svelte'
  import { PretextCore } from '../core/PretextCore'
  import type { PretextBinding } from '../core/binding'
  import type { MarkdownBlock } from '../core/parser'

  export let value: string = ''
  export let fontSize: number = 14
  export let fontFamily: string = 'Menlo, Monaco, "Courier New", monospace'
  export let className: string = ''
  export let style: string = ''
  export let binding: PretextBinding | null = null
  export let active: boolean = false

  let host: HTMLDivElement
  let core: PretextCore | null = null

  // Imperative handle — exposed as component methods
  export function getVisibleBlocks(): { from: number; to: number } {
    return core?.handle.getVisibleBlocks() ?? { from: 0, to: 0 }
  }
  export function showBlocks(from: number): void {
    core?.handle.showBlocks(from)
  }
  export function updateBlock(idx: number, newBlock: MarkdownBlock): void {
    core?.handle.updateBlock(idx, newBlock)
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
    })
  })

  onDestroy(() => {
    core?.destroy()
    core = null
  })

  // Reactive sync — only update what changed
  $: if (core) {
    core.updateOptions({
      value,
      fontSize,
      fontFamily,
      className,
      style,
      binding: binding ?? undefined,
      active,
    })
  }
</script>

<div bind:this={host} style="height:100%;width:100%"></div>
