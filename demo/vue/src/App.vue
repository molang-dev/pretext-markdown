<script setup lang="ts">
import { ref } from 'vue'
import { PretextMarkdown } from 'pretext-markdown/vue'

const SAMPLE = `# pretext-markdown

## Vue Demo

A **high-performance** Canvas-based Markdown preview.

### Features

- Virtual rendering
- Progressive layout
- Code highlighting with Shiki

\`\`\`typescript
function greet(name: string): string {
  return \`Hello, \${name}!\`
}
\`\`\`

| Feature | Status |
|---|---|
| React | ✅ |
| Vue | ✅ |
| Angular | ✅ |
| Vanilla | ✅ |
`

const content = ref(SAMPLE)
const mode = ref<'edit' | 'preview'>('preview')

function toggleMode() {
  mode.value = mode.value === 'edit' ? 'preview' : 'edit'
}
</script>

<template>
  <div style="display:flex;flex-direction:column;height:100vh">
    <div style="padding:12px 20px;background:#252526;border-bottom:1px solid #454545;display:flex;gap:12px;align-items:center">
      <h1 style="font-size:16px;margin:0;flex:1">pretext-markdown — Vue Demo</h1>
      <button
        @click="toggleMode"
        style="padding:4px 16px;border-radius:4px;border:1px solid #454545;background:#3a3a3a;color:#d4d4d4;cursor:pointer"
      >
        {{ mode === 'edit' ? 'Preview' : 'Edit' }}
      </button>
    </div>
    <textarea
      v-if="mode === 'edit'"
      v-model="content"
      style="flex:1;padding:20px;background:#1e1e1e;color:#d4d4d4;border:none;font-family:Menlo,Monaco,monospace;font-size:14px;resize:none;outline:none"
    />
    <div v-else style="flex:1;overflow:hidden">
      <PretextMarkdown :value="content" :font-size="15" font-family="system-ui, sans-serif" />
    </div>
  </div>
</template>
