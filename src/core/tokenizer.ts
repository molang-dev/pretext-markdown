import { createHighlighter, type Highlighter } from 'shiki'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import type { BundledLanguage } from 'shiki'

export type TokenSpan = { text: string; color: string }
export type TokenizedLine = TokenSpan[]

const THEME = 'dark-plus'
const DEFAULT_FG = '#d4d4d4'

let _hlPromise: Promise<Highlighter> | null = null
const loadedLangs = new Set<string>()
const jsEngine = createJavaScriptRegexEngine()

function getHighlighter(): Promise<Highlighter> {
  if (!_hlPromise) {
    _hlPromise = createHighlighter({ themes: [THEME], langs: [], engine: jsEngine })
  }
  return _hlPromise
}

export async function tokenize(code: string, lang: string): Promise<TokenizedLine[]> {
  const hl = await getHighlighter()
  if (!loadedLangs.has(lang)) {
    try {
      await hl.loadLanguage(lang as unknown as BundledLanguage)
      loadedLangs.add(lang)
    } catch {
      return []
    }
  }
  try {
    const result = hl.codeToTokens(code, { lang: lang as unknown as BundledLanguage, theme: THEME })
    return result.tokens.map((line) =>
      line.map((t) => ({ text: t.content, color: t.color ?? DEFAULT_FG })),
    )
  } catch {
    return []
  }
}
