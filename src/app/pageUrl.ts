/**
 * This page's address with another hash (and optionally query), as an absolute URL for history.replaceState/pushState.
 * Never `pathname + …`: a path that starts with `//` would read as a scheme-relative (cross-origin) URL and throw.
 */
export function pageUrl(hash: string, search = location.search): string {
  const u = new URL(location.href)
  u.search = search
  u.hash = hash
  return u.href
}
