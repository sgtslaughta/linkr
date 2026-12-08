import { describe, expect, it } from 'vitest'
import { cssAllowed, cssHash, sanitizeCss, scopeCss } from './customCss'

const flat = (s: string) => s.replace(/\s+/g, '')

describe('sanitizeCss', () => {
  it('drops @import / @charset / @namespace', () => {
    const r = sanitizeCss('@import url(x.css); a{color:red}')
    expect(r.css).not.toContain('@import')
    expect(r.css).toContain('a{color:red}')
    expect(r.problems).toEqual(['Removed @import'])
    expect(sanitizeCss('@charset "utf-8"; @namespace x url(y); a{}').css).not.toMatch(/@charset|@namespace/)
  })

  it('removes unsafe urls, keeps https and image data', () => {
    const r = sanitizeCss('a{background:url(javascript:alert(1))}')
    expect(r.css).not.toMatch(/javascript/i)
    expect(r.problems).toContain('Removed url(...)')
    expect(sanitizeCss('a{background:url(https://x.test/a.png)}').css).toBe('a{background:url(https://x.test/a.png)}')
    expect(sanitizeCss('a{background:url("data:image/png;base64,AAAA")}').problems).toEqual([])
    expect(sanitizeCss('a{background:url(http://x.test/a.png)}').css).toBe('a{background:none}')
    expect(sanitizeCss('a{background:url(data:text/html,x)}').css).toBe('a{background:none}')
  })

  it('removes obfuscated url schemes: case, whitespace, quotes, escapes', () => {
    for (const css of [
      'a{background:URL( "JaVaScRiPt:alert(1)" )}',
      "a{background:url( 'javascript:alert(1)' )}",
      'a{background:url(\\6a avascript:alert(1))}',
      'a{background:url("\\6a avascript:alert(1)")}',
      'a{background:url("https:\\2f\\2f x.test")}',
      'a{background:u\\72l(http://x.test/a.png)}',
    ]) {
      const r = sanitizeCss(css)
      expect(r.css, css).not.toMatch(/javascript|\\|url\(http:/i)
      expect(r.problems.length, css).toBeGreaterThan(0)
    }
  })

  it('removes unsafe values', () => {
    const r = sanitizeCss('a{width:expression(1);b:javascript:x;behavior:url(https://x.test/a.htc);-moz-binding:none}')
    expect(r.css).not.toMatch(/expression\(|javascript:|behavior:|-moz-binding/i)
    expect(r.problems).toContain('Removed unsafe value')
    expect(sanitizeCss('a{b:javajavascript:script:x}').css).not.toMatch(/javascript:/i)
  })

  it('drops @font-face blocks', () => {
    const r = sanitizeCss('@font-face{font-family:X;src:url(https://x.test/f.woff2)} a{color:red}')
    expect(flat(r.css)).toBe('a{color:red}')
    expect(r.problems).toEqual(['Fonts must come from the app'])
  })

  it('rejects unbalanced braces, ignoring strings and comments', () => {
    expect(sanitizeCss('} body{display:none} {')).toEqual({ css: '', problems: ['Unbalanced braces'] })
    expect(sanitizeCss('a{content:"}"}').css).toBe('a{content:"}"}')
    expect(sanitizeCss('a{/* } */color:red}').css).toBe('a{/* } */color:red}')
  })

  it('cannot escape the scope by closing the nesting block', () => {
    for (const css of [
      '} html{display:none} a{',
      'a{}}{',
      'a{}} html{display:none',
      'a{content:"x\n} html{display:none} b{"}', // a newline ends a string: the } is real
      'a{x:url(}) } html{display:none} b{',
      'a{x:url({)} } html{display:none} b{ c:url(})',
      'a{content:"abc',
      'a{} /* swallow the scope',
      'a{} \\} html{display:none}',
      'a{content:"x\r}} html{background:red} b{"}', // \r, \r\n and \f end a string too
      'a{content:"x\r\n}} html{background:red} b{"}',
      'a{content:"x\f}} html{background:red} b{"}',
    ]) {
      const r = sanitizeCss(css)
      expect(r.css, css).toBe('')
      expect(r.problems, css).toContain('Unbalanced braces')
    }
  })

  it('hides nothing behind \\r or \\f in a string', () => {
    const r = sanitizeCss('a{content:"x\r} b{background:url(http://x.test/a.png)}')
    expect(r.css).not.toContain('http:')
  })

  it('drops rules that reach outside the scope: &, leading combinators, @scope', () => {
    for (const css of [
      ':not(&){outline:1px solid red}',
      'body:has(&){background:red}',
      '~ *{outline:1px solid red}',
      'a, + b{color:red}',
      '> a{color:red}',
      'a{color:blue; ~ b{color:red}}',
      '@scope (html){body{color:red}}',
    ]) {
      const r = sanitizeCss(css)
      expect(r.css, css).not.toMatch(/[&~+>]|red|@scope/)
      expect(r.problems, css).toEqual(['Removed unsafe selector'])
    }
    expect(sanitizeCss('a:has(> b), c{width:calc(1px + 2px)} d{content:"&~"}').problems).toEqual([])
    expect(sanitizeCss('a{color:red} ~ b{color:blue} c{color:green}').css).toBe('a{color:red} c{color:green}')
  })

  it('image-set strings pass the url allowlist', () => {
    const r = sanitizeCss(
      'a{background:image-set("http://x.test/a.png" 1x, "https://x.test/b.png" 2x)} b{background:-webkit-image-set("x.png" 1x)} c{content:"http://ok"}',
    )
    expect(r.css).toBe('a{background:image-set(none 1x, "https://x.test/b.png" 2x)} b{background:-webkit-image-set(none 1x)} c{content:"http://ok"}')
    expect(r.problems).toEqual(['Removed url(...)'])
  })

  it('removes "<" and limits length', () => {
    const r = sanitizeCss('</style><script>')
    expect(r.css).not.toContain('<')
    expect(r.problems).toContain('Removed "<"')
    expect(sanitizeCss('a'.repeat(20001))).toEqual({ css: '', problems: ['Custom CSS is limited to 20000 characters'] })
  })
})

describe('scopeCss', () => {
  it('wraps rules in @scope ([data-lr-root])', () => {
    expect(flat(scopeCss('a{color:red}'))).toBe('@scope([data-lr-root]){a{color:red}}')
  })

  it('hoists @keyframes', () => {
    const s = scopeCss('@keyframes s{to{opacity:0}} a{animation:s 1s}')
    expect(s.startsWith('@keyframes s')).toBe(true)
    expect(flat(s.slice(s.indexOf('@scope')))).toBe('@scope([data-lr-root]){a{animation:s1s}}')
  })
})

describe('cssAllowed / cssHash', () => {
  it('device sources yes; remote ones only once allowed', () => {
    expect(cssAllowed('idb', 'h', [])).toBe(true)
    expect(cssAllowed('file', 'h', [])).toBe(true)
    for (const k of ['gist', 'github-file', 'gitlab-snippet', 'gitlab-file'] as const) expect(cssAllowed(k, 'h', [])).toBe(false)
    expect(cssAllowed('gist', 'h', ['h'])).toBe(true)
    expect(cssAllowed(null, 'h', [])).toBe(true)
    expect(cssAllowed('url', 'h', [])).toBe(false)
    expect(cssAllowed('url', 'h', ['h'])).toBe(true)
  })

  it('hashes to SHA-256 hex', async () => {
    expect(await cssHash('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
  })
})
