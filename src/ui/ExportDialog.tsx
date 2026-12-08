import { useState } from 'react'
import { downloadText, exportFileName } from '../export/download'
import { toJson, toNetscape } from '../export/netscape'
import { findGroup } from '../model/tree'
import type { Id } from '../model/types'
import { serializeCollection } from '../model/yaml'
import { useLibrary } from '../store/library'
import { useSources } from '../storage/connect'
import { Dialog } from './kit/Dialog'
import { HelpLink } from './help/HelpLink'
import { EmptyState } from './kit/EmptyState'
import { toast } from './kit/toast'
import { Tooltip } from './tooltip/Tooltip'
import { gate } from './kit/gate'

type Format = 'html' | 'yaml' | 'json'

const FORMATS: { id: Format; label: string; desc: string; mime: string }[] = [
  { id: 'yaml', label: 'Linkr YAML', desc: 'A full copy of your library file, including Trash and settings. The best backup.', mime: 'application/yaml' },
  { id: 'html', label: 'Browser bookmarks (HTML)', desc: 'For Chrome, Edge, Firefox or Safari. Links and groups only; no notes, Trash or settings.', mime: 'text/html' },
  { id: 'json', label: 'JSON', desc: 'The same full copy as JSON, for scripts and other tools.', mime: 'application/json' },
]

export function ExportDialog({ open, onClose, groupId }: { open: boolean; onClose(): void; groupId?: Id }) {
  const collection = useLibrary((s) => s.collection)
  // R10: YAML first and by default; it is the full backup "Keep a copy" promises
  const [format, setFormat] = useState<Format>('yaml')
  const [scope, setScope] = useState<'all' | 'group'>('all')
  const group = groupId ? findGroup(collection, groupId) : undefined
  const oneGroup = format === 'html' && scope === 'group' && !!group
  const encrypted = useSources((s) => !!s.sources.find((x) => x.id === s.activeId)?.encrypted)
  const empty = !collection.groups.length && !collection.trash.length
  // Browser bookmarks carry live groups only; YAML and JSON also carry Trash and settings.
  const noHtml = format === 'html' && !collection.groups.length

  const download = () => {
    const f = FORMATS.find((x) => x.id === format)!
    const text = format === 'yaml' ? serializeCollection(collection) : format === 'json' ? toJson(collection) : toNetscape(oneGroup ? [group] : collection.groups)
    const name = exportFileName(format, new Date())
    downloadText(name, text, f.mime)
    toast.success(`Downloaded ${name}`)
    onClose()
  }

  const footer = (
    <div className="exp-f">
      <HelpLink topic="import-export" />
      <Tooltip label="Close without exporting">
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
      </Tooltip>
      <Tooltip label={empty || noHtml ? 'Nothing to export in this format yet' : 'Save the file to your Downloads folder'}>
        <button type="button" className="btn pri" {...gate(empty || noHtml, download)} >
          Download
        </button>
      </Tooltip>
      <p className="note">Exported files are plain text, not encrypted.</p>
      {encrypted && <p className="note warn">Your library is encrypted; this export is not.</p>}
    </div>
  )

  return (
    <Dialog open={open} title="Export" onClose={onClose} footer={footer}>
      {empty ? (
        <EmptyState level={3} title="Nothing to export yet" helper="Add a group and some links, or import bookmarks, then export them here." />
      ) : (
        <div className="stack">
          <fieldset className="choice">
            <legend>Format</legend>
            {FORMATS.map((f) => (
              <Tooltip label={f.desc} key={f.id}>
                <label className="choice-row">
                  <input type="radio" name="exp-format" checked={format === f.id} onChange={() => setFormat(f.id)} aria-labelledby={`exp-${f.id}-l`} aria-describedby={`exp-${f.id}`} />
                  <span id={`exp-${f.id}-l`}>{f.label}</span>
                  <small id={`exp-${f.id}`}>{f.desc}</small>
                </label>
              </Tooltip>
            ))}
          </fieldset>
          {format === 'html' && (
            <fieldset className="choice">
              <legend>Scope</legend>
              <Tooltip label="Every group and link, without Trash">
                <label className="choice-row">
                  <input type="radio" name="exp-scope" checked={!oneGroup} onChange={() => setScope('all')} />
                  <span>Whole library</span>
                </label>
              </Tooltip>
              {group && (
                <Tooltip label="This group and its subgroups only">
                  <label className="choice-row">
                    <input type="radio" name="exp-scope" checked={oneGroup} onChange={() => setScope('group')} />
                    <span>Current group “{group.name}”</span>
                  </label>
                </Tooltip>
              )}
            </fieldset>
          )}
        </div>
      )}
    </Dialog>
  )
}
