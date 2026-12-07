import { beforeEach, describe, expect, it } from 'vitest'
import { emptyCollection } from '../model/types'
import { addGroup } from '../model/tree'
import { useLibrary } from './library'

const s = () => useLibrary.getState()

describe('library store', () => {
  beforeEach(() => {
    s().load(emptyCollection())
    useLibrary.setState({ rev: 0 })
  })

  it('edit, undo, redo; rev increments each time', () => {
    s().edit((d) => void addGroup(d, null, 'A'))
    expect(s().collection.groups).toHaveLength(1)
    expect(s().canUndo).toBe(true)
    s().undo()
    expect(s().collection.groups).toHaveLength(0)
    expect(s().canRedo).toBe(true)
    s().redo()
    expect(s().collection.groups).toHaveLength(1)
    expect(s().rev).toBe(3)
  })

  it('readOnly edit is a no-op', () => {
    s().load(emptyCollection(), true)
    s().edit((d) => void addGroup(d, null, 'A'))
    expect(s().collection.groups).toHaveLength(0)
    expect(s().rev).toBe(0)
  })

  it('caps history at 200', () => {
    for (let i = 0; i < 201; i++) s().edit((d) => void addGroup(d, null, 'G' + i))
    let n = 0
    while (s().canUndo) {
      s().undo()
      n++
    }
    expect(n).toBe(200)
  })

  it('edit clears redo; load clears history', () => {
    s().edit((d) => void addGroup(d, null, 'A'))
    s().undo()
    s().edit((d) => void addGroup(d, null, 'B'))
    expect(s().canRedo).toBe(false)
    s().load(emptyCollection())
    expect(s().canUndo).toBe(false)
  })

  it('squash makes the edits since a mark one undo step; rollback reverts them with no redo', () => {
    s().load(emptyCollection())
    s().edit((d) => void addGroup(d, null, 'A'))
    const m = s().mark()
    s().edit((d) => void addGroup(d, null, 'B'))
    s().edit((d) => void addGroup(d, null, 'C'))
    s().squash(m)
    s().undo()
    expect(s().collection.groups.map((g) => g.name)).toEqual(['A'])
    s().redo()
    const m2 = s().mark()
    s().edit((d) => void addGroup(d, null, 'D'))
    s().edit((d) => void addGroup(d, null, 'E'))
    s().rollback(m2)
    expect(s().collection.groups.map((g) => g.name)).toEqual(['A', 'B', 'C'])
    expect(s().canRedo).toBe(false)
  })
})
