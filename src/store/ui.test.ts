import { useUi } from './ui'

beforeEach(() => {
  useUi.setState({ dialog: null, help: { open: false, topicId: null } })
  location.hash = ''
})

test('openDialog and closeDialog', () => {
  useUi.getState().openDialog('settings')
  expect(useUi.getState().dialog?.id).toBe('settings')
  useUi.getState().closeDialog()
  expect(useUi.getState().dialog).toBeNull()
})

test('openHelp records the topic and routes to it', () => {
  useUi.getState().openHelp('views')
  expect(useUi.getState().help).toEqual({ open: true, topicId: 'views' })
  expect(location.hash).toBe('#/help/views')
  useUi.getState().closeHelp()
  expect(useUi.getState().help.open).toBe(false)
})
