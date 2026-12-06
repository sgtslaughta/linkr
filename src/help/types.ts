/** One help article. `body` is the markdown subset HelpBody renders. */
export interface HelpTopic {
  id: string
  title: string
  keywords: string[]
  body: string
  related?: string[]
}

/** One key of linkr.yaml, for the YAML schema reference. */
export interface SchemaField {
  path: string
  type: string
  default?: string
  desc: string
  example?: string
}
