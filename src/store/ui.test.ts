import { useUi } from './ui'

test('openDialog replaces the open dialog; closeDialog clears it', () => {
  useUi.getState().openDialog('settings')
  expect(useUi.getState().dialog?.id).toBe('settings')
  useUi.getState().openDialog('keyboard')
  expect(useUi.getState().dialog?.id).toBe('keyboard')
  useUi.getState().closeDialog()
  expect(useUi.getState().dialog).toBeNull()
})
