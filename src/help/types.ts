/** One help article. `body` is the markdown subset HelpBody renders. */
export interface HelpTopic {
  id: string
  title: string
  keywords: string[]
  body: string
  related?: string[]
  /** One line for the overview and search, when the body's first sentence is not one (else derived, snippet.ts). */
  summary?: string
}

/** One image in public/help (src/help/media.ts): pixel size, and for a GIF the still poster (its first frame). */
export interface HelpMediaInfo {
  width: number
  height: number
  poster?: string
}

/** One key of linkr.yaml, for the YAML schema reference. */
export interface SchemaField {
  path: string
  type: string
  default?: string
  desc: string
  example?: string
}
