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
