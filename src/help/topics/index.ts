import type { HelpTopic } from '../types'
import { BASICS } from './basics'
import { FEATURES } from './features'
import { REFERENCE } from './reference'
import { STORAGE } from './storage'

const [yamlSchema, privacySecurity, troubleshooting] = REFERENCE

/** The help index's sections (R19), by topic id; every topic is in exactly one (help.test.ts). */
export const HELP_SECTIONS: { title: string; ids: string[] }[] = [
  { title: 'Start here', ids: ['getting-started', 'tour', 'views', 'keyboard-shortcuts'] },
  {
    title: 'Organize',
    ids: ['groups-and-links', 'search-operators', 'smart-collections', 'go-links', 'bookmarklet', 'import-export', 'trash-and-archive', 'auto-group', 'themes', 'custom-css', 'yaml-editor'],
  },
  {
    title: 'Storage & sync',
    ids: ['storage-overview', 'storage-device', 'storage-file', 'storage-url', 'storage-github', 'storage-gitlab', 'storage-s3', 'encryption', 'sync-and-conflicts', 'offline'],
  },
  { title: 'Reference', ids: ['yaml-schema', 'privacy-security', 'troubleshooting'] },
]

/** Every help topic, in reading order. */
export const HELP_TOPICS: HelpTopic[] = [
  ...BASICS,
  ...FEATURES,
  yamlSchema,
  ...STORAGE,
  privacySecurity,
  troubleshooting,
]
