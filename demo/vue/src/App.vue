<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { BlockMaker, blockMakerGFM } from 'blockmark'
import { PretextMarkdown } from 'pretext-markdown/vue'

const SAMPLE = `# pretext-markdown

## Vue Demo

A **high-performance** Canvas-based Markdown preview with *real-time* editing.

### Features

- Virtual rendering — only visible sections are drawn
- Progressive layout via \`requestIdleCallback\`
- Incremental parsing with **blockmark**
- Search & replace

\`\`\`typescript
function greet(name: string): string {
  return \`Hello, \${name}!\`
}
\`\`\`

> Blockquotes are rendered with a colored left bar.

| Framework | Status |
|-----------|--------|
| React     | ✅     |
| Vue       | ✅     |
| Angular   | ✅     |
| Svelte    | ✅     |
| Vanilla   | ✅     |

---

Try editing this text on the left — the preview updates in real-time via blockmark's \`changed\` event.
`

const editorContent = ref(SAMPLE)
const previewContent = ref(SAMPLE)

let bm: BlockMaker | null = null
let prevText = SAMPLE

function toRowCol(text: string, offset: number): [number, number] {
  const before = text.slice(0, offset).split('\n')
  return [before.length - 1, before[before.length - 1].length]
}

function applyUpdate(prev: string, next: string) {
  if (!bm || prev === next) return

  // Shortest edit: find unchanged prefix and suffix
  let s = 0
  const minLen = Math.min(prev.length, next.length)
  while (s < minLen && prev[s] === next[s]) s++

  let ep = prev.length
  let en = next.length
  while (ep > s && en > s && prev[ep - 1] === next[en - 1]) { ep--; en-- }

  const [r1, c1] = toRowCol(prev, s)
  const [r2, c2] = toRowCol(prev, ep)
  bm.update(r1, c1, r2, c2, next.slice(s, en))
}

onMounted(() => {
  bm = new BlockMaker({ indentedCode: false })
    .use(blockMakerGFM)
    .changed((_blocks, isEnd) => {
      console.log('changed', 'isEnd=', isEnd, 'blockCount=', bm?.allBlocks().length)
      if (isEnd) previewContent.value = editorContent.value
    })
  bm.parse(SAMPLE)
})

onUnmounted(() => { bm = null })

function handleInput(e: Event) {
  console.log('handleInput: ', e?.target.value)
  const next = (e.target as HTMLTextAreaElement).value
  editorContent.value = next
  applyUpdate(prevText, next)
  prevText = next
}
</script>

<template>
  <div class="app">
    <header class="header">
      <span class="header-title">pretext-markdown</span>
      <span class="header-sep">—</span>
      <span class="header-sub">Vue · live edit demo</span>
    </header>
    <div class="split">
      <div class="pane">
        <div class="pane-label">EDITOR</div>
        <textarea
          class="editor"
          :value="editorContent"
          @input="handleInput"
          spellcheck="false"
          autocorrect="off"
          autocapitalize="off"
        />
      </div>
      <div class="divider" />
      <div class="pane">
        <div class="pane-label">PREVIEW</div>
        <div class="preview-wrap">
          <PretextMarkdown
            :value="previewContent"
            :font-size="15"
            font-family="system-ui, -apple-system, sans-serif"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style>
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

html, body { height: 100%; background: #1e1e1e; color: #d4d4d4; }

.app {
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
}

.header {
  flex: 0 0 auto;
  height: 40px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 20px;
  background: #252526;
  border-bottom: 1px solid #3c3c3c;
  font-size: 13px;
}

.header-title { font-weight: 600; color: #e8e8e8; }
.header-sep   { color: #555; }
.header-sub   { color: #9d9d9d; }

.split {
  flex: 1;
  display: flex;
  overflow: hidden;
}

.pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 0;
}

.pane-label {
  flex: 0 0 auto;
  height: 28px;
  display: flex;
  align-items: center;
  padding: 0 16px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: #6e7681;
  background: #252526;
  border-bottom: 1px solid #3c3c3c;
}

.editor {
  flex: 1;
  padding: 20px;
  background: #1e1e1e;
  color: #d4d4d4;
  border: none;
  outline: none;
  resize: none;
  font-family: Menlo, Monaco, "Courier New", monospace;
  font-size: 13px;
  line-height: 1.6;
  tab-size: 2;
}

.divider {
  flex: 0 0 1px;
  background: #3c3c3c;
}

.preview-wrap {
  flex: 1;
  overflow: hidden;
  position: relative;
}
</style>
