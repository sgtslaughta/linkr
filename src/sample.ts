import { DEFAULT_SETTINGS, FORMAT_VERSION, type Collection, type Group, type Link } from './model/types'

const T0 = '2026-03-02T10:00:00.000Z'

function link(n: number, title: string, url: string, extra: Partial<Link> = {}): Link {
  const id = `l_${n.toString(36).padStart(8, '0')}`
  return { id, url, title, added: T0, updated: T0, ...extra }
}

function group(n: number, name: string, links: Link[], groups: Group[] = []): Group {
  const id = `g_${n.toString(36).padStart(8, '0')}`
  return { id, name, added: T0, updated: T0, links, groups }
}

const dev = [
  link(1, 'GitHub', 'https://github.com/', { short: 'gh', type: 'repo', tags: ['dev/rust'] }),
  link(2, 'Rust std docs', 'https://doc.rust-lang.org/std/', {
    short: 'rs', type: 'docs', tags: ['dev/rust', 'reference'],
    desc: 'Standard library API reference', notes: 'Use ?search= to jump straight to a type.',
    added: '2026-03-02T09:00:00.000Z', updated: '2026-11-18T16:20:00.000Z',
  }),
  link(3, 'crates.io', 'https://crates.io/', { short: 'crates', type: 'registry', tags: ['dev/rust'] }),
  link(4, 'MDN Web Docs', 'https://developer.mozilla.org/', { short: 'mdn', type: 'docs', tags: ['dev/frontend', 'reference'] }),
  link(5, 'Vite', 'https://vitejs.dev/', { short: 'vite', type: 'tool', tags: ['dev/frontend'], desc: 'Frontend build tooling for JS' }),
  link(6, 'Tailwind CSS', 'https://tailwindcss.com/', { short: 'tw', type: 'docs', tags: ['dev/frontend'] }),
  link(7, 'Can I use', 'https://caniuse.com/', { short: 'ciu', type: 'reference', tags: ['reference'] }),
  link(8, 'Regex101', 'https://regex101.com/', { short: 'rx', type: 'tool', tags: ['work'] }),
  link(9, 'Excalidraw', 'https://excalidraw.com/', { short: 'draw', type: 'tool', tags: ['work'] }),
  link(10, 'Hacker News', 'https://news.ycombinator.com/', { short: 'hn', type: 'forum', tags: ['reference'] }),
  link(11, 'Old Rust book', 'https://doc.rust-lang.org/1.0.0/book/', { type: 'docs', tags: ['dev/rust'], archived: true }),
]

export const SAMPLE: Collection = {
  version: FORMAT_VERSION,
  settings: {
    ...structuredClone(DEFAULT_SETTINGS),
    tags: {
      'dev/rust': { color: '#E4002B' },
      'dev/frontend': { color: '#00A3E0' },
      work: { color: '#FFC72C' },
      reference: { color: '#00B140' },
    },
  },
  groups: [
    group(1, 'Pinned', [
      link(20, 'Rust Playground', 'https://play.rust-lang.org/', { short: 'play', type: 'tool', tags: ['dev/rust'] }),
      link(21, 'Linear', 'https://linear.app/', { type: 'tool', tags: ['work'] }),
    ]),
    group(2, 'Dev', dev, [
      group(3, 'Rust', [
        link(30, 'The Rust Book', 'https://doc.rust-lang.org/book/', { short: 'book', type: 'docs', tags: ['dev/rust', 'reference'] }),
        link(31, 'docs.rs', 'https://docs.rs/', { type: 'docs', tags: ['dev/rust'] }),
      ]),
      group(4, 'Frontend', [
        link(40, 'React', 'https://react.dev/', { short: 'react', type: 'docs', tags: ['dev/frontend'] }),
        link(41, 'web.dev', 'https://web.dev/', { type: 'reference', tags: ['dev/frontend', 'reference'] }),
      ]),
      group(5, 'Infra', [
        link(50, 'Cloudflare', 'https://dash.cloudflare.com/', { short: 'cf', type: 'tool', tags: ['work'] }),
      ]),
    ]),
    group(6, 'Games', [link(60, 'itch.io', 'https://itch.io/', { type: 'store' })]),
    group(7, 'Reading', [
      link(70, 'LWN.net', 'https://lwn.net/', { short: 'lwn', type: 'news', tags: ['reference'] }),
    ]),
    group(8, 'Work', [
      link(80, 'Figma', 'https://www.figma.com/', { short: 'fig', type: 'tool', tags: ['work'] }),
    ]),
  ],
  trash: [],
}
