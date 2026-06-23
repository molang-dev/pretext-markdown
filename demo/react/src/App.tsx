import { useState, useRef, useCallback, type ChangeEvent } from 'react'
import { PretextMarkdown } from 'pretext-markdown/react'
import type { PretextMarkdownHandle } from 'pretext-markdown/react'

const SAMPLE = `# pretext-markdown

## Overview

A **high-performance** Canvas-based Markdown preview component.

### Features

- Virtual rendering — only visible sections are drawn
- Progressive layout via \`requestIdleCallback\`
- Code highlighting with Shiki

### Code Example

\`\`\`typescript
function greet(name: string): string {
  return \`Hello, \${name}!\`
}
\`\`\`

> Blockquote: Sections are laid out independently.

| Feature | Status |
|---|---|
| React | ✅ |
| Vue | ✅ |
| Angular | ✅ |
| Vanilla | ✅ |

---

End of demo.
`

export function App() {
  const [content, setContent] = useState(SAMPLE)
  const [mode, setMode] = useState<'edit' | 'preview'>('preview')
  const mdRef = useRef<PretextMarkdownHandle>(null)

  const handleChange = useCallback((e: ChangeEvent<HTMLTextAreaElement>) => {
    setContent(e.target.value)
  }, [])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <div style={{ padding: '12px 20px', background: '#252526', borderBottom: '1px solid #454545', display: 'flex', gap: 12, alignItems: 'center' }}>
        <h1 style={{ fontSize: 16, margin: 0, flex: 1 }}>pretext-markdown — React Demo</h1>
        <button
          onClick={() => setMode(m => m === 'edit' ? 'preview' : 'edit')}
          style={{ padding: '4px 16px', borderRadius: 4, border: '1px solid #454545', background: '#3a3a3a', color: '#d4d4d4', cursor: 'pointer' }}
        >
          {mode === 'edit' ? 'Preview' : 'Edit'}
        </button>
      </div>
      {mode === 'edit' ? (
        <textarea
          value={content}
          onChange={handleChange}
          style={{ flex: 1, padding: 20, background: '#1e1e1e', color: '#d4d4d4', border: 'none', fontFamily: 'Menlo, Monaco, monospace', fontSize: 14, resize: 'none', outline: 'none' }}
        />
      ) : (
        <div style={{ flex: 1, overflow: 'hidden' }}>
          <PretextMarkdown ref={mdRef} value={content} fontSize={15} fontFamily='system-ui, sans-serif' />
        </div>
      )}
    </div>
  )
}
