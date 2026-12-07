import type { FileHandle } from '../../storage/file'

type Picker = (o: object) => Promise<FileHandle | FileHandle[]>
const TYPES = [{ description: 'Linkr YAML', accept: { 'text/yaml': ['.yaml', '.yml'] } }]

/** File System Access open/save picker for a linkr.yaml. Null when the user cancels; other failures throw. */
export async function showYamlPicker(name: 'showOpenFilePicker' | 'showSaveFilePicker', created: boolean): Promise<FileHandle | null> {
  try {
    const pick = (window as unknown as Record<string, Picker>)[name]
    const out = await pick(created ? { suggestedName: 'linkr.yaml', types: TYPES } : { types: TYPES })
    return Array.isArray(out) ? out[0] : out
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return null
    throw e
  }
}
