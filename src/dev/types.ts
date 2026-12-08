export interface Surface {
  id: string
  viewports: ('desktop' | 'mobile')[]
  /** Drive the demo app into one screen. Throw when it cannot get there. */
  setup(): void | Promise<void>
}
