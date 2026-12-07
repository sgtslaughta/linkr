import { useToasts } from './kit/toastStore'
import { showUpdate } from './updateNotice'

test('an update is benign news: info, kept until dismissed, says reloading is safe, offers Reload', () => {
  useToasts.setState({ items: [] })
  const reload = vi.fn()
  showUpdate(reload)
  const [t] = useToasts.getState().items
  expect(t).toMatchObject({ kind: 'info', persist: true, action: { label: 'Reload' } })
  expect(t.message).toMatch(/Reloading keeps your library/)
  t.action!.run()
  expect(reload).toHaveBeenCalled()
})
