import { Component, ViewChild } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { PretextMarkdownComponent } from 'pretext-markdown/angular'

const SAMPLE = `# pretext-markdown

## Angular Demo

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

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule, PretextMarkdownComponent],
  template: `
    <div style="display:flex;flex-direction:column;height:100vh">
      <div style="padding:12px 20px;background:#252526;border-bottom:1px solid #454545;display:flex;gap:12px;align-items:center">
        <h1 style="font-size:16px;margin:0;flex:1">pretext-markdown — Angular Demo</h1>
        <button
          (click)="toggleMode()"
          style="padding:4px 16px;border-radius:4px;border:1px solid #454545;background:#3a3a3a;color:#d4d4d4;cursor:pointer"
        >
          {{ mode === 'edit' ? 'Preview' : 'Edit' }}
        </button>
      </div>

      @if (mode === 'edit') {
        <textarea
          [(ngModel)]="content"
          style="flex:1;padding:20px;background:#1e1e1e;color:#d4d4d4;border:none;font-family:Menlo,Monaco,monospace;font-size:14px;resize:none;outline:none"
        ></textarea>
      } @else {
        <div style="flex:1;overflow:hidden">
          <pretext-markdown [value]="content" [fontSize]="15" fontFamily="system-ui, sans-serif"></pretext-markdown>
        </div>
      }
    </div>
  `,
})
export class AppComponent {
  content = SAMPLE
  mode: 'edit' | 'preview' = 'preview'

  toggleMode() {
    this.mode = this.mode === 'edit' ? 'preview' : 'edit'
  }
}
