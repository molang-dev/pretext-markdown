# Changelog

## 0.4.0

### Added
- CSS file exports in `package.json` (`./styles/pretext-markdown.css`, `./styles/search-bar.css`, `./icons/icons.css`) for direct import from the package.
- `VanillaSearchBar` class — a zero-dependency DOM-based search bar for vanilla HTML5 usage.

### Fixed
- Vue `SearchBar` did not auto-focus the find input when opened (switched from `watch` to `onMounted`).
- Svelte `SearchBar` re-selected input text on every keystroke, causing only one character to be enterable at a time.
- Svelte `SearchBar` used self-closing HTML tags for non-void elements (`<span />`, `<div />`), which Svelte rejects.
- Pressing Ctrl+F / Cmd+F a second time (while search bar was already open) opened the browser's native search bar instead of keeping focus in the component. All framework `SearchBar` components now intercept and stop propagation of Ctrl+F within the find/replace inputs.
- Moved CSS files from `src/react/` to `src/styles/` (framework-agnostic location).

## 0.3.1

### Added
- **Search engine** (`src/core/search.ts`): `searchLayouts()`, `SearchState`, `SearchActions`, `MdSearchMatch`, `INITIAL_SEARCH_STATE`.
- **Ctrl+F / Cmd+F** keyboard shortcut opens the search bar. `Escape` closes it.
- **Search & replace** — find, replace, and replace-all with case-sensitive, whole-word, regex, and preserve-case options.
- **Framework-level `SearchBar` components** for React, Vue, Svelte, and Angular, each rendering an identical floating search UI in the top-right corner of the preview.
- **Icon system** (`src/icons/`) — 13 SVG icons loaded via CSS mask-image, plus `icons.css` for class-based icon usage.
- **Shared CSS** (`src/styles/`) — `pretext-markdown.css` (host layout) and `search-bar.css` (search bar styling).
- **React `renderSearchBar` prop** — allows overriding the default `SearchBar` with a custom React component.
- **`onSearchStateChange` callback** — framework wrappers expose this to consumer code for custom search UI integration.
- **Imperative search methods** on `PretextCoreHandle`: `openSearch`, `closeSearch`, `setSearchQuery`, `searchNext`, `searchPrev`, `setSearchCaseSensitive`, `setSearchWholeWord`, `setSearchUseRegex`, `toggleReplace`, `setReplaceQuery`, `setPreserveCase`, `replace`, `replaceAll`.

## 0.3.0

### Changed
- **Breaking**: Root import now exports core-only items (`PretextCore`, `parseMarkdown`, `PretextBinding`). React users must update imports from `'pretext-markdown'` to `'pretext-markdown/react'`.
- **Framework-agnostic architecture**: Extracted `PretextCore` class from the React component. All layout, rendering, selection, keyboard, and context menu logic lives in this single framework-independent class.
- React `PretextMarkdown` component is now a thin wrapper (~120 lines) over `PretextCore`.

### Added
- **Vue wrapper** (`pretext-markdown/vue`): `PretextMarkdown` component with `defineComponent` + `h()` render, `usePretextBinding` composable.
- **Svelte wrapper** (`pretext-markdown/svelte`): `PretextMarkdown` component with imperative method exports via `bind:this`.
- **Angular wrapper** (`pretext-markdown/angular`): `PretextMarkdownComponent` standalone component with `@Input()` bindings.
- **Vanilla HTML5** support: use `PretextCore` directly without any framework.
- **Demo projects** for React, Vue, Svelte, Angular, and vanilla HTML5 (each in `demo/<framework>/`, runnable with `npm install && npm run dev`).
- **Subpath exports** in `package.json`: `.`, `./react`, `./vue`, `./angular`, `./svelte`.
- `PretextBinding` class is now framework-agnostic (moved React hook to `src/react/usePretextBinding.ts`).
- Shared `src/core/types.ts` with `PretextCoreOptions`, `PretextCoreHandle`, `ContextMenuItem`, `ContextMenuBuiltins`.
- Context menu rendering moved to native DOM inside `PretextCore` (removed React-specific `ContextMenu.tsx`).

### Removed
- React `peerDependencies` and `peerDependenciesMeta` — the package is now a standalone library. Frameworks are installed by consumers as needed.
