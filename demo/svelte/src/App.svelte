<script lang="ts">
  import PretextMarkdown from 'pretext-markdown/svelte'

  const SAMPLE = `# pretext-markdown

## Svelte Demo

A **high-performance** Canvas-based Markdown preview.

### Features

- Virtual rendering — only visible sections are drawn
- Progressive layout via \`requestIdleCallback\`
- Code highlighting with Shiki

\`\`\`typescript
function greet(name: string): string {
  return \`Hello, \${name}!\`
}
\`\`\`

> Blockquote: Independently laid out sections.

| Feature | Status |
|---|---|
| React | ✅ |
| Vue | ✅ |
| Angular | ✅ |
| Svelte | ✅ |
| Vanilla | ✅ |
`

  let content = $state(SAMPLE)
  let mode = $state<'edit' | 'preview'>('preview')

  function toggleMode() {
    mode = mode === 'edit' ? 'preview' : 'edit'
  }
</script>

<div style="display:flex;flex-direction:column;height:100vh">
  <div style="padding:12px 20px;background:#252526;border-bottom:1px solid #454545;display:flex;gap:12px;align-items:center">
    <h1 style="font-size:16px;margin:0;flex:1">pretext-markdown — Svelte Demo</h1>
    <button
      onclick={toggleMode}
      style="padding:4px 16px;border-radius:4px;border:1px solid #454545;background:#3a3a3a;color:#d4d4d4;cursor:pointer"
    >
      {mode === 'edit' ? 'Preview' : 'Edit'}
    </button>
  </div>

  {#if mode === 'edit'}
    <textarea
      bind:value={content}
      style="flex:1;padding:20px;background:#1e1e1e;color:#d4d4d4;border:none;font-family:Menlo,Monaco,monospace;font-size:14px;resize:none;outline:none"
    ></textarea>
  {:else}
    <div style="flex:1;overflow:hidden">
      <PretextMarkdown value={content} fontSize={15} fontFamily="system-ui, sans-serif" />
    </div>
  {/if}
</div>
