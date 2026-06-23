import { PretextCore, VanillaSearchBar } from 'pretext-markdown'
import 'pretext-markdown/styles/pretext-markdown.css'
import 'pretext-markdown/icons/icons.css'
import 'pretext-markdown/styles/search-bar.css'

const SAMPLE = `# pretext-markdown

## Vanilla HTML5 Demo

A **high-performance** Canvas-based Markdown preview.

### Features

- Virtual rendering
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
| Vanilla | ✅ |

---

End of demo.
`

// Build DOM
const app = document.getElementById('app')!

const toolbar = document.createElement('div')
toolbar.style.cssText = 'padding:12px 20px;background:#252526;border-bottom:1px solid #454545;display:flex;gap:12px;align-items:center'

const title = document.createElement('h1')
title.textContent = 'pretext-markdown — Vanilla HTML5 Demo'
title.style.cssText = 'font-size:16px;margin:0;flex:1'

const btn = document.createElement('button')
btn.textContent = 'Edit'
btn.style.cssText = 'padding:4px 16px;border-radius:4px;border:1px solid #454545;background:#3a3a3a;color:#d4d4d4;cursor:pointer'

toolbar.appendChild(title)
toolbar.appendChild(btn)
app.appendChild(toolbar)

// Textarea (hidden initially)
const textarea = document.createElement('textarea')
textarea.value = SAMPLE
textarea.style.cssText = 'flex:1;padding:20px;background:#1e1e1e;color:#d4d4d4;border:none;font-family:Menlo,Monaco,monospace;font-size:14px;resize:none;outline:none;display:none'
app.appendChild(textarea)

// Preview root
const root = document.createElement('div')
root.className = 'ptmic-root'
root.style.cssText = 'flex:1;overflow:hidden'
app.appendChild(root)

const previewHost = document.createElement('div')
previewHost.className = 'ptmic-host'
root.appendChild(previewHost)

app.style.cssText = 'display:flex;flex-direction:column;height:100vh'

// Search bar
const searchBar = new VanillaSearchBar(root)

// Create PretextCore
const core = new PretextCore(previewHost, {
  value: SAMPLE,
  fontSize: 15,
  fontFamily: 'system-ui, sans-serif',
  onSearchStateChange: (state, actions) => searchBar.update(state, actions),
})

// Toggle edit/preview
let mode: 'edit' | 'preview' = 'preview'
btn.addEventListener('click', () => {
  mode = mode === 'edit' ? 'preview' : 'edit'
  btn.textContent = mode === 'edit' ? 'Preview' : 'Edit'

  if (mode === 'edit') {
    textarea.style.display = ''
    previewHost.style.display = 'none'
  } else {
    textarea.style.display = 'none'
    previewHost.style.display = ''
    core.updateOptions({ value: textarea.value })
  }
})
