import type { HelpTopic } from '../types'
import { BASICS } from './basics'
import { FEATURES } from './features'
import { REFERENCE } from './reference'
import { STORAGE } from './storage'

const [yamlSchema, privacySecurity, troubleshooting] = REFERENCE

/** All help topics, in reading order. */
export const HELP_TOPICS: HelpTopic[] = [
  ...BASICS,
  ...FEATURES,
  yamlSchema,
  ...STORAGE,
  privacySecurity,
  troubleshooting,
]
