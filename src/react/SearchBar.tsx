import { useEffect, useRef } from 'react'
import type { SearchState, SearchActions } from '../core/search'
import '../icons/icons.css'
import '../styles/search-bar.css'

interface SearchBarProps {
  state: SearchState
  actions: SearchActions
  readOnly?: boolean
}

function IconBtn({
  children,
  title,
  active,
  disabled,
  onClick,
  narrow,
}: {
  children: React.ReactNode
  title: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
  narrow?: boolean
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={`ptmic-btn${narrow ? ' ptmic-btn--narrow' : ''}${active ? ' ptmic-btn--active' : ''}`}
    >
      {children}
    </button>
  )
}

export function SearchBar({ state, actions, readOnly }: SearchBarProps) {
  const findRef = useRef<HTMLInputElement>(null)
  const replaceRef = useRef<HTMLInputElement>(null)

  // REVIEW: useEffect used because we need to imperatively focus the input when the bar opens
  useEffect(() => {
    if (state.isOpen) {
      findRef.current?.focus()
      findRef.current?.select()
    }
  }, [state.isOpen])

  if (!state.isOpen) return null

  const handleFindKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault(); e.stopPropagation()
      findRef.current?.select()
      return
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase()
      if (k === 'c') { e.preventDefault(); actions.setCaseSensitive(!state.caseSensitive); return }
      if (k === 'w') { e.preventDefault(); actions.setWholeWord(!state.wholeWord); return }
      if (k === 'r') { e.preventDefault(); actions.setUseRegex(!state.useRegex); return }
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      e.shiftKey ? actions.prev() : actions.next()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      actions.close()
    }
    e.stopPropagation()
  }

  const handleReplaceKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault(); e.stopPropagation()
      findRef.current?.select()
      return
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase()
      if (k === 'c') { e.preventDefault(); actions.setCaseSensitive(!state.caseSensitive); return }
      if (k === 'w') { e.preventDefault(); actions.setWholeWord(!state.wholeWord); return }
      if (k === 'r') { e.preventDefault(); actions.setUseRegex(!state.useRegex); return }
    }
    if ((e.ctrlKey || e.metaKey) && e.altKey && e.key === 'Enter') {
      e.preventDefault()
      if (!readOnly) actions.replaceAll()
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      if (!readOnly) actions.replace()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      actions.close()
    }
    e.stopPropagation()
  }

  const hasError = !!state.regexError
  const noMatches = !!state.query && !hasError && state.matchCount === 0

  const countText = hasError
    ? ''
    : state.matchCount === 0
      ? (state.query ? 'No results' : '')
      : `${state.currentIndex + 1} of ${state.matchCount > 999 ? '999+' : state.matchCount}`

  return (
    <div className="ptmic-sb">
      {/* ── Find row ── */}
      <div className="ptmic-sb-row">
        <IconBtn
          title={state.showReplace ? 'Collapse Replace' : 'Expand Replace'}
          onClick={actions.toggleReplace}
          narrow
        >
          <span className={`ptmic ptmic-chevron-down${state.showReplace ? '' : ' ptmic-chevron-down--collapsed'}`} />
        </IconBtn>

        <div className="ptmic-sb-input-wrap">
          <input
            ref={findRef}
            value={state.query}
            onChange={(e) => actions.setQuery(e.target.value)}
            onKeyDown={handleFindKeyDown}
            placeholder="Find"
            title={state.regexError ?? undefined}
            className={`ptmic-sb-input ptmic-sb-find-input${noMatches ? ' ptmic-sb-input--no-matches' : ''}${hasError ? ' ptmic-sb-input--error' : ''}`}
          />
          <div className="ptmic-sb-toggles">
            <IconBtn title="Match Case (Alt+C)" active={state.caseSensitive}
              onClick={() => actions.setCaseSensitive(!state.caseSensitive)}>
              <span className="ptmic ptmic-case-sensitive" />
            </IconBtn>
            <IconBtn title="Match Whole Word (Alt+W)" active={state.wholeWord}
              onClick={() => actions.setWholeWord(!state.wholeWord)}>
              <span className="ptmic ptmic-whole-word" />
            </IconBtn>
            <IconBtn title="Use Regular Expression (Alt+R)" active={state.useRegex}
              onClick={() => actions.setUseRegex(!state.useRegex)}>
              <span className="ptmic ptmic-regex" />
            </IconBtn>
          </div>
        </div>

        <span className={`ptmic-sb-count${hasError || noMatches ? ' ptmic-sb-count--error' : ''}`}>
          {countText}
        </span>

        <div className="ptmic-sb-btns">
          <IconBtn title="Previous Match (Shift+Enter)" disabled={state.matchCount === 0} onClick={actions.prev}>
            <span className="ptmic ptmic-arrow-up" />
          </IconBtn>
          <IconBtn title="Next Match (Enter)" disabled={state.matchCount === 0} onClick={actions.next}>
            <span className="ptmic ptmic-arrow-down" />
          </IconBtn>
          <IconBtn title="Close (Escape)" onClick={actions.close}>
            <span className="ptmic ptmic-close" />
          </IconBtn>
        </div>
      </div>

      {/* ── Replace row ── */}
      {state.showReplace && (
        <div className="ptmic-sb-row">
          <div className="ptmic-sb-spacer" />

          <div className="ptmic-sb-input-wrap">
            <input
              ref={replaceRef}
              value={state.replaceQuery}
              onChange={(e) => actions.setReplaceQuery(e.target.value)}
              onKeyDown={handleReplaceKeyDown}
              placeholder="Replace"
              disabled={readOnly}
              className={`ptmic-sb-input ptmic-sb-replace-input${noMatches ? ' ptmic-sb-input--no-matches' : ''}${readOnly ? ' ptmic-sb-input--readonly' : ''}`}
            />
            <div className="ptmic-sb-overlay">
              <IconBtn
                title="Preserve Case (AB)"
                active={state.preserveCase}
                disabled={readOnly || state.useRegex}
                onClick={() => actions.setPreserveCase(!state.preserveCase)}
              >
                <span className="ptmic ptmic-preserve-case" />
              </IconBtn>
            </div>
          </div>

          <div className="ptmic-sb-btns">
            <IconBtn
              title="Replace (Enter)"
              disabled={readOnly || state.matchCount === 0 || !!state.regexError}
              onClick={actions.replace}
            >
              <span className="ptmic ptmic-replace" />
            </IconBtn>
            <IconBtn
              title="Replace All (Ctrl+Alt+Enter)"
              disabled={readOnly || state.matchCount === 0 || !!state.regexError}
              onClick={actions.replaceAll}
            >
              <span className="ptmic ptmic-replace-all" />
            </IconBtn>
          </div>
        </div>
      )}

      {/* ── Regex error ── */}
      {state.regexError && (
        <div className="ptmic-sb-error">{state.regexError}</div>
      )}
    </div>
  )
}
