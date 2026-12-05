import { useEffect } from 'react'
import { useLibrary } from './store/library'
import { SAMPLE } from './sample'
import { Shell } from './ui/Shell'

export default function App() {
  const empty = useLibrary((s) => s.collection.groups.length === 0)
  const load = useLibrary((s) => s.load)
  // ponytail: sample library until storage wiring lands
  useEffect(() => {
    if (empty) load(structuredClone(SAMPLE))
  }, [empty, load])
  return <Shell />
}
