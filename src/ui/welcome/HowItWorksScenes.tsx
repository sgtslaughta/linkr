import type { CSSProperties, ReactNode } from 'react'
import { AppWindow } from 'lucide-react'

/** Decorative line icon on a 24px grid. */
function Ico({ d, className = 'ico' }: { d: ReactNode; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      {d}
    </svg>
  )
}
const FILE = (
  <>
    <path d="M6 3h8l4 4v14H6z" />
    <path d="M14 3v4h4" />
  </>
)
const SERVER = (
  <>
    <rect x="4" y="4" width="16" height="7" />
    <rect x="4" y="13" width="16" height="7" />
  </>
)
const idx = (i: number) => ({ '--i': i }) as CSSProperties

export interface Step {
  title: string
  text: string
}

/** The copy carries the meaning; the scenes only illustrate it. */
export const STEPS: Step[] = [
  { title: 'Your links, one file', text: 'Every group, link and tag is written into one plain YAML file. You can read and edit it.' },
  { title: 'Saved where you choose', text: 'The file is saved where you pick: this browser, a drive, GitHub, GitLab or an S3 bucket.' },
  { title: 'Read straight from storage', text: 'Your browser fetches the file directly from there. Nothing passes through a Linkr server.' },
  { title: 'Your library, ready', text: 'Your browser turns the file into groups and cards. Search, open links in tabs, edit.' },
]

const CODE: [string, boolean][][] = [
  [['groups:', true]],
  [['  - name: Work', false]],
  [['    ', false], ['links:', true]],
  [['      - title: Pull requests', false]],
  [['        url: github.com/pulls', false]],
  [['        ', false], ['tags:', true], [' [code, daily]', false]],
]
const HOMES = ['This browser', 'Local or shared drive', 'GitHub', 'GitLab', 'S3 bucket']
const TILES = [['PR', 'Pull requests'], ['CAL', 'Team calendar'], ['MDN', 'MDN docs']]
const STORE = (
  <>
    <ellipse cx="12" cy="5.5" rx="7.5" ry="2.5" />
    <path d="M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13" />
    <path d="M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5" />
  </>
)

/** The four stage drawings. Scene `n` animates only while `step === n`, so a still frame is its end state. */
export function Scenes({ step }: { step: number }) {
  const cls = (n: number) => `scene s${n}${step === n ? ' on' : ''}`
  return (
    <div className="vis" aria-hidden="true">
      <div className={cls(0)}>
        <div className="file">
          <div className="fh">
            <Ico d={FILE} />
            linkr.yaml<em>plain text</em>
          </div>
          <pre className="code">
            {CODE.map((line, i) => (
              <span key={i} style={idx(i)}>
                {line.map(([t, k], j) => (k ? <b key={j} className="k">{t}</b> : t))}
                <i className="cv" />
              </span>
            ))}
          </pre>
        </div>
      </div>
      <div className={cls(1)}>
        <div className="file">
          <div className="fh">
            <Ico d={<path d="M6 3h8l4 4v14H6z" />} />
            linkr.yaml
          </div>
          <pre>
            <span>groups:</span>
            <span>{'  - name: Work'}</span>
            <span>{'    links: …'}</span>
          </pre>
        </div>
        <Ico className="ico arrow" d={<path d="M4 12h15M14 7l5 5-5 5" />} />
        <ul className="homes">
          {HOMES.map((h) => (
            <li key={h}>{h}</li>
          ))}
          <li className="mk">
            <Ico d={FILE} />
          </li>
        </ul>
      </div>
      <div className={cls(2)}>
        <div className="st">
          <Ico d={STORE} />
          Your storage
        </div>
        <div className="ghost">
          <Ico d={SERVER} />
          Linkr server
        </div>
        <div className="wire3">
          <i className="pk" />
        </div>
        <small className="wire3-l">direct</small>
        <div className="win">
          <div className="tb">
            <i />
            <i />
            <span className="tab cur">linkr</span>
          </div>
          <div className="loaded">
            <b>
              <Ico d={FILE} />
              linkr.yaml
            </b>
            <span>Read by this tab</span>
          </div>
        </div>
        <div className="st br">
          <AppWindow className="ico" strokeWidth={1.25} aria-hidden />
          Your browser
        </div>
      </div>
      <div className={cls(3)}>
        <div className="win">
          <div className="tb">
            <i />
            <i />
            <span className="tab cur">linkr</span>
            <span className="tab new" style={idx(0)}>Pull requests</span>
            <span className="tab new" style={idx(1)}>Team calendar</span>
          </div>
          <div className="lib">
            <div className="srch">
              <Ico d={<><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></>} />
              <span>
                {[...'pull'].map((c, i) => (
                  <i key={i} style={idx(i)}>{c}</i>
                ))}
              </span>
            </div>
            <div className="gh">
              <i />
              Work<em>Open all {TILES.length}</em>
            </div>
            <div className="tls">
              {TILES.map(([sh, t], i) => (
                <div className="tl" style={idx(i)} key={t}>
                  <div className="ti">
                    <div className="sh">{sh}</div>
                    <div className="t">{t}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

const FOOTER = [
  ['Runs entirely in your browser', <Ico key="a" d={<><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M3 9h18" /></>} />],
  ['No Linkr servers', <Ico key="b" className="ico no" d={<>{SERVER}<path d="M3 21 21 3" /></>} />],
  ['Your file, your storage', <Ico key="c" d={FILE} />],
] as const

/** The privacy line under every step. */
export function Footer() {
  return (
    <div className="msg" role="list">
      {FOOTER.map(([t, icon]) => (
        <span role="listitem" key={t}>
          {icon}
          {t}
        </span>
      ))}
    </div>
  )
}
