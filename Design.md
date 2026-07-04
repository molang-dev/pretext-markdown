# pretext-markdown — Feature Changelog

## Replace marked → blockmark; remove shiki

- **Parser rewrite**: replaced `marked` with `blockmark` (`BlockMaker + blockMakerGFM`). Supports GFM tables, nested lists, blockquotes, fenced code blocks, inline formatting (bold, italic, bold-italic, code, links, images).
- **Removed shiki syntax highlighting**: code blocks render as plain monospaced text through the existing canvas pipeline. No tokenization, no async color pass.
- **Pure canvas rendering**: all content — including code blocks — goes through the same `drawRun` path. No HTML output at any stage.
- **Incremental parsing via blockmark**: `bm.update(r1, c1, r2, c2, inserted)` accepts character-level diffs so downstream consumers can avoid full re-parses on every keystroke.

## demo/vue: live split editor

- **Split layout**: left pane is a plain `<textarea>` editor; right pane is the `PretextMarkdown` canvas preview.
- **Real-time sync**: `bm.changed(isEnd)` drives preview updates — the preview re-renders only when blockmark signals a completed parse batch.
- **Minimal diff via `applyUpdate`**: finds the shortest changed region (common prefix + suffix) and calls `bm.update()` with only the delta, avoiding full re-parses inside blockmark on each keystroke.

## Blockmark-native block types; progressive layout via `changed`

- **Removed `parser.ts`**: `MarkdownBlock` wrapper deleted entirely. `layout.ts` imports `Block`, `Node`, `BlockType`, `GFMBlockType`, `NodeType`, `GFMNodeType`, `MermaidBlockType`, `FrontMatterBlockType` directly from `blockmark`.
- **Span extraction moved to `layout.ts`**: `extractSpans`, `extractBlockquoteSpans`, `collectListItems` live as internal helpers — not exported, not re-wrapped.
- **New block types rendered on canvas**:
  - `GFMBlockType.MathBlock` → code-style box, label `lang: 'math'`
  - `GFMBlockType.Alert` → blockquote bar colored by `block.meta` (`note`/`tip`/`important`/`warning`/`caution`)
  - `MermaidBlockType.Diagram` → placeholder box with label
  - `FrontMatterBlockType.FrontMatter` → skipped (zero height)
- **Inline images**: paragraphs with `NodeType.Image` nodes render image placeholders inline (special `LayoutLine` with `imageHref`); no pre-splitting needed.
- **Progressive layout via `changed`**: `startLayout()` creates a `BlockMaker` with `changed` callback. Cache is initialized on first batch, extended as new blocks arrive. Phase-1 layout restarts for newly arrived blocks; the `requestIdleCallback` loop provides the progressive repaint cadence.
- **Consumer `plugins` option** (`BlockMakerPlugin[]`): consumers pass configured plugins (e.g. `blockMakerMermaid({ mermaid })`) via `PretextCoreOptions.plugins`. Core always adds GFM, Math, FrontMatter.

## Keyboard shortcut focus scoping

- **Ctrl+F scoped to component focus**: the search bar shortcut only fires when the pretext-markdown canvas area has focus; other components (e.g. `<textarea>`) handle their own Ctrl+F uninterrupted.
- **scrollPane made focusable**: `tabIndex="-1"` on the scroll container; clicking the canvas area transfers focus to it.
- **Focus restored on search close**: closing the search bar (via Escape or ×) returns focus to the scroll container, keeping keyboard shortcuts immediately available.

## Double-click / triple-click selection

- **Double-click selects a word**: clicks the word (or adjacent punctuation/space run) under the cursor using `\w`-boundary detection.
- **Triple-click selects a line**: selects the entire layout line from col 0 to end.
- Uses `click` event `detail` (1/2/3) rather than `pointerdown`, which does not reliably carry the consecutive-click count.
