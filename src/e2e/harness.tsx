/**
 * End-to-end harness: boots the real app the way main.tsx does, on fake-indexeddb + localStorage, with a mocked network.
 * A reboot is a page reload: a fresh module graph (vi.resetModules), the same stored data.
 * Stateful modules must be reached by dynamic import after boot, never static imports: those belong to the first "page".
 */
import { StrictMode } from 'react'
import { act, render, type RenderResult } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { clear } from 'idb-keyval'
import { vi } from 'vitest'
import type { Collection } from '../model/types'

export type Route = (req: Request) => Response | Promise<Response>
export type Routes = Record<string, Route>

export interface BootOpts {
  /** The page URL (path + search + hash), e.g. `/#/go?q=rs`. */
  url?: string
  routes?: Routes
  reducedMotion?: boolean
  /** An active browser-storage library already there (a returning user). Default: none (first run). */
  library?: Collection
  /** Leave the onboarding tour unseen, so it starts. Default: already skipped. */
  tour?: boolean
  /** Runs on each fresh page, before it starts: spy on that page's modules here. */
  beforeStart?: () => void | Promise<void>
}

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/** Stubs fetch. Keys are `METHOD url-prefix`; the longest matching prefix wins; anything else fails like offline. */
export function mockApi(routes: Routes): { calls: Request[] } {
  const calls: Request[] = []
  const keys = Object.keys(routes).sort((a, b) => b.length - a.length)
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init)
    calls.push(req.clone())
    const key = keys.find((k) => {
      const [method, prefix] = k.split(' ')
      return method === req.method && req.url.startsWith(prefix)
    })
    if (!key) throw new TypeError('Failed to fetch')
    return routes[key](req)
  })
  return { calls }
}

function motion(reduced: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: reduced && q.includes('prefers-reduced-motion: reduce'),
    media: q,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  }))
}

/** What a reload wipes that jsdom keeps: attributes on <html>, constructed sheets, the DOM. */
function freshDocument() {
  const html = document.documentElement
  for (const a of [...html.attributes]) html.removeAttribute(a.name)
  document.adoptedStyleSheets = []
  document.body.replaceChildren()
  document.head.querySelectorAll('style').forEach((s) => s.remove())
}

/** main.tsx's start(), on a fresh module graph. */
async function start(opts: BootOpts): Promise<RenderResult | null> {
  vi.resetModules()
  freshDocument()
  await opts.beforeStart?.()
  const [{ default: App }, { tryFastGo, nav }, { cleanShareUrl, parseRoute }, { loadBrands }, { bootTheme }] = await Promise.all([
    import('../App'),
    import('../app/goBoot'),
    import('../app/route'),
    import('../icons/resolve'),
    import('../theme/useTheme'),
  ])
  bootTheme()
  const route = parseRoute(location)
  cleanShareUrl()
  if (route.kind === 'go' && (await tryFastGo(route, nav.replace))) return null
  await loadBrands().catch(() => {})
  const root = document.createElement('div')
  root.id = 'root'
  document.body.append(root)
  let r!: RenderResult
  await act(async () => {
    r = render(
      <StrictMode>
        <App />
      </StrictMode>,
      { container: root },
    )
  })
  return r
}

async function seed(c: Collection) {
  const [{ idbAdapter }, { saveSource, setActive }, { serializeCollection }] = await Promise.all([import('../storage/local'), import('../storage/sources'), import('../model/yaml')])
  await idbAdapter('s_e2e00001').save(serializeCollection(c), null)
  await saveSource({ id: 's_e2e00001', name: 'This browser', kind: 'idb' })
  await setActive('s_e2e00001')
}

/** Boots Linkr from a clean browser profile. `reboot()` = reload: unmount, fresh modules, same storage. */
export async function bootApp(opts: BootOpts = {}): Promise<{ user: UserEvent; reboot(): Promise<void>; app: RenderResult | null }> {
  await clear()
  localStorage.clear()
  history.replaceState(null, '', opts.url ?? '/')
  if (!opts.tour) localStorage.setItem('linkr:tour', JSON.stringify({ status: 'skipped' }))
  motion(opts.reducedMotion ?? true)
  if (opts.routes) mockApi(opts.routes)
  if (opts.library) await seed(opts.library)
  const user = userEvent.setup()
  const h = { user, app: await start(opts), reboot: async () => {} }
  h.reboot = async () => {
    h.app?.unmount()
    h.app = await start(opts)
  }
  return h
}

/** The active browser-storage library's saved YAML ('' when nothing is saved yet). */
export async function storedYaml(): Promise<string> {
  const { get } = await import('idb-keyval')
  const id = await get<string>('activeSource')
  return (await get<{ text: string }>(`doc:${id}`))?.text ?? ''
}
